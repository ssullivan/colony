"""Timing, transfer and independent first-contact checks without Unreal."""
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import torch

from autonomous.live import score
from autonomous.policy import DT
from autonomous.pursuit_trial import hidden_errors
from autonomous.refine_drive import finish, retain_cruise
from autonomous.shape_trial import shape_tasks
from autonomous.timing import Arrival, HORIZONS, SAMPLES, STRIDE, Sweep, load_timing
from autonomous.train_sweep import arcs, objective
from propulsion_report import surface
from rotation_panel import BLOCK_MASK, tilt
import spiky


class RotationForecast(unittest.TestCase):
    def test_empty_cpu_window_matches_batched_forecast(self):
        net = Sweep()
        net.prior.copy_(torch.linspace(-1., 1., HORIZONS))
        history = torch.zeros(SAMPLES * 3)
        expected = net(history[None])[0]
        with patch.object(net.encoder, 'forward', side_effect=AssertionError('Unnecessary work')):
            torch.testing.assert_close(net(history), expected, rtol=0, atol=0)

    def test_simulated_finish_trains_only_the_speed_network(self):
        model = Arrival(stabilized=True)
        reference = Arrival(stabilized=True).drive.requires_grad_(False)
        loss, gap = finish(model, reference, 8, 6)
        self.assertEqual(gap.shape, (8, 1))
        (loss + retain_cruise(model, reference, 8)).backward()
        self.assertTrue(all(p.grad is None for p in model.predict.parameters()))
        self.assertTrue(all(torch.isfinite(p.grad).all() for p in model.drive.parameters()))

    def test_hidden_error_uses_actual_history_stride_and_future_exposure(self):
        # Four even-numbered observations are in the history at tick
        # eight. The intervening decisions cannot see those observations.
        rows = torch.zeros(30, 6 + HORIZONS)
        rows[:8:2, 2] = 1.
        rows[8, 10] = .75
        episode = dict(timing=rows, ack=torch.arange(30) * 2)
        state = {i * 2: [0.] for i in range(30)}
        state[56] = [-.5]
        np.testing.assert_array_equal(hidden_errors(episode, state), [.25])

    def test_axes_and_missing_pixels_do_not_change_the_arc(self):
        net = Sweep()
        history = torch.zeros(SAMPLES, 3)
        history[:4] = torch.tensor([[.3, 0., 1.], [.2, 0., 1.], [.1, 0., 1.], [0., 0., 1.]])
        expected = net(history.flatten())
        history = history[:, [1, 0, 2]]
        history[4:, :2] = 40.
        torch.testing.assert_close(net(history.flatten()), expected)

    def test_forecast_advances_while_the_paint_is_hidden(self):
        model = Sweep()
        history = torch.zeros(2, SAMPLES, 3)
        history[0, :2] = torch.tensor([[.11, .07, 1.], [.13, .16, 1.]])
        # Five samples later, the same observations are half a second
        # older. Two quarter-second forecast slots should have elapsed.
        history[1, 5:7] = history[0, :2]
        curve, angle, rate, age = model.estimate(history.flatten(1))
        torch.testing.assert_close(angle[0], angle[1])
        torch.testing.assert_close(rate[0], rate[1])
        self.assertAlmostEqual(age[1].item(), .5)
        torch.testing.assert_close(curve[1, :-2], curve[0, 2:])

    def test_direct_and_sweep_checkpoints_preserve_blind_startup(self):
        old = Arrival(stabilized=True)
        new = Arrival(stabilized=True, sweep=True)
        empty = torch.zeros(SAMPLES, 3)
        with torch.no_grad():
            new.predict.prior.copy_(old.predict(empty.flatten()))
            new.drive.load_state_dict(old.drive.state_dict())
        feedback = torch.tensor([4., .6, 1.])
        expected = old(empty, feedback)
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'timing.pt'
            for net in (old, new):
                data = dict(schema=1, stabilized=True, sample_seconds=DT * STRIDE,
                            steering='eyes', weights=net.state_dict())
                if net is new:
                    data['sweep'] = True
                torch.save(data, path)
                restored = load_timing(path, SimpleNamespace(sha256='eyes'))
                torch.testing.assert_close(restored(empty, feedback), expected)
                self.assertFalse(any(p.requires_grad for p in restored.parameters()))

    def test_partial_views_train_angle_rate_and_certainty(self):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(172)
            net = Sweep()
            history, phase, rate = arcs(128)
            self.assertFalse(history[history[..., 2] == 0].any())
            self.assertTrue(((history[:, 0, 2] == 0) & (history[:, :, 2].sum(1) >= 4)).any())
            self.assertEqual(net(history.flatten(1)).shape, (128, HORIZONS))
            objective(net, history, phase, rate).backward()
            gradient = net.encoder[-1].weight.grad
            self.assertTrue(torch.isfinite(gradient).all())
            self.assertTrue((gradient.abs().sum(1) > 0).all())
            self.assertEqual(objective(net, torch.zeros_like(history), phase, rate).item(), 0.)


class ShapeTransfer(unittest.TestCase):
    def test_matching_water_trajectory_and_distinct_recordings(self):
        cases = [(0, dict(seed=seed, mode=mode, water=[i], shape=0))
                 for i, (seed, mode) in enumerate([(701, 'spinH'), (1987654321, 'varSpinV'),
                                                   (95, 'spin1')])]
        tasks = shape_tasks(cases)
        self.assertEqual([t['mode'] for t in tasks], ['spinRingH', 'spinH', 'varSpinV', 'varSpinRingV'])
        self.assertEqual(len({t['seed'] for t in tasks}), 4)
        for i, task in enumerate(tasks):
            source = cases[i // 2][1]
            self.assertEqual(task['original_seed'], source['seed'])
            self.assertEqual(task['water'], source['water'])
            self.assertEqual(task['seed'] & BLOCK_MASK, source['seed'] & BLOCK_MASK)
            self.assertEqual(tilt(task['seed']), tilt(source['seed']))
            self.assertTrue(0 < task['seed'] < 2**31)
            self.assertEqual(task['shape'], 193 if 'Ring' in task['mode'] else spiky.CODE)

    def test_first_spike_and_actual_mesh_radius(self):
        log = 'CORAL_SCORE 8\nPATCH_SPIKE -42.5 0 0\nPATCH_SPIKE 0 40 0'
        point = spiky.contacts(log)[8]
        np.testing.assert_array_equal(point, [-42.5, 0., 0.])
        # At the first ring of spikes the tip is 51 cm from the center.
        # An impact at the sphere's ordinary radius here would be buried.
        pole = np.array([-1., 0., 0.])
        ray = np.array([-math.cos(math.pi / 7), math.sin(math.pi / 7), 0.])
        spiky.validate(51 * ray, 51 * ray, pole)
        with self.assertRaisesRegex(ValueError, 'off the spiky'):
            spiky.validate(42.5 * ray, 42.5 * ray, pole)
        with self.assertRaisesRegex(ValueError, 'disagree'):
            spiky.validate(point, -point, pole)

    def test_torus_hole_is_not_a_hit(self):
        with self.assertRaisesRegex(ValueError, 'torus'):
            surface([1, 0., 0., 0., 0., 1., 0.], math.pi / 7, ring=True)
        result = surface([1, -9.35, 33.15, 0., 0., 1., 0.], math.pi / 7, ring=True)
        self.assertEqual(result['error_deg'], 0.)
        self.assertIs(type(result['impact_radius_cm']), float)

    def test_spiky_scoring_needs_both_mesh_selection_and_local_contact(self):
        task = dict(seed=10, mode='spinH', painted=True, shape=spiky.CODE)
        episode = dict(task=task, settings=[], ack=torch.tensor([2, 4]))
        state = {k: np.array([-1., 0., 0., math.pi / 7]) for k in (2, 4)}
        contact = np.array([1., -42.5, 0., 0., -1., 0., 0.])
        log = 'MULTI_PATH 10 spinH\nMULTI_LAYOUT 10 196\nCORAL_SCORE 4\n'
        with (patch('autonomous.live.verify', return_value=log) as verify,
              patch('autonomous.live.events', return_value=(state, {4: contact}, {}, {})),
              patch('autonomous.live.impact_log', return_value={}),
              patch('autonomous.live.first_touches', return_value={4: 42.5})):
            with self.assertRaisesRegex(ValueError, 'Wrong target mesh'):
                score(None, [episode])
            verify.return_value += 'PATCH_MESH 10 196\n'
            with self.assertRaisesRegex(ValueError, 'Missing contact'):
                score(None, [episode])
            verify.return_value += 'PATCH_SPIKE -42.5 0 0\n'
            score(None, [episode])
            self.assertEqual(episode['terminal'], 'paint')
            self.assertEqual(episode['impact_radius_cm'], 42.5)
