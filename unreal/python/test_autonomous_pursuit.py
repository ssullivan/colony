"""Properties of the intercept policy that don't require a running simulator."""
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import torch

from autonomous.paint import read_cap
from autonomous.policy import DT
from autonomous.pursuit import FUTURE, INTERVAL, Motion, PAST, Pursuit, load_pursuit, sphere_center
from autonomous.pursuit_trial import forecast_errors, scenarios
from autonomous.sequences import family
from autonomous.train_pursuit import approach, blind_check, glimpses
from autonomous.train_timing import views


class PursuitModel(unittest.TestCase):
    def test_unseen_positions_have_no_effect_and_mirroring_reverses_motion(self):
        model = Pursuit()
        positions = torch.randn(2, PAST)
        valid = torch.ones_like(positions, dtype=torch.bool)
        valid[:, :5] = False
        prediction = model.forecast(positions, valid)
        positions[:, :5] = 1000.
        torch.testing.assert_close(model.forecast(positions, valid), prediction)
        torch.testing.assert_close(model.forecast(-positions, valid), -prediction)
        torch.testing.assert_close(model.forecast(positions + 1., valid), prediction + 1.)

    def test_no_invented_lead_on_a_stationary_axis(self):
        model = Pursuit()
        positions = torch.full((2, PAST), -.6)
        valid = torch.ones_like(positions, dtype=torch.bool)
        predicted = model.forecast(positions, valid)
        torch.testing.assert_close(predicted, torch.full_like(predicted, -.6))
        state = torch.randn(3, 2)
        speeds = torch.ones(2)
        turns = model.rates(predicted, *state, speeds, speeds)
        mirror = model.rates(-predicted, *(-state), speeds, speeds)
        torch.testing.assert_close(turns, -mirror)

    def test_terminal_miss_can_train_the_turn_weights(self):
        model = Pursuit()
        _, miss = approach(model, 32, steps=6)
        miss.square().mean().backward()
        for parameter in model.turn.parameters():
            self.assertTrue(torch.isfinite(parameter.grad).all())
        self.assertGreater(float(model.turn[0].weight.grad.abs().sum()), 0.)
        # Forecast and steering are trained separately. Errors in the
        # simplified swim should never teach the predictor to move a target.
        self.assertTrue(all(p.grad is None for p in model.predict.parameters()))

    def test_training_contains_visible_history_and_different_spin_periods(self):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(799)
            history, valid, future = glimpses(128)
            self.assertTrue(valid.any(1).all())
            self.assertTrue((~valid[:, :15].any(1)).any())
            self.assertEqual(history.shape, (128, PAST))
            self.assertEqual(future.shape, (128, FUTURE))
            paint, _, _, omega = views(128, varied=True)
            period = math.tau / omega
            self.assertTrue(((period > 4.) & (period < 5.5)).any())
            self.assertTrue((period > 6.5).any())
            self.assertFalse(paint[paint[:, :, 2] == 0].any())

    def test_checkpoint_keeps_the_recorded_history_length(self):
        steering = SimpleNamespace(sha256='matched')
        for size in (33, PAST):
            saved = dict(schema=1, dt=DT, steering=steering.sha256,
                         weights=Pursuit(size).state_dict())
            if size == PAST:
                saved['past'] = size
            with TemporaryDirectory() as folder:
                path = Path(folder) / 'pursuit.pt'
                torch.save(saved, path)
                model = load_pursuit(path, steering)
                self.assertEqual(model.past, size)
                self.assertEqual(blind_check(model, 8), blind_check(model, 8))
                with self.assertRaisesRegex(ValueError, 'matching eyes'):
                    load_pursuit(path, SimpleNamespace(sha256='other'))


class MotionSensing(unittest.TestCase):
    def test_centered_outline_respects_the_camera_offset(self):
        optics = SimpleNamespace(focal=140., half_baseline_m=.03)
        # A disk centered in the left eye is to the left of the body.
        center = sphere_center((127.5, 127.5, 70.), optics)
        np.testing.assert_allclose(center, [.12 + .425 * math.sqrt(5), -.03, 0.])

    def test_depth_uses_forward_progress_after_outline_is_lost(self):
        motion = Motion(Pursuit())
        sensors = np.zeros(15)
        sensors[4] = 9.81
        motion.observe(sensors)
        optics = SimpleNamespace(focal=140., half_baseline_m=.03)
        pace = SimpleNamespace(gap=2., speed=.8, box=(127.5, 127.5, 30.), optics=optics)
        sight = torch.tensor([0., 0., .21, .9])
        motion.step(sight, pace)
        initial = pace.gap
        # With the rim out of view, swimming sideways by half a meter
        # makes no progress through the plane of the moving sphere.
        pace.box = None
        motion.origin[1] += .5
        motion.step(sight, pace)
        self.assertAlmostEqual(pace.gap, initial)
        motion.origin[0] += .2
        motion.step(sight, pace)
        self.assertAlmostEqual(pace.gap, initial - .2)

    def test_stabilized_checkpoint_requires_current_orientation(self):
        from autonomous.paint import Pace
        from autonomous.timing import Arrival
        pace = Pace(Arrival(stabilized=True), SimpleNamespace(focal=140.))
        with self.assertRaisesRegex(ValueError, 'orientation'):
            pace.observe(None, None, 0.)

    def test_no_contour_uses_acquisition_head_and_swims_do_not_share_memory(self):
        model = Pursuit()
        current = Motion(model)
        sensors = np.zeros(15)
        sensors[4] = 9.81
        sight = torch.tensor([0., .1, .15, .75])
        optics = SimpleNamespace(focal=140., half_baseline_m=.03)
        pace = SimpleNamespace(gap=3., speed=.8, box=(100., 100., 20.), optics=optics)
        current.observe(sensors)
        rates, _ = current.step(sight, pace)
        self.assertEqual(rates.shape, (2,))
        pace.box = None
        fresh = Motion(model)
        fresh.observe(sensors)
        rates, forecast = fresh.step(sight, pace)
        self.assertIsNone(rates)
        self.assertFalse(forecast.any())

    def test_a_camera_turn_is_not_target_motion(self):
        motion = Motion(Pursuit(), perspective=False)
        sensors = np.zeros(15)
        sensors[4] = 9.81
        pace = SimpleNamespace(gap=2., speed=.8, box=(100., 100., 20.))
        # Start a quarter-turn to the right. A target directly ahead in
        # the original frame now appears a quarter-turn to the left.
        motion.track.R = np.array([[0., -1., 0.], [1., 0., 0.], [0., 0., 1.]])
        motion.observe(sensors)
        _, predicted = motion.step(torch.tensor([0., -math.pi / 2, .1, 1.]), pace)
        torch.testing.assert_close(predicted, torch.zeros_like(predicted), atol=1.e-6, rtol=0.)

    @patch('autonomous.paint.dark_center', return_value=(128., 128.))
    @patch('autonomous.paint.mark', return_value=(np.array([-.96, .28, 0.]), 1.))
    def test_turn_compensation_removes_only_the_camera_rotation(self, *_):
        rotation = np.array([[.96, -.28, 0.], [.28, .96, 0.], [0., 0., 1.]])
        box = (127.5, 127.5, 25.)
        np.testing.assert_allclose(read_cap(None, box, 100.), [.28, 0., 1.])
        np.testing.assert_allclose(read_cap(None, box, 100., rotation), [0., 0., 1.], atol=1.e-7)


class PursuitEvidence(unittest.TestCase):
    def test_schedule_covers_both_axes_and_all_periods_without_reusing_families(self):
        with TemporaryDirectory() as root:
            tasks = scenarios(782, local=Path(root))
            self.assertEqual(tasks, scenarios(782, local=Path(root)))
        self.assertEqual(len(tasks), 12)
        self.assertEqual(len(set(family(t['seed']) for t in tasks)), len(tasks))
        self.assertEqual({t['mode'] for t in tasks}, {'spinH', 'spinV', 'varSpinH', 'varSpinV',
                                                      'spin0', 'spin1', 'spin2', 'spin3'})
        self.assertEqual({t['seed'] & 36 for t in tasks if t['lesson'] == 'varied'}, {0, 4, 32, 36})

    def test_score_uses_future_label_on_the_moving_axis_only(self):
        ticks = round(1 / DT)
        motion = torch.zeros(ticks + 2, 2, FUTURE)
        motion[0, 0, 0] = .25
        motion[0, 0, round(1 / INTERVAL)] = .75
        episode = dict(task=dict(mode='spinV'), ack=torch.arange(ticks + 2), motion=motion)
        labels = {i: np.array([0., 0., 450., 700., 80., 450.]) for i in range(ticks + 2)}
        labels[ticks][5] = 525.
        # The second row has no forecast. It cannot count as a correct
        # prediction even though both the row and target offset are zero.
        np.testing.assert_allclose(forecast_errors(episode, labels), [[0., .5]])
