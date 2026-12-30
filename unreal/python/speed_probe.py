"""Measure online speed forecasts against independent Unreal body positions."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch

from check_targets import panel
from curriculum import Curriculum
from course_hold import CourseHold,load_course
from pilot import Pilot
import projection
from school import PANEL
from speed_estimate import SpeedEstimate,DT,terminal
from straight_probe import open_course,positions


def water_panel(seed,percent):
    # Outbound study controls only. The estimator gets the sensor packet.
    fields = list(PANEL.unpack(panel(*Curriculum.task(4,seed))))
    fields[-1] = percent
    return PANEL.pack(*fields)


def trial(env,pilot,net,seed,drive,levels):
    pilot.reset()
    estimate = SpeedEstimate(pilot.net)
    hold = CourseHold(net)
    env.panel = water_panel(seed,levels[0])
    obs,_ = env.reset(seed=seed)
    result = []
    for percent in levels:
        env.panel = water_panel(seed,percent)
        start = env.frame_ack
        samples = []
        for _ in range(100):
            s = obs['sensors']
            estimate.observe(s)
            action = pilot.command(s,[1.6,0.,0.,0.])
            if drive=='full':
                action[0] = 1.
            env.sway = hold.step(s,0.)
            samples.append(estimate.stats())
            obs,_,_,_,info = env.step(action)
            if info['hits']:
                raise ValueError('Unexpected contact in speed trial')
        result.append(dict(seed=seed,drive=drive,scale=percent/100,start=start,end=env.frame_ack,
                           samples=samples,change=bool(result)))
    return result


def score(out,results):
    coords = positions(out)
    log = (out/'worker-8.log').read_text(errors='replace')
    settings = {}
    for line in log.splitlines():
        if 'DRAG_STUDY ' in line:
            ack,scale = line.split('DRAG_STUDY ')[1].split()
            settings[int(ack)] = float(scale)
    for r in results:
        start = r['start']
        if settings.get(start+2*int(r['change']))!=r['scale']:
            raise ValueError('Missing or incorrect resistance setting in worker log')
        track = np.stack([coords[k] for k in range(start,r['end']+1,2)])
        if len(track)!=101:
            raise ValueError('Incomplete resistance trial')
        observed = float(track[-1,0]-track[-21,0])
        y = np.array([s[r['drive']+'_mps'] for s in r['samples']])
        settled = np.flatnonzero(np.convolve((abs(y-observed)<.05).astype(int),np.ones(10),mode='valid')==10)
        prior = terminal(1.,0.) if r['drive']=='full' else r['samples'][0]['nominal_mps']
        r.update(measured_mps=observed,predicted_mps=float(y[-20:].mean()),
                 error_mps=float(abs(y[-20:].mean()-observed)),
                 nominal_error_mps=abs(observed-prior),
                 at_1s=float(y[20]),at_2s=float(y[40]),
                 within_s=float(settled[0]*DT) if len(settled) else None)
        print(r['scale'],r['drive'],'change' if r['change'] else 'initial',
              'actual, predicted, 1s, 2s, settlement',
              [round(r[key],4) if r[key] is not None else None for key in
               ('measured_mps','predicted_mps','at_1s','at_2s','within_s')])
    (out/'speeds.json').write_text(json.dumps(results,indent=2))


def run(checkpoint,course,out):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    vision = projection.resolve(ck)
    pilot = Pilot(ck['body'])
    net = load_course(course,ck['body'])
    out = out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    results = []
    with open_course(out,vision,extra=('-DragStudy',)) as env:
        for j,levels in enumerate([(65,),(85,),(100,),(140,),(165,),(200,),(65,175),(185,75)]):
            for drive in ('cruise','full'):
                results.extend(trial(env,pilot,net,1417594091+j*320,drive,levels))
                print(levels,drive,flush=True)
    score(out,results)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('course',type=Path)
    p.add_argument('out',type=Path)
    run(**vars(p.parse_args()))
