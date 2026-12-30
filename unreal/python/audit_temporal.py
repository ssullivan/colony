"""Verify causal single-frame inference against batched replay and time it on CPU."""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch

from train_temporal import VISION
from temporal_recognition import TemporalRecognizer


def audit(folder, out):
    torch.set_num_threads(1)
    model = TemporalRecognizer(out/'best.pt', VISION)
    replay = np.load(out/'test.npz')
    replay_seeds = replay['seed']
    times = []
    pixels = []
    scores = []
    for i in range(15, 21):
        model.reset()
        path = folder/f'gaze-{i}-learned.json'
        seed = json.loads(path.read_text())['seed']
        for eyes in np.load(path.with_suffix('.npy')):
            assert seed == replay_seeds[len(scores)]
            start = time.perf_counter()
            pixel, confidence = model.detect(eyes)
            times.append(1000*(time.perf_counter()-start))
            scores.append(confidence)
            pixels.append(pixel if pixel is not None else [np.nan]*2)
    np.testing.assert_allclose(scores, replay['scores'], atol=.002)
    np.testing.assert_allclose(pixels, replay['temporal'], equal_nan=True)
    print('frames', len(times), 'CPU median/p95 ms after 10 warmup frames',
          np.percentile(times[10:], [50, 95]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    audit(args.folder, args.out)
