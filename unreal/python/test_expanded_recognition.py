import unittest

import numpy as np
import torch

from expand_recognition import batch, identify, paired_interval, sample_groups
from recognition_design import poses, structures
from recognition_diagnostics import edges


class ExpandedTest(unittest.TestCase):
    def test_splits_and_poses(self):
        data = list(structures())
        self.assertEqual(len(data), 116)
        self.assertEqual(len(set((k, i) for i, k, _ in data)), len(data))
        for part in ("train", "val", "test"):
            cases = [k for _, k, s in data if s == part]
            self.assertEqual(set(cases)-set(range(5)), {5, 8, 9} if part == "test" else {6, 7})
            views = list(poses(part))
            self.assertEqual(len(set(views)), 32)
            self.assertEqual(views[0], (0, 165, 0, 0))
            self.assertEqual(sum(abs(p) >= 50 for _, _, p, _ in views), 16)
            for i, k, s in data:
                if s == part:
                    self.assertGreater(i, 4)
                    self.assertFalse(any(ii == i and ss != part for ii, _, ss in data))

    def test_balanced_sampler(self):
        y = torch.tensor([[k, 1000+100*k+i] for i, k, s in structures() if s == "train"
                           for _ in range(5)])
        sample = y[batch(sample_groups(y))]
        self.assertEqual(torch.bincount(sample[:, 0]).tolist(), [12]*5+[0, 8, 8])
        self.assertTrue((sample[:, 1].unique(return_counts=True)[1] == 4).all())

    def test_gallery_ignores_unfamiliar(self):
        y = torch.tensor([[k, 1000+100*k+i, yaw, pitch, d] for i, k, s in structures()
                          if s == "test" for _, d, pitch, yaw in poses(s)])
        z = torch.eye(32)[y[:, 1].unique(return_inverse=True)[1]]
        self.assertEqual(identify(z, y), dict(fallback=[], gallery=20, queries=320, top1=1., mAP=1.))
        self.assertEqual(identify(z[1:], y[1:])["fallback"], [1022])
        with self.assertRaises(ValueError):
            identify(z[16:], y[16:])

    def test_resample_whole_structures(self):
        a = {str(1000+100*k+i): .25 for i, k, s in structures() if s == "test" and k < 5}
        b = {key: .75 for key in a}
        self.assertEqual(paired_interval(a, b)["interval95"], [.5, .5])

    def test_boundary_unsigned_wrap(self):
        eye = np.array([[[255, 1], [200, 10]]], dtype=np.uint8)
        mask = np.array([[[1, 0], [1, 0]]], dtype=np.uint8)
        self.assertEqual(sorted(edges(eye, mask)), [190, 254])
