"""Observe slow rotations from rest without changing the live swim deadline."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from actuation_study import worker, verify
from check_targets import panel as layout
from course_hold import InertialTrack
from projection import Vision
from propulsion_report import events
from rotation_panel import WATERS, check_motion

from .adaptation import Correction, facing
from .benchmark import fingerprint
from .live import load_bundle
from .paint import Pace
from .policy import DT
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, panel
from .steering import VisualSteering
from .timing import load_timing


@torch.inference_mode()
def observe(out, first, adapter):
    out = out.resolve()
    torch.set_num_threads(1)
    visual = VisualSteering(TURN, STUDENT)
    clock = load_timing(CLOCK, visual)
    vision = Vision(**load_bundle(WORLD)['vision'])
    task = panel(first, 'dev', 1, ['fixed'], ['unfamiliar'])[-1]
    task['water'] = WATERS[0]
    out.mkdir(parents=True, exist_ok=False)
    spec = dict(tasks=[[task['seed'], task]], adapter=fingerprint(adapter), timing=clock.sha256)
    (out/'experiment.json').write_text(json.dumps(spec, indent=2))
    pace = Pace(clock, visual.sight, track=True)
    track = InertialTrack()
    arms = dict(online=Correction(clock, True), saved=Correction(clock, False, adapter),
                both=Correction(clock, True, adapter))
    keys, seen = [], []
    curves = {name: [] for name in ('frozen', *arms)}
    with worker(out, vision) as env:
        env.setup(task['mode'], task['water'], spin=task['spin'])
        env.panel = layout(4, 0, 0)
        obs, _ = env.reset(seed=task['seed'])
        for _ in range(round(25/DT)):
            track.update(obs['sensors'])
            pace.observe(obs['eyes'].copy(), torch.tensor(env.eye_pose), 0., rotation=track.R)
            sample = pace.window[0].tolist()
            curve = clock.predict(pace.window.flatten()).numpy()
            keys.append(env.frame_ack)
            seen.append(facing(sample, track.R[0,0]) is not None)
            curves['frozen'].append(curve)
            for name, correction in arms.items():
                curves[name].append(correction.step(curve, sample, track.R[0,0]))
            obs, _, _, _, info = env.step(np.zeros(4, dtype=np.float32))
            if info['hits']:
                raise ValueError('Unexpected physical contact during observation')
        settings = env.settings
    state, _, labels, _ = events(verify(out, settings))
    normals = np.stack([state[k][:3] for k in keys])
    check_motion(task['seed'], task['mode'], 0, np.stack([labels[k][3:] for k in keys]),
                 normals, task['spin'])
    np.savez(out/'curves.npz', **curves, seen=seen, normals=normals)
    score = {}
    for name, rows in curves.items():
        errors = abs(np.stack(rows)[:-20,4] + normals[20:,0])
        score[name] = [float(chunk.mean()) for chunk in np.split(errors, [200,400])]
    summary = dict(usable=sum(seen), seconds=25, one_second_mae_by_turn=score)
    (out/'observation.json').write_text(json.dumps(summary, indent=2))
    print(summary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('adapter', type=Path)
    parser.add_argument('--first', type=int, required=True)
    observe(**vars(parser.parse_args()))
