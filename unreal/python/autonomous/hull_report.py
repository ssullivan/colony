"""Audit paired approaches, including each revision of the motor sequence."""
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
from .facet_control import FAST_HULL_ARMS


def search_inputs(a,i,outline=False,*,extended=False,min_rate=11.5,history=None):
    """Build a planning state using only the sensor history through tick i."""
    from course_hold import InertialTrack
    from .facet_memory import FaceTrack
    from .hull_rollout import motor_state
    memory,body = FaceTrack(),InertialTrack()
    memory.fast = a['arm'] in FAST_HULL_ARMS
    origin = np.zeros(3)
    if outline:
        from .cube_outline import Outline
        from projection import Vision
        from .edge_calibration import Calibration
        calibration_model = Calibration() if a['arm'] in ('hull_calibrated',*FAST_HULL_ARMS) else None
        if 'edge_sha256' in a and a['edge_sha256']!=getattr(calibration_model,'sha256',None):
            raise ValueError('Different stereo calibration')
        if calibration_model and a['seed']%(61<<22) in calibration_model.families:
            raise ValueError('Start used to train edge calibration')
        tracker = Outline(calibration_model,extended=extended)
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
                                 np.arctan2(memory.phase[1],memory.phase[0]),memory.rate,calibration,min_rate=min_rate)
        if history is not None:
            history.extend((tracker,calibration))
    return (state,offsets,t['gap'],memory.axis,np.arctan2(memory.phase[1],memory.phase[0]),
            memory.rate,t['phase_time']),track


def replay_search(a,i,backend,rounds,outline=False,tangent=False,rolling=False):
    from .hull_plan import proposals
    args,track = search_inputs(a,i,outline,extended=a['arm']=='hull_history')
    if a['arm'] in ('hull_windows','hull_history'):
        from .window_policy import WindowPolicy
        from .hull_plan import compete
        policy = WindowPolicy()
        if a['window_sha256']!=policy.sha256 or a['seed']%(61<<22) in policy.families:
            raise ValueError('Changed model or reused training family')
        search = compete(*args,backend=backend,track=track,policy=policy)
    else:
        search = proposals(*args,backend=backend,rounds=rounds,track=track,
                           tangent=tangent,rolling=rolling,returning=a['arm']=='hull_return')
    result = next(search)
    if rolling:
        for j,update in enumerate(search,i+1):
            if j>=len(a['sent']):
                break
            saved = a['outer'][j]['hull_revision']
            for key in update[1]:
                np.testing.assert_allclose(saved[key],update[1][key],rtol=0,atol=1.e-6)
            result = update
    return result


def verify_plan(a,b):
    baseline = {'hull_plan':'rim_entry','hull_refine':'rim_entry','hull_outline':'hull_refine',
                'hull_tangent':'hull_outline','hull_rolling':'hull_outline',
                'hull_calibrated':'hull_rolling','hull_fast':'hull_calibrated',
                'hull_fast2':'hull_fast','hull_return':'hull_fast2','hull_windows':'hull_return',
                'hull_history':'hull_windows'}.get(b['arm'])
    if a['task']!=b['task'] or not baseline or a['arm']!=baseline:
        raise ValueError('Require matched baseline and planned swims')
    (i,plan), = [(i,t['hull_plan']) for i,t in enumerate(b['outer']) if 'hull_plan' in t]
    # Fast tracking changes the route before the motor search begins.
    if b['arm']!='hull_fast':
        for key in ('sent','applied'):
            torch.testing.assert_close(a[key][:i],b[key][:i],rtol=0,atol=0)
    if b['forced'][i:].any():
        raise ValueError('Escape replaced motor plan')
    sent = b['sent'][i:].numpy()
    expected = commands(np.array([plan['params']]),len(sent))[0]
    for j,t in enumerate(b['outer'][i+1:],1):
        if 'hull_revision' in t:
            plan = t['hull_revision']
            expected[j:] = commands(np.array([plan['params']]),len(sent))[0,j:]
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
            rounds = {'hull_plan':1,'hull_tangent':5,'hull_fast2':2,'hull_return':2,'hull_windows':2,'hull_history':2}.get(b['arm'],3)
            if b['outer'][tick]['hull_plan'].get('rounds',1)!=rounds:
                raise ValueError('Unexpected search configuration')
            rolling = b['arm'] in ('hull_rolling','hull_calibrated',*FAST_HULL_ARMS)
            first = b['outer'][tick]['hull_plan']
            outline = rolling or b['arm'] in ('hull_outline','hull_tangent')
            commands,info = replay_search(b,tick,backend,rounds,outline,rolling or b['arm']=='hull_tangent',rolling)
            np.testing.assert_allclose(info['params'],plan['params'],rtol=0,atol=1.e-6)
            np.testing.assert_allclose(commands[:len(b['sent'])-tick],b['sent'][tick:].numpy(),rtol=0,atol=1.e-6)
            old = scores[a['arm'],a['seed']]
            row = dict(base=old['terminal'],base_angle=old['angle_deg'],base_s=old['seconds'],
                       **scores[b['arm'],b['seed']],tick=tick,planned_deg=plan['angle'],
                       planned_s=tick*.05+plan['seconds'],plan_ms=float(b['control_ms'][tick]),
                       p95_ms=float(np.percentile(b['control_ms'].numpy(),95)))
            if outline:
                row.update(fit_px=first.get('outline_px'),fit_rate=first.get('rate'),
                           depth_m=first.get('depth_m'),center_residual_m=first.get('center_error'))
            if rolling:
                row.update(initial_deg=first['angle'],revisions=sum('hull_revision' in t for t in b['outer']),
                           peak_ms=float(b['control_ms'][tick:].max()))
            if 'delay_s' in first:
                row.update(delay_s=plan['delay_s'])
                if b['arm'] in ('hull_windows','hull_history'):
                    row.update(initial_delay_s=first['delay_s'])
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
