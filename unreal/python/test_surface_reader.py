"""Invariants for learning paint geometry without giving the fish the shape."""
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import torch

from autonomous.audit_surface import errors
from autonomous.paint import Pace
from autonomous.pursuit import Motion, Pursuit
from autonomous.shape_trial import angular_errors
from autonomous.surface_reader import (SIDE, SPIKY, TORUS, SurfaceReader, SurfaceTrack,
                                       basis, crop, load_reader)
from autonomous.train_pursuit import approach
from autonomous.train_surface import augment, targets


class ImageCoordinates(unittest.TestCase):
    def test_pixel_center_and_basis_after_camera_turn(self):
        image = torch.arange(256.).expand(256, 256)
        box = (81., 134., 17.)
        patch_pixels = crop(image, box)
        self.assertEqual(patch_pixels.shape, (SIDE, SIDE))
        self.assertAlmostEqual(float(patch_pixels.mean()), 81., places=4)
        turn = np.array([[0., -1., 0.], [1., 0., 0.], [0., 0., 1.]])
        axes = basis(box, 140., turn)
        np.testing.assert_allclose(axes.T @ axes, np.eye(3), atol=1e-7)
        np.testing.assert_allclose(axes, turn @ basis(box, 140., np.eye(3)))

    def test_augmentation_moves_the_pixels_and_the_answer_together(self):
        # Paint starts to the right of center. A positive quarter turn
        # must move it up in the image and toward +Z in tank coordinates.
        pixels = torch.zeros(1, 9, 9)
        pixels[0, 4, 6] = 1.
        with patch('torch.rand', return_value=torch.tensor([.25])):
            turned, direction = augment(pixels, torch.tensor([[0., 1., 0.]]))
        self.assertAlmostEqual(turned[0, 2, 4].item(), 1., places=5)
        torch.testing.assert_close(direction, torch.tensor([[0., 0., 1.]]))

    def test_sideways_paint_is_visible_on_a_ring(self):
        shapes = torch.tensor([TORUS, SPIKY, SPIKY])
        normals = torch.tensor([[.1, .2, 0.], [.1, .2, 0.], [1., 0., 0.]])
        visible, direction = targets(shapes, normals)
        self.assertEqual(visible.tolist(), [True, False, True])
        torch.testing.assert_close(direction[0], torch.tensor([0., 1., 0.]))

    def test_checkpoint_requires_original_eyes(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'reader.pt'
            torch.save(dict(schema=1, steering='eyes', weights=SurfaceReader().state_dict()), path)
            with self.assertRaisesRegex(ValueError, 'calibration'):
                load_reader(path, SimpleNamespace(sha256='other'))
            reader = load_reader(path, SimpleNamespace(sha256='eyes'))
            self.assertFalse(any(p.requires_grad for p in reader.parameters()))


class LiveMeasurements(unittest.TestCase):
    image = torch.zeros(256, 256)
    box = (127.5, 127.5, 28.)

    @staticmethod
    def prediction(shape, direction, confidence=10.):
        scores = torch.zeros(3)
        scores[shape] = 12.
        return lambda _: (scores, torch.tensor([confidence]), torch.tensor(direction))

    def test_ring_paint_moves_aim_but_never_enters_cap_clock(self):
        reader = self.prediction(TORUS, [.2, -.6, .8])
        track = SurfaceTrack(reader)
        value = track.observe(self.image, self.box, 140., np.eye(3))
        self.assertIsNone(value)
        center = np.array([2., .25, .1])
        aim, gap = track.aim(center, 1., .425)
        np.testing.assert_allclose(aim, center + .3315 * np.array([0., -.6, .8]))
        self.assertAlmostEqual(gap, 1.3315)
        # A new swim sharing the same neural weights has no prior fixes.
        self.assertIsNone(SurfaceTrack(reader).direction)

    def test_spike_direction_is_signed_and_disappears_on_loss(self):
        track = SurfaceTrack(self.prediction(SPIKY, [1., 0., 0.]))
        observation = track.observe(self.image, self.box, 140., np.eye(3))
        np.testing.assert_allclose(observation, [0., 0., 1.])
        np.testing.assert_allclose(track.direction, [-1., 0., 0.])
        track.observe(self.image, None, 140., np.eye(3))
        self.assertIsNone(track.direction)
        np.testing.assert_equal(track.rows[-1][1:], (0., 0., 0.))

    def test_tube_contact_reaches_zero_even_after_crossing_the_outer_rim(self):
        track = SurfaceTrack(self.prediction(TORUS, [0., 1., 0.]))
        track.observe(self.image, self.box, 140., np.eye(3))
        _, gap = track.aim(np.zeros(3), -.34, .425)
        self.assertEqual(gap, 0.)
        pace = Pace(SimpleNamespace(stabilized=True), SimpleNamespace(focal=140.),
                    reader=track.reader)
        pace.surface = track
        box = (127., 127., 90.)
        pace.gap = pace.distance(box) + .78 * .425
        self.assertTrue(pace.plausible(box))
        self.assertTrue(track.has_target)
        track.observe(self.image, None, 140., np.eye(3))
        self.assertFalse(track.has_target)

    def test_peripheral_sighting_is_recorded_but_does_not_distort_cap_timing(self):
        track = SurfaceTrack(self.prediction(SPIKY, [.8, -.6, 0.]))
        observation = track.observe(self.image, self.box, 140., np.eye(3))
        self.assertIsNone(observation)
        np.testing.assert_allclose(track.direction, [-.8, -.6, 0.])
        np.testing.assert_allclose(track.rows[-1][1:], track.direction)

    def test_nearby_spikes_cannot_reset_established_crossing_depth(self):
        pace = Pace(SimpleNamespace(stabilized=True),
                    SimpleNamespace(focal=140., half_baseline_m=.03),
                    reader=self.prediction(SPIKY, [1., 0., 0.]))
        pace.surface.observe(self.image, self.box, 140., np.eye(3))
        pace.box = self.box
        pace.gap, pace.speed = .4, 1.
        motion = Motion(Pursuit())
        motion.track.gyro = np.zeros(3)
        motion.depth = 1.
        motion.step(torch.zeros(4), pace)
        self.assertAlmostEqual(motion.depth, 1.)
        self.assertAlmostEqual(pace.gap, 1. - .425 - .15)

    def test_uncertain_measurements_and_incompatible_settings(self):
        reader = self.prediction(TORUS, [0., 0., 1.], confidence=-10.)
        track = SurfaceTrack(reader)
        track.observe(self.image, self.box, 140., np.eye(3))
        self.assertIsNone(track.direction)
        with self.assertRaisesRegex(ValueError, 'stabilized'):
            Pace(SimpleNamespace(stabilized=False), None, reader=reader)

    def test_scoring_rejects_opposite_direction_and_skips_missing_samples(self):
        episode = dict(ack=torch.tensor([2, 4, 6]), surface=torch.tensor([
            [2., 0., 1., 0.], [2., 0., -1., 0.], [2., 0., 0., 0.]]))
        state = {k: np.array([0., 1., 0.]) for k in (2, 4, 6)}
        result = angular_errors([episode], state)
        self.assertEqual(result, dict(within_10=1, over_30=1, median_deg=90.))
        self.assertEqual(errors([None, 5., 180.])['accepted'], 2)
        self.assertIsNone(errors([None])['median_deg'])

    def test_drift_training_changes_only_steering_gradients(self):
        model = Pursuit()
        loss, _ = approach(model, 16, steps=8, drift=True)
        loss.backward()
        self.assertTrue(all(p.grad is None for p in model.predict.parameters()))
        self.assertTrue(all(torch.isfinite(p.grad).all() for p in model.turn.parameters()))
