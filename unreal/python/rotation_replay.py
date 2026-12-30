"""Causal historical replay. Only the scorer reads Unreal patch normals."""
from argparse import ArgumentParser
from collections import defaultdict
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch

from binocular import Rig
from odometry import rotate
from projection import Vision,rectify
from propulsion_report import events,first_touches
from rotating_contact import ContactAim
from strategic import DT
from surface_aim import SurfaceAim,extrapolate


def degrees(a,b):
    return float(np.degrees(np.arccos(np.clip(a@b,-1.,1.))))


def replay(folder,arm='H'):
    spec = json.loads((folder/'experiment.json').read_text())
    cfg = Vision(**spec['vision'])
    log = (folder/f"worker-{spec['slot']}.log").read_text(errors='replace')
    truth,_,xyz,_ = events(log)
    touches = first_touches(log)
    losses = defaultdict(list)
    comparisons = defaultdict(list)
    fixes = defaultdict(list)
    recoveries = []
    returns = []
    eligible = defaultdict(int)
    timelines = []
    for seed,path,*_ in spec['tasks']:
        trace = json.loads((folder/f'{seed}-{arm}.json').read_text())['diagnostic']
        images = np.load(folder/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)
        if len(images)!=len(trace):
            raise ValueError('Incomplete replay')
        rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
        prior = SurfaceAim()
        improved = ContactAim(True,False,len(trace))
        R = np.eye(3)
        previous = None
        last = None
        previous_side = None
        cycle = None
        for j,row in enumerate(trace):
            g = np.asarray(row['sensors'][5:8])
            if previous is not None:
                R = R@rotate(.5*DT*(previous+g))
            previous = g
            now = j
            odom = SimpleNamespace(tick=now,rig=rig,x=np.asarray(row['position']),R=R,pose=row['pose'])
            eyes = rectify(images[j],cfg)
            k = row['ack']
            n = truth[k][:3]
            record = dict(seed=seed,tick=now)
            # Measure return to the near hemisphere separately from getting
            # a correct binocular fix. These labels never go into observe().
            near = n@(xyz[k][:3]-xyz[k][3:])>=0.
            if not near:
                cycle = None
            elif previous_side is not None and not previous_side:
                cycle = dict(seed=seed,near_s=now*DT)
                returns.append(cycle)
            previous_side = near
            for mode,model in [('current',prior),('memory',improved)]:
                p = dict(row['prediction'])
                p.pop('patch_normal',None)
                model.observe(SimpleNamespace(meta=p,radius=p.get('radius',.32)),odom,eyes)
                if 'patch_normal' in p:
                    error = degrees(np.array(p['patch_normal']),n)
                    fixes[mode].append(error)
                    record[mode] = error
                    if cycle is not None and error<=180/7:
                        cycle.setdefault(mode,now*DT-cycle['near_s'])
                    if mode=='memory':
                        if last is not None and now-last>5:
                            recoveries.append([now-last,error])
                        last = now
            timelines.append(record)
            # Cut off visual updates at this instant, then score open-loop
            # predictions at future times. Both methods see the same prefix.
            for steps in (5,20,50,70,100):
                if j+steps>=len(trace):
                    continue
                eligible[steps] += 1
                target = truth[trace[j+steps]['ack']][:3]
                actual = {}
                if prior.samples and now-prior.last_center<=12:
                    tick,v = prior.samples[-1]
                    age = (now+steps-tick)*DT
                    if prior.omega is not None or age<=.25:
                        w = prior.omega if prior.omega is not None else np.zeros(3)
                        if age<=5.:
                            actual['extended'] = degrees(extrapolate(v,w,age),target)
                            if age<=2.5:
                                actual['current'] = actual['extended']
                state = improved.memory.state(now+steps)
                if state is not None:
                    actual['memory'] = degrees(state[0],target)
                    if state[2]<=.22:
                        losses['confident',steps].append(actual['memory'])
                for name,x in actual.items():
                    losses[name,steps].append(x)
                if 'extended' in actual and 'memory' in actual:
                    comparisons[steps].append([actual['extended'],actual['memory']])
            if k in touches:
                break
    def stats(x):
        return dict(samples=len(x),median_deg=float(np.median(x)) if x else None,
                    within=sum(v<=180/7 for v in x))
    summary = dict(fixes={key:stats(v) for key,v in fixes.items()},
                   reacquisitions=recoveries,near_side_returns=returns,eligible=eligible,
                   forecast={f'{mode}_{steps}':stats(v) for (mode,steps),v in losses.items()},
                   matched={steps:[stats(list(x)) for x in zip(*v)] for steps,v in comparisons.items()})
    return dict(summary=summary,frames=timelines)


if __name__=='__main__':
    parser = ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--arm',default='H',help='Archived recording to evaluate')
    args = parser.parse_args()
    torch.set_num_threads(1)
    data = replay(args.root,args.arm)
    args.output.write_text(json.dumps(data,indent=2,allow_nan=False))
    for steps,comparison in data['summary']['matched'].items():
        print(steps*DT,comparison)
