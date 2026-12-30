"""Reproduce individual randomized proxy swims for control debugging."""
import argparse
import csv
import math
from pathlib import Path
import numpy as np
import torch
from .approach_proxy import path,swim,write,DT
from .spin_trial import VisualSteering,TURN,STUDENT,CLOCK,LEAD,load_timing,load_pursuit


@torch.inference_mode()
def diagnose(root,out,arm,seed,n,max_period=None):
    torch.set_num_threads(1)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    with root.open() as f:
        cases=[r for r in csv.DictReader(f) if r['arm']==arm]
    if not cases:
        raise ValueError('No cases for this arm')
    longest=max(float(r['period']) for r in cases)
    if max_period is not None and max_period<longest:
        raise ValueError('Maximum period is shorter than the recorded cases')
    ticks=335+round(2*(max_period or longest)/DT)
    if 'limit_ticks' in cases[0]:
        limits={int(c['limit_ticks']) for c in cases}
        if len(limits)!=1 or (max_period is not None and ticks not in limits):
            raise ValueError('Inconsistent proxy deadlines')
        ticks=limits.pop()
    rows=[]
    for case in cases:
        if int(case['hit']):
            continue
        key=int(case['seed'])
        j,k=divmod(key-seed,1000)
        order=np.random.default_rng(seed+j).permutation(n)
        rng=np.random.default_rng(key)
        rng.uniform(15,75)
        rng.choice([-1,1])
        phase=float(case['phase']) if 'phase' in case else math.tau*(order[k]+rng.uniform())/n
        target,mark=path(float(case['period']),float(case['tilt']),int(case['direction']),phase,int(case['mode']),key,ticks)
        trace=[]
        r=swim(clock,lead,arm,target,mark,key,ticks,trace)
        if r['hit'] or (r['contact_s'] is not None and abs(float(case['contact_s'])-r['contact_s'])>.001):
            raise ValueError('Changed proxy or scenario')
        print(key,round(float(case['period']),2),len(trace),sum(r['seen'] for r in trace),
              round(trace[-1]['rate'] or 0.,3),round(trace[-1]['confidence'],2),trace[-1]['mode_sync'],flush=True)
        rows.extend(dict(seed=key,**step) for step in trace)
    if rows:
        write(out,rows)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--arm',default='anchor')
    p.add_argument('--seed',type=int,default=778243)
    p.add_argument('--n',type=int,default=16)
    p.add_argument('--max-period',type=float,help='Original maximum for partial legacy CSVs')
    diagnose(**vars(p.parse_args()))
