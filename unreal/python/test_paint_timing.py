"""Tests for the timing experiment that need neither Unreal nor trained weights."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

import numpy as np
import torch

from autonomous.arrival_trial import hidden_errors, paired_tasks
from autonomous.paint import Pace, read_cap
from autonomous.policy import DT, Student
from autonomous.runtime import Independent
from autonomous.timing import Arrival, HORIZONS, PaintHistory, SAMPLES, STRIDE
from autonomous.train_timing import approaches, views


class PaintEvidence(unittest.TestCase):
    def setUp(self):
        self.optics = Mock(focal=100., half_baseline_m=.03)
        self.optics.rectify.return_value = torch.zeros(1, 2, 256, 256)
        self.optics.locate.return_value = torch.tensor([[.1, .1, .2, .8]])
        self.view = torch.zeros(2, 256, 256), torch.zeros(2)

    def test_time_passes_even_while_the_paint_is_hidden(self):
        history = PaintHistory()
        # The first row is 'now'. Even after wrapping twice, ages must
        # agree with the synthetic training sequences, newest first.
        for tick in range(2 * SAMPLES * STRIDE + 1):
            window = history.push(torch.tensor([tick, 0., 1.]))
            if tick == 0:
                self.assertEqual(int(window[:, 2].sum()), 1)
        torch.testing.assert_close(window[:, 0], tick - torch.arange(SAMPLES).float() * STRIDE)
        for _ in range(STRIDE):
            window = history.push(torch.zeros(3))
        self.assertEqual(float(window[0, 2]), 0.)
        self.assertEqual(float(window[1, 0]), tick)
        self.assertFalse(PaintHistory().push(torch.zeros(3)).any())

    @patch('autonomous.paint.dark_center', return_value=(128., 128.))
    @patch('autonomous.paint.mark')
    def test_camera_relative_mark_and_limb_rejection(self, mark, _):
        # From the fish's viewpoint either side of the center is just
        # as far from contact. A nearly edge-on mark is too ambiguous.
        for sign in (1, -1):
            mark.return_value = (np.array([-.8660254, sign * .3, .4]), 0.)
            np.testing.assert_allclose(read_cap(None, (127.5, 127.5, 20.), 100.), [.3, .4, 1.])
        mark.return_value = (np.array([-.8, .6, 0.]), 0.)
        self.assertIsNone(read_cap(None, (127.5, 127.5, 20.), 100.))

    @patch('autonomous.paint.read_cap', return_value=(.1, .2, 1.))
    @patch('autonomous.paint.silhouette')
    def test_mask_preserves_steering_and_range_and_removes_only_measurements(self, fit, _):
        net = Arrival()
        fit.return_value = (127.5, 127.5, 20.)
        timed, masked = [Pace(net, self.optics, blind=b) for b in (False, True)]
        bearing = timed.observe(*self.view, 0.)
        torch.testing.assert_close(masked.observe(*self.view, 0.), bearing)
        self.assertEqual(timed.gap, masked.gap)
        self.assertFalse(masked.window.any())
        _, saved = timed.request(torch.tensor(.5))
        start = timed.gap
        fit.return_value = None
        timed.observe(*self.view, .8)
        self.assertAlmostEqual(timed.gap, start - .8 * DT)
        self.assertFalse(timed.window[0].any())
        torch.testing.assert_close(saved[:3], torch.tensor([.1, .2, 1.]))
        self.assertEqual(len(saved), 6 + HORIZONS)

    @patch('autonomous.paint.read_cap', return_value=(.1, .2, 1.))
    @patch('autonomous.paint.silhouette')
    def test_tracking_skips_stereo_search_until_outline_is_lost(self, fit, cap):
        pace = Pace(Arrival(), self.optics, track=True)
        fit.side_effect = [(127.5, 127.5, 20.), (129., 127.5, 20.), None, None]
        first = pace.observe(*self.view, 0.)
        second = pace.observe(*self.view, 0.)
        self.assertGreater(second[1], first[1])
        self.assertEqual(cap.call_count, 2)
        self.assertEqual(self.optics.locate.call_count, 1)
        fallback = pace.observe(*self.view, 0.)
        torch.testing.assert_close(fallback, self.optics.locate.return_value[0])
        self.assertEqual(self.optics.locate.call_count, 2)
        self.assertFalse(pace.window[0].any())


class ArrivalLearning(unittest.TestCase):
    def test_training_and_live_inputs_agree(self):
        history, future, phase, omega = views(32)
        feedback, labels = approaches(32, phase, omega)
        self.assertTrue(((labels >= .18) & (labels <= 1.25)).all())
        torch.testing.assert_close(future[:, 0], phase[:, 0].cos())
        self.assertFalse(history[history[:, :, 2] == 0].any())
        model = Arrival()
        speed, forecast = model(history, feedback)
        self.assertEqual(forecast.shape, future.shape)
        self.assertEqual(speed.shape, labels.shape)
        live_speed, live_forecast = model(history[0], feedback[0])
        torch.testing.assert_close(live_speed, speed[0])
        torch.testing.assert_close(live_forecast, forecast[0])

    def test_speed_head_uses_previous_body_speed_and_keeps_pilot_engaged(self):
        steering, body, world, pace = Mock(), Mock(), Mock(), Mock()
        world.encode.return_value = torch.zeros(1, 64)
        pace.observe.return_value = torch.zeros(4)
        steering.head.return_value = torch.tensor([.12, -.21])
        body.pilot.envelope.speed = .4
        body.execute.side_effect = lambda sensors, request: (request, [0.] * 4, .1, False)
        pace.request.return_value = (torch.tensor(.61), torch.zeros(6 + HORIZONS))
        student = Student(hidden=8)
        fish = Independent(world, student, body, 335, True, steering=steering, timing=pace)
        result = fish.step(np.zeros((2, 256, 256), np.uint8), np.zeros(15, np.float32), (0., 0.))
        self.assertEqual(pace.observe.call_args.args[-1], .4)
        np.testing.assert_allclose(result['proposed'], [.12, -.21, .61, 0.])
        with self.assertRaisesRegex(ValueError, 'painted'):
            Independent(world, student, body, 335, False, steering=steering, timing=pace)


class PairedEvidence(unittest.TestCase):
    def test_each_pair_changes_only_the_half_turn_bit(self):
        with TemporaryDirectory() as root:
            tasks = paired_tasks(42, local=Path(root))
        self.assertEqual(len(tasks), 8)
        self.assertEqual(len({t['mode'] for t in tasks}), 4)
        for a, b in zip(tasks[::2], tasks[1::2]):
            self.assertEqual(dict(a, seed=a['seed'] ^ (1 << 20)), b)

    def test_forecast_scoring_uses_future_frame_and_only_available_sightings(self):
        # Eight visible ticks give four usable samples for each parity.
        # Only the even tick 8 and odd tick 9 have a full second left.
        rows = torch.zeros(30, 6 + HORIZONS)
        rows[:8, 2] = 1.
        rows[8:10, 6 + 4] = .75
        episode = dict(ack=torch.arange(30) * 2, timing=rows)
        labels = {k: np.array([3., 0., 0., 2., 0., 0.]) for k in range(0, 60, 2)}
        state = {k: np.array([1. if k >= 56 else -1., 0., 0.]) for k in labels}
        np.testing.assert_allclose(hidden_errors(episode, state, labels, 1), [[.25, 1.], [.25, 1.]])
        rows[0, 2] = 0.
        self.assertEqual(len(hidden_errors(episode, state, labels, 1)), 1)
