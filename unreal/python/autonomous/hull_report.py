"""Verify the motor sequence chosen under the same pre-commit observations."""
import argparse
from pathlib import Path
import json

import numpy as np
import torch

from .cube_approach import audit
from .hull_plan import commands
from .landing_report import summary
from .outer_audit import write
from .replay import recordings
from .hull_native import Native,DLL


def replay_search(a,i,backend,rounds,outline=False):
    from course_hold import InertialTrack
    from .facet_memory import FaceTrack
    from .hull_rollout import motor_state
    from .hull_plan import plan
    memory,body = FaceTrack(),InertialTrack()
    origin = np.zeros(3)
    if outline:
        from .cube_outline import Outline
        from projection import Vision
        tracker = Outline()
        calibration = Vision('warped','matched',1024,.25,3.)
        images = np.load(a['source'],mmap_mode='r')
    for j,s in enumerate(a['sensors'][:i+1]):
        body.update(s.numpy())
        origin += body.velocity*.05
        if outline:
            tracker.observe(images[j],body,origin,a['motion'][j],j==i,calibration)
        if j>=4:
            memory.advance(a['general'][j][2])
    m = a['motion'][i]
    offsets = (m-m.new_tensor(origin[[2,1]])[:,None]).numpy()
    motors = motor_state(s.numpy(),a['sent'][:i,4].numpy())
    state = body.R,body.velocity,body.gyro,motors,origin
    t = a['outer'][i]
    track = None
    if outline:
        track = tracker.estimate(t['gap']+.425+.15*body.R[0,0]-.04,memory.axis,
                                 np.arctan2(memory.phase[1],memory.phase[0]),memory.rate,calibration)
    return plan(state,offsets,t['gap'],memory.axis,np.arctan2(memory.phase[1],memory.phase[0]),
                memory.rate,t['phase_time'],backend=backend,rounds=rounds,track=track)


def verify_plan(a,b):
    baseline = 'hull_refine' if b['arm']=='hull_outline' else 'rim_entry'
    if a['task']!=b['task'] or a['arm']!=baseline or b['arm'] not in ('hull_plan','hull_refine','hull_outline'):
        raise ValueError('Require matched baseline and planned swims')
    (i,plan), = [(i,t['hull_plan']) for i,t in enumerate(b['outer']) if 'hull_plan' in t]
    for key in ('sent','applied'):
        torch.testing.assert_close(a[key][:i],b[key][:i],rtol=0,atol=0)
    if b['forced'][i:].any():
        raise ValueError('Escape replaced motor plan')
    sent = b['sent'][i:].numpy()
    expected = commands(np.array([plan['params']]),len(sent))[0]
    np.testing.assert_allclose(sent,expected,atol=1.e-7,rtol=0)
    return i,plan


def paired(pairs):
    seen = set()
    backend = Native() if DLL.is_file() else None
    for base,panel in pairs:
        if len({json.loads((p/'experiment.json').read_text())['worker'] for p in (base,panel)})!=1:
            raise ValueError('Different workers')
        scores = {(r['arm'],r['seed']):r for r in audit([base,panel],hull=True)}
        for a,b in zip(recordings(base),recordings(panel),strict=True):
            family = a['seed']%(61<<22)
            if family in seen:
                raise ValueError('Repeated start')
            seen.add(family)
            tick,plan = verify_plan(a,b)
            rounds = 1 if b['arm']=='hull_plan' else 3
            if plan.get('rounds',1)!=rounds:
                raise ValueError('Unexpected search configuration')
            commands,info = replay_search(b,tick,backend,rounds,b['arm']=='hull_outline')
            np.testing.assert_allclose(info['params'],plan['params'],rtol=0,atol=1.e-6)
            np.testing.assert_allclose(commands[:len(b['sent'])-tick],b['sent'][tick:].numpy(),rtol=0,atol=1.e-6)
            old = scores[a['arm'],a['seed']]
            row = dict(base=old['terminal'],base_angle=old['angle_deg'],base_s=old['seconds'],
                       **scores[b['arm'],b['seed']],tick=tick,planned_deg=plan['angle'],
                       planned_s=tick*.05+plan['seconds'],plan_ms=float(b['control_ms'][tick]),
                       p95_ms=float(np.percentile(b['control_ms'].numpy(),95)))
            if b['arm']=='hull_outline':
                row.update(fit_px=plan.get('outline_px'),fit_rate=plan.get('rate'),
                           depth_m=plan.get('depth_m'),center_residual_m=plan.get('center_error'))
            yield row


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pair',type=Path,nargs=2,action='append',required=True)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    rows = list(paired(args.pair))
    print(summary(rows))
    print('median commitment tick ms',np.median([r['plan_ms'] for r in rows]))
    write(args.out,rows)
