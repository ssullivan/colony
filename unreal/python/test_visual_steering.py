"""Fast checks of image geometry, the learned symmetry and the motor handoff."""
import unittest
from unittest.mock import Mock

import numpy as np
import torch

from autonomous.policy import Student
from autonomous.runtime import Independent
from autonomous.sight import Sight, camera_angles
from autonomous.steering import TurnHead
from autonomous.train_steering import samples
from binocular import Rig
from projection import Vision, rectify
from rim_detector import RimNet, peaks, prepare


class Optics(unittest.TestCase):
    def test_camera_rotation_matches_project_rig(self):
        pose = torch.tensor([[14., -6.], [-4., 9.]])
        points = torch.tensor([[[138., 106., 11., .4, 0.], [132., 108., 13., .6, 0.]],
                               [[128., 127.5, 7., .5, 0.], [127., 127.5, 7., .5, 0.]]])
        rig = Rig()
        angles = camera_angles(points, pose, rig.focal)
        for measured, pair, gaze in zip(angles, points, pose):
            x, y = pair.mean(0)[:2]
            ray = torch.tensor([1., (x - 127.5) / rig.focal, (127.5 - y) / rig.focal])
            f, r, u = rig.camera(gaze.tolist(), 0) @ ray
            torch.testing.assert_close(measured[:2], torch.stack((torch.atan2(u, torch.hypot(f, r)),
                                                                 torch.atan2(r, f))))
        torch.testing.assert_close(angles[1, :2], torch.tensor([9., -4.]).deg2rad())

    def test_batch_preprocessing_matches_individual_rectified_eyes(self):
        cfg = Vision('warped', 'matched', 1024, .25, 3.)
        detector = RimNet().eval()
        sight = Sight(detector.state_dict(), vars(cfg))
        eyes = torch.randint(256, (2, 2, 256, 256), dtype=torch.uint8)
        poses = torch.zeros(2, 2)
        fast = sight(eyes, poses)
        with torch.inference_mode():
            for i, pair in enumerate(eyes):
                reference = prepare(rectify(pair.numpy(), cfg), full=True)
                found = peaks(detector(reference))[:, 0]
                expected = camera_angles(found[None], poses[i:i+1], sight.focal)
                torch.testing.assert_close(fast[i], expected[0], atol=1e-5, rtol=1e-5)

    def test_folding_preserves_detector_maps_and_reference_weights(self):
        cfg = Vision('warped', 'matched', 1024, .25, 3.)
        weights = RimNet().state_dict()
        original = Sight(weights, vars(cfg))
        optimized = Sight(weights, vars(cfg), folded=True)
        pixels = torch.rand(2, 1, 256, 256) * 255
        torch.testing.assert_close(optimized.detector(pixels), original.detector(pixels),
                                   atol=1e-5, rtol=1e-5)
        self.assertIsInstance(original.detector.net[1], torch.nn.BatchNorm2d)
        self.assertIsInstance(optimized.detector.net[1], torch.nn.Identity)


class LearnedTurns(unittest.TestCase):
    def test_mirror_changes_sign_and_center_avoids_bias(self):
        net = TurnHead()
        frame = torch.tensor([.1, -.2, .3, .65])
        reflected = frame * torch.tensor([-1, 1, 1, 1])
        torch.testing.assert_close(net(reflected), net(frame) * torch.tensor([-1, 1]))
        torch.testing.assert_close(net(frame[[1, 0, 2, 3]]), net(frame).flip(0))
        self.assertTrue((net(torch.tensor([0., 0., .2, .1])) == 0).all())

    def test_student_keeps_drive_and_uses_applied_motion_next_tick(self):
        body = Mock()
        body.execute.side_effect = lambda sensors, request: (request, [0.] * 4, .1, False)
        world = Mock()
        world.encode.return_value = torch.zeros(1, 64)
        steering = Mock()
        steering.measure.return_value = torch.tensor([.12, .32, .2, .4])
        steering.head.return_value = torch.tensor([-.2, .4])
        student = Student(hidden=8)
        normal = Independent(world, student, body, 335, True)
        visual = Independent(world, student, body, 335, True, steering=steering)
        observation = (np.zeros((2, 256, 256), np.uint8), np.zeros(15, np.float32), (0., 0.))
        base = normal.step(*observation)
        result = visual.step(*observation)
        self.assertEqual(base['proposed'][2:], result['proposed'][2:])
        torch.testing.assert_close(result['executed'][:2], steering.head.return_value)
        torch.testing.assert_close(visual.step(*observation)['x'][-9:], result['executed'])
        with self.assertRaisesRegex(ValueError, 'direct'):
            Independent(world, student, body, 335, True, steering=steering, choose=Mock())

    def test_bad_feature_cache_cannot_shift_teacher_targets(self):
        e = dict(seed=1, x=torch.zeros(2, 94))
        with self.assertRaisesRegex(ValueError, 'misaligned'):
            samples(None, [e], {1: torch.zeros(1, 4)})
