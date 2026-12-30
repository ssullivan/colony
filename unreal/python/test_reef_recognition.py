import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import torch

from train_recognition import Encoder, augment, contrastive, crop, dataset, retrieval


class RecognitionTest(unittest.TestCase):
    def test_crop_preserves_background(self):
        eye = np.full((256, 256), 133, dtype=np.uint8)
        mask = np.zeros_like(eye)
        self.assertIsNone(crop(eye, mask))
        mask[80:140, 100:160] = 1
        tile = crop(eye, mask)
        self.assertEqual(tile.shape, (64, 64))
        self.assertTrue((tile == 133).all())
        mask[0, 100] = 1
        self.assertIsNone(crop(eye, mask))

    def test_split_guard(self):
        with TemporaryDirectory() as folder:
            np.savez(Path(folder)/"object-0-0.npz", split="test", kind=0, identity=4)
            with self.assertRaisesRegex(ValueError, "split mismatch"):
                dataset(Path(folder), "train")

    def test_standalone_gradient(self):
        model = Encoder()
        logits, z = model(augment(torch.randn(4, 1, 64, 64)))
        self.assertEqual(logits.shape, (4, 5))
        self.assertEqual(z.shape, (4, 64))
        torch.testing.assert_close(z.norm(dim=1), torch.ones(4))
        loss = contrastive(z, torch.tensor([0, 0, 1, 1])) + logits.mean()
        loss.backward()
        self.assertTrue(all(torch.isfinite(p.grad).all() for p in model.parameters()))

    def test_retrieval_excludes_unknown_and_near_views(self):
        rows = [[k, k*10+i, 0, 0, 155] for k in range(6) for i in (3, 4)]
        rows += [[0, 4, a, 0, 240] for a in range(0, 181, 30)]
        labels = torch.tensor(rows)
        z = torch.eye(55)[labels[:, 1]]
        result = retrieval(z, labels)
        self.assertEqual(result["overall"], dict(n=7, top1=1., mAP=1.))
        self.assertEqual(result["by_min_angle"]["135"]["n"], 2)
