"""Publish paired eyes and measured motion from the matched full-policy swims."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image

from propulsion_report import events
from .benchmark import ROOT
from .outer_audit import clocks, worker_log
from .replay import recordings


def motion(positions, times):
    """Meters to target center and speed over the preceding camera interval."""
    dt = np.diff(times)
    if not np.allclose(dt, .05, atol=1e-5):
        raise ValueError('Nonuniform camera interval')
    fish, target = np.split(positions / 100., 2, axis=1)
    speed = np.linalg.norm(np.diff(fish, axis=0), axis=1) / dt
    return dict(speed=[None, *speed.round(4).tolist()],
                distance=np.linalg.norm(target-fish, axis=1).round(4).tolist())


def export(out, reference, student, *, period=None):
    if period:
        with (ROOT/'horizon-matched.csv').open() as f:
            selected = {int(r['seed']):r for r in csv.DictReader(f)
                        if r['period']==period and r['evidence']=='live'}
        arms = [('follow',reference),('horizon',student)]
        scores = {(arm,seed):dict(shape=r['shape']+'-'+str(seed),seconds=r[arm+'_seconds'],
                                 terminal=r[arm+'_terminal']) for seed,r in selected.items() for arm,_ in arms}
    else:
        with (ROOT/'full-policy-live.csv').open() as f:
            scores = {(r['arm'], int(r['seed'])): r for r in csv.DictReader(f)}
        arms = [('guided',reference),('stereo_extended',student)]
    scenes, tasks = {}, {}
    out.mkdir(parents=True, exist_ok=True)
    for arm, panel in arms:
        log = worker_log(panel)
        labels = events(log)[2]
        frames, contacts = clocks(log)
        for e in recordings(panel):
            seed = e['seed']
            score = scores.get((arm, seed))
            if not score or e['arm'] != arm:
                continue
            shape = score['shape']
            if tasks.setdefault(shape, e['task']) != e['task'] or arm in scenes.setdefault(shape, {}):
                raise ValueError('Unmatched or duplicate start')
            keys = e['ack'].tolist()
            times = np.array([frames[k][0] for k in keys])
            end = contacts.get(keys[-1])
            if (end is None) != (score['terminal']=='timeout') or e['terminal'] != score['terminal']:
                raise ValueError('Contact mismatch')
            duration = end-times[0] if end is not None else .05*len(keys)
            if end is not None and not np.isclose(duration, float(score['seconds'])):
                raise ValueError('Incorrect first touch')
            eyes = np.load(e['source'], mmap_mode='r')
            if len(keys) != int(score.get('ticks',len(keys))) or eyes.shape != (len(keys)+1,2,256,256):
                raise ValueError('Camera stream mismatch')
            stream = motion(np.stack([labels[k] for k in keys]), times)
            stream.update(seconds=round(duration,6), terminal=e['terminal'], angle=e.get('error_deg'))
            scenes[shape][arm] = stream
            for start in range(0,len(keys),32):
                pair = eyes[start:min(start+32,len(keys))]
                sheet = Image.new('L',(2048,256*((len(pair)+3)//4)))
                for j,eye in enumerate(pair):
                    sheet.paste(Image.fromarray(np.hstack(eye)),(512*(j%4),256*(j//4)))
                sheet.save(out/f'{shape}-{arm}-{start//32}.webp',quality=85,method=3)
    if len(scenes)!=(len(selected) if period else 5) or not scenes or any(len(s)!=2 for s in scenes.values()):
        raise ValueError('Incomplete pairs')
    filename = f'pairs-{period}.json' if period else 'pairs.json'
    (out/filename).write_text(json.dumps(scenes,allow_nan=False,separators=(',',':')))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('out','reference','student'):
        parser.add_argument(arg,type=Path)
    parser.add_argument('--period',choices=['6.8','22.1'])
    export(**vars(parser.parse_args()))
