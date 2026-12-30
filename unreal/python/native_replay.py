"""Paired retinal replay. Neither control nor training sees scoring labels."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch

from odometry import Odometry
from projection import Vision, rectify
from score_coral import labels
from score_reacquire import trial


@torch.inference_mode()
def replay(folder):
    cfg = Vision(**json.loads((folder/'vision.json').read_text()))
    if cfg.mode!='warped':
        raise ValueError("Replay requires raw warped camera frames")
    truth = labels(folder)
    results = []
    for path in sorted(folder.glob('gaze-*-learned.json')):
        trace = json.loads(path.read_text())
        frames = np.load(path.with_suffix('.npy'),mmap_mode='r')
        if len(frames)!=len(trace['diagnostic']):
            raise ValueError('Incomplete frame history')
        pair = [Odometry((cfg.fov,cfg.baseline_cm/100,cfg.toe),True) for _ in range(2)]
        pair[1].retina = cfg
        for o in pair:
            o.recognition.predictive = True
        records = [[],[]]
        for raw,row in zip(frames,trace['diagnostic']):
            view = rectify(raw,cfg)
            for o,rows in zip(pair,records):
                o.step(view,row['pose'],np.array(row['sensors']),raw)
                rows.append(dict(ack=row['ack'],pose=row['pose'],observed=o.observed,
                                 confirmed=o.recognition.confirmed,control_ms=0))
        result = dict(seed=trace['seed'])
        for key,rows in zip(['rectified','native'],records):
            scores = trial(dict(trace,diagnostic=rows),truth)
            result[key] = {k:scores[k] for k in ('initial','post_visible','post_correct','post_wrong','delay')}
        print(result,flush=True)
        results.append(result)
    (folder/'native-replay.json').write_text(json.dumps(results,indent=2))


if __name__=='__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('folder',type=Path)
    torch.set_num_threads(1)
    replay(ap.parse_args().folder)
