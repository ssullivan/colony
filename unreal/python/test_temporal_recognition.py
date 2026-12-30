import tempfile
import unittest
from pathlib import Path
from dataclasses import asdict

import numpy as np
import torch

from temporal_recognition import (LAGS, PIXEL, POSITION, Pyramid, TemporalHead,
                                  TemporalRecognizer, WARP, windows)
from train_temporal import VISION, metrics, predict, rays


class TemporalTests(unittest.TestCase):
    def test_history(self):
        idx = torch.arange(12)
        w = windows(idx, (idx >= 4).long()*4)
        self.assertTrue((w <= idx[:, None]).all())
        self.assertEqual(w[4].tolist(), [4]*4)
        self.assertEqual(w[10].tolist(), [10, 9, 7, 4])

    def test_calibration(self):
        self.assertTrue(torch.allclose(PIXEL+PIXEL.flip(0), torch.full_like(PIXEL, 255.)))
        self.assertGreater(float(POSITION[-1, 0, 0]), float(POSITION[-1, 16, 16]))
        self.assertLess(float((PIXEL[16*32+16]-127.5).abs().max()), 1.1)

    def test_contract(self):
        with self.assertRaises(ValueError):
            Pyramid()(torch.zeros(1, 2, 256, 256))
        with self.assertRaises(ValueError):
            Pyramid()(torch.zeros(2, 256, 256, dtype=torch.uint8))

    def test_visibility(self):
        pixels = torch.full((5, 2), 127.5)
        r = dict(visible=torch.tensor([True, True, False, False, False]),
                 cam=rays(pixels), inside=torch.tensor([True]*4+[False]),
                 small=torch.ones(5, dtype=torch.bool), tiny=torch.ones(5, dtype=torch.bool),
                 blocked=torch.tensor([0, 256, 257, 512, 0]))
        pixels[1] = torch.nan
        m = metrics(r, pixels)
        self.assertEqual(m['partial'], [0, 1])
        self.assertEqual(m['heavy'], [1, 1])
        self.assertEqual(m['blank_calls'], [2, 2])
        self.assertEqual(m['precision'], [1, 3])

    @torch.no_grad()
    def test_stream_matches_replay(self):
        base, head = Pyramid().eval(), TemporalHead().eval()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'model.pt'
            torch.save(dict(pyramid=base.state_dict(), head=head.state_dict(), threshold=0.,
                            vision=asdict(VISION), lags=LAGS), path)
            with self.assertRaises(ValueError):
                TemporalRecognizer(path, WARP)
            stream = TemporalRecognizer(path, VISION)
            eyes = torch.randint(256, (9, 2, 256, 256), dtype=torch.uint8)
            features = torch.cat([base(frame[None]) for frame in eyes]).half()
            scores, pixels = predict(head, (features, {'start': torch.tensor([0]*8+[8])}))
            for t, frame in enumerate(eyes):
                if t == 8:
                    stream.reset()
                pixel, score = stream.detect(frame)
                self.assertAlmostEqual(score, scores[t].item(), places=5)
                np.testing.assert_allclose(pixel, pixels[t].numpy())
            self.assertEqual(len(stream.history), 1)
