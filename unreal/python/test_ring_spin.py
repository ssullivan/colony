"""Check what the fish can know during a gap, independently of hit rate."""
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

import numpy as np
import torch

from autonomous.paint import Pace
from autonomous.policy import DT
from autonomous.pursuit import FUTURE, INTERVAL
from autonomous.ring_report import degrees, measure, summary
from autonomous.ring_spin import RingSpin, RingTrack, SpinMemory, WINDOW, load_spin
from autonomous.shape_trial import select_tasks
from autonomous.surface_reader import TORUS, SurfaceTrack
from autonomous.train_ring import arcs, forecast


class Rotation(unittest.TestCase):
    def test_a_single_frame_cannot_tell_which_way_the_ring_turns(self):
        samples = torch.zeros(WINDOW, 2)
        samples[0, 0] = 1.
        for contrast in (False, True):
            model = RingSpin(contrast=contrast)
            rate, direction = model.estimate(samples)
            self.assertEqual(float(rate.detach()), 0.)
            torch.testing.assert_close(direction, samples[0])

    def test_mirror_reverses_rate_and_a_quarter_turn_keeps_it(self):
        model = RingSpin()
        samples, *_ = arcs(4)
        rate, direction = model.estimate(samples)
        mirror = torch.tensor([1., -1.])
        reverse, mirrored = model.estimate(samples * mirror)
        torch.testing.assert_close(reverse, -rate)
        torch.testing.assert_close(mirrored, direction * mirror)
        turned, rotated = model.estimate(samples.flip(-1) * mirror)
        torch.testing.assert_close(turned, rate)
        torch.testing.assert_close(rotated, direction.flip(-1) * mirror)

    def test_long_gap_error_teaches_the_rate(self):
        model = RingSpin(contrast=True)
        histories = arcs(12, varied=True, short=True)
        predicted, target, _ = forecast(model, *histories, torch.tensor([5.]))
        (predicted - target).square().mean().backward()
        gradient = model.rate[0].weight.grad
        self.assertTrue(torch.isfinite(gradient).all())
        self.assertGreater(float(gradient.abs().sum()), 0.)

    def test_reader_and_time_step_belong_to_checkpoint(self):
        reader = SimpleNamespace(sha256='reader')
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'spin.pt'
            data = dict(schema=1, reader='reader', dt=DT, weights=RingSpin().state_dict())
            torch.save(data, path)
            self.assertFalse(load_spin(path, reader).training)
            with self.assertRaisesRegex(ValueError, 'reader'):
                load_spin(path, SimpleNamespace(sha256='different'))
            torch.save(dict(data, dt=DT * 2), path)
            with self.assertRaisesRegex(ValueError, 'rate'):
                load_spin(path, reader)


def known_rotation():
    # Supply an exact six-second revolution to isolate the memory and
    # the steering axes from any error in a particular trained checkpoint.
    model = RingSpin()
    model.estimate = Mock(return_value=(torch.tensor(math.tau / 6), torch.tensor([1., 0.])))
    return model


class LostPaint(unittest.TestCase):
    def test_cutoff_uses_exposures_even_when_the_outline_disappears(self):
        reader = Mock(return_value=(torch.tensor([0., 0., 9.]), torch.tensor(9.),
                                    torch.tensor([0., 1., 0.])))
        eye = SurfaceTrack(reader, paint_frames=2)
        image = torch.zeros(256, 256)
        box = (127.5, 127.5, 18.)
        eye.observe(image, box, 140., np.eye(3))
        self.assertIsNotNone(eye.direction)
        eye.observe(image, None, 140., np.eye(3))
        self.assertIsNone(eye.observe(image, box, 140., np.eye(3)))
        self.assertTrue(eye.ring)
        self.assertIsNone(eye.direction)
        self.assertEqual(eye.rows[-1], (TORUS, 0., 0., 0.))
        self.assertEqual(reader.call_count, 2)

    def test_repeating_a_torus_panel_preserves_the_path(self):
        with TemporaryDirectory() as directory:
            panel = Path(directory)
            task = dict(lesson='torus', shape=193, seed=123, original_seed=789)
            (panel / 'experiment.json').write_text(json.dumps(dict(tasks=[[123, task]])))
            self.assertEqual(select_tasks(panel, None, True), [task])
            with self.assertRaisesRegex(ValueError, 'panel'):
                select_tasks(panel, 1290, True)
            with self.assertRaisesRegex(ValueError, 'panel'):
                select_tasks(None, None, True)

    def test_gap_advances_time_without_forging_sightings(self):
        model = known_rotation()
        memory = SpinMemory(model)
        self.assertIsNone(memory.step(None))
        memory.step([1., 0.])
        for _ in range(round(5 / DT)):
            curve = memory.step(None)
        model.estimate.assert_called_once()
        angle = (5 + torch.arange(FUTURE) * INTERVAL) * math.tau / 6
        torch.testing.assert_close(curve, torch.stack((angle.cos(), angle.sin()), -1))

        memory.step([0., -1.])
        history = model.estimate.call_args.args[0]
        self.assertEqual(history[0].tolist(), [0., -1.])
        self.assertEqual(history[round(5 / DT) + 1].tolist(), [1., 0.])
        self.assertEqual(int(history.count_nonzero()), 2)
        self.assertEqual(memory.age, 0)

    def test_new_sighting_after_buffer_wrap_discards_old_history(self):
        model = known_rotation()
        memory = SpinMemory(model)
        memory.step([1., 0.])
        for _ in range(WINDOW + 3):
            self.assertIsNotNone(memory.step(None))
        memory.step([0., -1.])
        history = model.estimate.call_args.args[0]
        self.assertEqual(history[0].tolist(), [0., -1.])
        self.assertEqual(int(history[1:].count_nonzero()), 0)
        self.assertIsNone(SpinMemory(model).step(None))

    def test_only_ring_measurements_feed_spin_and_axes_match_steering(self):
        track = RingTrack(known_rotation())
        track.center = Mock()
        track.center.update.return_value = np.zeros((FUTURE, 2))
        reader = SimpleNamespace(ring=False, direction=[0., 1., 0.])
        self.assertEqual(track.step(reader, None), (None, None))
        track.spin.model.estimate.assert_not_called()
        reader.ring = True
        _, orbit = track.step(reader, [6., 4., 3.])
        track.center.update.assert_called_once_with((3., 4.))
        torch.testing.assert_close(orbit[:, 0], torch.tensor([0., 1.]))
        reader.direction = None
        for _ in range(round(1.5 / DT)):
            _, orbit = track.step(reader, None)
        torch.testing.assert_close(orbit[:, 0], torch.tensor([1., 0.]))
        self.assertIsNone(reader.direction)

    def test_speed_uses_world_only_when_reader_recognizes_ring(self):
        clock = Mock(stabilized=True)
        clock.predict.return_value = torch.zeros(2)
        clock.return_value = torch.tensor(.2), torch.zeros(2)
        optics = SimpleNamespace(focal=140.)
        with self.assertRaisesRegex(ValueError, 'reader'):
            Pace(clock, optics, ring_drive=True)
        pace = Pace(clock, optics, reader=Mock(), ring_drive=True)
        pace.gap = pace.speed = 1.
        pace.window = torch.zeros(1, 3)
        original = torch.tensor(1.3)
        self.assertAlmostEqual(float(pace.request(original)[0]), .2)
        pace.surface.shape = TORUS
        self.assertIs(pace.request(original)[0], original)
        clock.assert_called_once()

    def test_masked_evaluation_ignores_later_measurements(self):
        model = known_rotation()
        model.reader, model.sha256 = 'eyes', 'test'
        n = 1 + round(3 / DT)
        surface = torch.zeros(n, 4)
        surface[:, 0] = TORUS
        surface[0, 2] = 1.
        # A later sighting changes the natural gap. It must have no
        # effect on the simulated blackout starting at the first frame.
        surface[-2, 3] = 1.
        episode = dict(reader_sha256='eyes', surface=surface, ack=torch.arange(n),
                       motion=torch.zeros(n, 2, FUTURE), terminal='miss', task=dict(original_seed=1))
        state = {n - 1: np.array([0., -1., 0.])}
        row = measure(episode, model, state, {0: np.zeros(6), n - 1: np.zeros(6)})
        self.assertAlmostEqual(row['gap_s'], DT)
        self.assertAlmostEqual(row['masked']['3']['held_deg'], 180.)
        self.assertLess(row['masked']['3']['forecast_deg'], .001)
        self.assertNotIn('5', summary([row])['masked'])
        self.assertEqual(summary([row])['hits'], 0)
        surface[:, 1:] = 0.
        empty = measure(episode, model, state, {0: np.zeros(6), n - 1: np.zeros(6)})
        self.assertEqual(summary([empty])['blind_finishes'], 0)
        self.assertEqual(summary([empty])['masked'], {})

    def test_wrap_is_a_short_arc(self):
        a = np.deg2rad([179., -179.])
        self.assertAlmostEqual(degrees(*np.stack((np.cos(a), np.sin(a)), axis=1)), 2.)


if __name__ == '__main__':
    unittest.main()
