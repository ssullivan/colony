"""Matched replay with a controlled interruption of binocular paint sightings."""
import argparse
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch

from binocular import Rig
from decision_audit import phase_error
from moving_contact import painted_sector
from odometry import rotate
from projection import Vision,rectify
from propulsion_report import events
from rotation_memory import RotationMemory
from sector_tracker import candidates,guidance,SectorTracker
from surface_aim import DT


def compare(rows,images,cfg,start=40,length=12):
    """Mask both eyes for paint updates only. Keep recorded gaze and IMU.
    Record signed angles separately so scoring cannot alter the forecasts."""
    end = start+length
    if end+10>=len(rows):
        raise ValueError('Not enough frames after the gap')
    legacy,tracker = RotationMemory(),SectorTracker()
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    odom = SimpleNamespace(rig=rig,R=np.eye(3))
    prior = None
    active = False
    output = []
    for tick,row in enumerate(rows[:end+41]):
        gyro = np.asarray(row['sensors'][5:8])
        if prior is not None:
            odom.R = odom.R@rotate(.5*DT*(gyro+prior))
        prior = gyro
        odom.pose = row['pose']
        p = row['prediction']
        seen = False
        if not start<=tick<end:
            ring = p.get('feedback_input',{}).get('ring',p.get('ring_vote',active))
            if active!=ring:
                legacy.reset()
                tracker = SectorTracker()
            active = ring
            boxes = p.get('recovered_rim',p.get('boundary'))
            if active and boxes is not None:
                eyes = rectify(images[tick],cfg)
                obs = painted_sector(eyes,boxes,odom)
                if obs is not None:
                    legacy.update(tick,*obs)
                if tick%2==0:
                    tracker.add(tick,candidates(eyes,boxes,odom))
                seen = True
        if tick<start-1:
            continue
        state = legacy.state(tick)
        old = dict(mark=None,omega=None,sigma=None,tick=tick)
        if state is not None:
            old.update(mark=state[0],omega=state[1],sigma=state[2])
        new = guidance(old,tracker,0.)
        output.append(dict(ack=row['ack'],relative=tick-end,seen=seen,old=old['mark'],new=new['mark']))
    return output


def assess(observations,truth):
    result = {}
    for key in ('old','new'):
        errors = []
        for r in observations:
            err = phase_error(r[key],truth[r['ack']][:3],True)
            errors.append(None if err is None else abs(err))
        def correct(i):
            return errors[i] is not None and errors[i]<=180./7
        begin = next(i for i,r in enumerate(observations) if r['relative']==0)
        # A sustained estimate requires three consecutive in-band frames.
        # Zero means the forecast is already correct at the first return.
        back = next((i for i in range(begin,len(errors)-2)
                     if all(correct(k) for k in range(i,i+3))),None)
        result[key] = dict(before=correct(0),last_blind=correct(begin-1),
                           last_blind_deg=errors[begin-1],
                           recovery_s=None if back is None else (back-begin)*DT)
    return result


def run(roots):
    trials = []
    for root in roots:
        spec = json.loads((root/'experiment.json').read_text())
        if not spec.get('decision_part','').startswith('collect-'):
            raise ValueError('Use development recordings only')
        cfg = Vision(**spec['vision'])
        state = events((root/f"worker-{spec['slot']}.log").read_text(errors='replace'))[0]
        for seed,_,shape,*_ in spec['tasks']:
            if shape!=193:
                continue
            path = root/f'{seed}-N.json'
            rows = json.loads(path.read_text())['diagnostic']
            images = np.load(path.with_suffix('.npy'),mmap_mode='r',allow_pickle=False)
            trials.append(dict(seed=seed,**assess(compare(rows,images,cfg),state)))
    summary = {}
    for field in ['old','new']:
        items = [t[field] for t in trials]
        recover = [x['recovery_s'] for x in items if x['recovery_s'] is not None]
        summary[field] = dict(attempts=len(items),correct_before=sum(x['before'] for x in items),
                              available_at_end=sum(x['last_blind_deg'] is not None for x in items),
                              correct_at_end=sum(x['last_blind'] for x in items),
                              correct_on_return=sum(v==0 for v in recover),recovered=len(recover),
                              median_s=float(np.median(recover)) if recover else None)
    return dict(summary=summary,trials=trials)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('folders',nargs='+',type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    d = run(args.folders)
    args.output.write_text(json.dumps(d,allow_nan=False,indent=2))
    print(d['summary'])
