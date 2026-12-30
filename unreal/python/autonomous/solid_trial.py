"""Matched first-contact transfer test with no shape input to the controller."""
import argparse
from pathlib import Path
import random
from actuation_study import NORMAL, spin_token
from spiky import SOLIDS
from .benchmark import ROOT
from .interception import options
from .shape_intercept import make_factory
from .live import run
from .outer_audit import clocks, worker_log, write
from .outer_trial import render_slot
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD, VisualSteering, load_timing, load_pursuit

SHAPES={193:'torus',196:'spiky',**SOLIDS,0:'sphere'}


def schedule(seed,periods):
    rng=random.Random(seed)
    rows=[]
    for j,period in enumerate(periods):
        spin_token([period,period,2.5])
        base=rng.randrange(100000,700000000)
        base=(base & ~2) | ((j//2%2)<<1)
        axis='HV'[j%2]
        # Offsets keep the 32 phases, spin sign, tilt and translation bits
        # unchanged while guaranteeing a worker reset between meshes.
        for i,shape in enumerate(SHAPES):
            mode=('varSpinRing' if shape==193 else 'varSpin')+axis
            rows.append(dict(seed=base+i*(61<<22),mode=mode,shape=shape,water=NORMAL,
                lesson=SHAPES[shape],painted=True,blackout=[0,0],shape_panel=True,
                spin=[period,period,2.5],limit_ticks=1355))
    return rows


def trial(out,seed,periods,slot,baseline=False,torus_only=False):
    tasks=schedule(seed,periods)
    if torus_only:
        tasks=[t for t in tasks if t['shape']==193]
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    if baseline:
        arms={'intercept':(STUDENT,lambda *_:options(visual,clock,lead))}
    else:
        arms={'routed':(STUDENT,make_factory(visual,clock,lead))}
    with render_slot(ROOT/'Local'):
        episodes=run(WORLD,out,tasks,arms,slot=slot)
    frames,contacts=clocks(worker_log(out))
    rows=[]
    for e in episodes:
        task=e['task']
        first,last=int(e['ack'][0]),int(e['ack'][-1])
        rows.append(dict(shape=task['lesson'],period=task['spin'][0],axis=task['mode'][-1],
                         seed=e['seed'],terminal=e['terminal'],hit=int(e['terminal']=='paint'),
                         angle_deg=e.get('error_deg'),seconds=contacts[last]-frames[first][0] if last in contacts else None))
    write(out/'shapes.csv',rows)
    for name in SHAPES.values():
        block=[r for r in rows if r['shape']==name]
        if not block:
            continue
        print(name,sum(r['hit'] for r in block),len(block),[r['terminal'] for r in block])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--seed',type=int,default=622817)
    parser.add_argument('--periods',type=float,nargs='+',default=[6.,1.6,12.5,25.5])
    parser.add_argument('--slot',type=int,choices=[7,8],default=7)
    parser.add_argument('--baseline',action='store_true',help='Replay the original sphere-only controller')
    parser.add_argument('--torus-only',action='store_true',help='Restrict the environment to moving rings')
    trial(**vars(parser.parse_args()))
