"""Cache independent measurements from the recorded training and development eyes."""
import argparse
from pathlib import Path
from time import perf_counter

import numpy as np
import torch

from .benchmark import fingerprint
from .imitation import load_split
from .sequences import read
from .sight import Sight


def extract(dataset, source, out):
    torch.set_num_threads(2)
    index = read(dataset / 'index.json')
    if fingerprint(source) != index['world']:
        raise ValueError('Use the same hybrid checkpoint as the frozen World')
    ck = torch.load(source, map_location='cpu', weights_only=True)
    detector = ck['rim_state']['model']
    sight = Sight(detector, index['vision'])
    cache = dict(schema=1, dataset=fingerprint(dataset / 'index.json'), detector=detector)
    start = perf_counter()
    for part in ('train', 'dev'):
        cache[part] = {}
        for e in load_split(dataset, index, part):
            path = Path(e['source']).with_suffix('.npy')
            images = np.load(path, mmap_mode='c')
            poses = e['poses'][:, :2]
            if images.shape != (len(poses), 2, 256, 256):
                raise ValueError('Missing or misaligned stereo frames')
            # Small batches keep temporary convolution maps bounded even
            # for a 335-tick timeout. Retain only the four measurements.
            frames = torch.from_numpy(images)
            features = torch.cat([sight(x, p) for x, p in zip(frames.split(8), poses.split(8))])
            cache[part][e['seed']] = features
            print(part, e['seed'], len(features), round(perf_counter() - start, 1), flush=True)
    with out.open('xb') as stream:
        torch.save(cache, stream)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('dataset', 'source', 'out'):
        parser.add_argument(arg, type=Path)
    extract(**vars(parser.parse_args()))
