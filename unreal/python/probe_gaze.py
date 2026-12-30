"""Isolate single-count camera changes on fixed sensor and pose histories."""
import argparse
import contextlib
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import numpy as np

from control_replay import run


def perturb(frames,seed):
    """Change one random pixel per frame by exactly one code, without wrapping."""
    rng = np.random.default_rng(seed)
    result = frames.copy()
    flat = result.reshape(len(result),-1)
    idx = (np.arange(len(result)),rng.integers(flat.shape[1],size=len(result)))
    flat[idx] ^= np.uint8(1)
    return result


def probe(source,other,count,seed):
    trace = json.loads(source.read_text())
    rows = trace['diagnostic'][:count]
    trace['diagnostic'] = rows
    original = np.load(source.with_suffix('.npy'),mmap_mode='r')[:count]
    variants = {'random':perturb(original,seed)}
    if other:
        second = json.loads(other.read_text())
        if trace['seed']!=second['seed'] or trace['beacon']!=second['beacon']:
            raise ValueError('Use the same reef and target')
        paired = np.load(other.with_suffix('.npy'),mmap_mode='r')[:count]
        if original.shape!=paired.shape or any(
                r[k]!=s[k] for r,s in zip(rows,second['diagnostic']) for k in ('pose','sensors')):
            raise ValueError('Stop before the first pose or sensor difference')
        changed = np.argwhere(original!=paired)
        if len(changed)>12:
            raise ValueError('Choose a shorter prefix to isolate up to 12 pixel changes')
        variants['paired'] = paired
        for i,index in enumerate(changed):
            image = original.copy()
            key = tuple(index)
            image[key] = paired[key]
            variants[f'pixel-{i}'] = image
            print(i,index.tolist(),int(original[key]),int(paired[key]))
    with TemporaryDirectory() as tmp:
        directory = Path(tmp)
        (directory/'trial.json').write_bytes((source.parent/'trial.json').read_bytes())
        clip = directory/source.name
        clip.write_text(json.dumps(trace))
        output = directory/'result.json'

        def replay(frames):
            np.save(clip.with_suffix('.npy'),frames)
            with contextlib.redirect_stdout(io.StringIO()):
                run(clip,output)
            return json.loads(output.with_suffix('.actions').read_text())

        for flags in ('reference','gaze'):
            with patch.dict(os.environ,COLONY_FAST=flags):
                base = replay(original)
                for label,frames in variants.items():
                    alt = replay(frames)
                    changes = [sum(a[i]!=b[i] for a,b in zip(base,alt)) for i in range(3)]
                    delta = max(abs(x-y) for a,b in zip(base,alt) for x,y in zip(a[1],b[1]))
                    print(flags,label,'ticks',len(base),'motor/gaze/fin changes',changes,
                          'max gaze change in degrees',delta,flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--other',type=Path)
    parser.add_argument('--count',type=int,default=19)
    parser.add_argument('--seed',type=int,default=2483)
    probe(**vars(parser.parse_args()))
