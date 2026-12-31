"""Matched first-contact transfer test with no shape input to the controller."""
import argparse
from pathlib import Path
import random
from actuation_study import NORMAL, spin_token
from spiky import SOLIDS
from .benchmark import ROOT
from .interception import options
from .shape_intercept import make_factory
from .facet_control import DEFAULT_READER, POLAR_READER, SPEED_MODELS, SURFACE_ARMS, VARIANTS, experiment
from .live import run
from .hull_native import surface_ready
from .surface_calibration import WEIGHTS as BLIND_WEIGHTS
from .range_model import WEIGHTS as RANGE_WEIGHTS
from .outer_audit import clocks, worker_log, write
from .outer_trial import render_slot
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD, VisualSteering, load_timing, load_pursuit

SHAPES={193:'torus',196:'spiky',**SOLIDS,0:'sphere'}
FINE_WORKER = ROOT/'Local/FineSpin/Binaries/Win64/UnrealEditor-Colony.dll'


def starts(rng,periods,balanced):
    """Keep the original draw order unless a four-way comparison is requested."""
    used=set()
    for j,period in enumerate(periods):
        spin_token([period,period,2.5])
        if not balanced:
            base=rng.randrange(100000,700000000)
            yield period,'HV'[j%2],(base & ~2) | ((j//2%2)<<1)
            continue
        # Cross spin sign and translation axis. Randomize their association
        # with the four phase quadrants and tilt bands independently.
        phases=rng.sample(range(4),4)
        tilts=rng.sample(range(4),4)
        for i in range(4):
            while True:
                base=(rng.randrange(100000,700000000)&~2) | (i//2<<1)
                if (base>>16)%32//8!=phases[i] or (base>>6)%61*4//61!=tilts[i]:
                    continue
                block={base+k*(61<<22) for k in range(len(SHAPES))}
                if not used.intersection(block):
                    used.update(block)
                    break
            yield period,'HV'[i%2],base


def schedule(seed,periods,balanced=False):
    rng=random.Random(seed)
    rows=[]
    for period,axis,base in starts(rng,periods,balanced):
        # Offsets keep the 32 phases, spin sign, tilt and translation bits
        # unchanged while guaranteeing a worker reset between meshes.
        for i,shape in enumerate(SHAPES):
            mode=('varSpinRing' if shape==193 else 'varSpin')+axis
            rows.append(dict(seed=base+i*(61<<22),mode=mode,shape=shape,water=NORMAL,
                lesson=SHAPES[shape],painted=True,blackout=[0,0],shape_panel=True,
                spin=[period,period,2.5],limit_ticks=1355))
    return rows


def select_tasks(seed,periods,shapes=None,period_filter=None,balanced=False):
    tasks=schedule(seed,periods,balanced)
    if shapes:
        tasks=[t for t in tasks if t['lesson'] in shapes]
    if period_filter:
        tasks=[t for t in tasks if t['spin'][0] in period_filter]
    if not tasks:
        raise ValueError('No matching targets in schedule')
    return tasks


def conditions(seed,shape):
    """Worker settings for the score file only. The torus turns about X."""
    return dict(spin_sign=-1 if seed&2 else 1,
                initial_phase_deg=360*((seed>>16)%32)/32,
                tilt_deg=None if shape=='torus' else (15+(seed>>6)%61)*(-1 if seed&1 else 1))


def controller(variant=None,facets=None):
    if variant:
        return variant
    if facets is None and not DEFAULT_READER.is_file():
        return 'routed'
    if not POLAR_READER.is_file():
        return 'spikes'
    if not SPEED_MODELS['glimpse'].is_file():
        return 'guided'
    if FINE_WORKER.is_file() and surface_ready():
        if not BLIND_WEIGHTS.is_file():
            return 'surface_turn'
        return 'surface_inverse' if RANGE_WEIGHTS.is_file() else 'surface_peak'
    return 'glimpse'


def set_blackout(tasks,blackout):
    """Set the two-eye cutoff in 20 Hz exposures, independent of physics rate."""
    start,duration = blackout
    if start<0 or duration<1 or any(start+duration>t['limit_ticks'] for t in tasks):
        raise ValueError('Expected a positive blackout inside the swim budget')
    for t in tasks:
        t['blackout'] = [start,duration]


def trial(out,seed,periods,slot,baseline=False,torus_only=False,facets=None,variant=None,
          shapes=None,period_filter=None,balanced=False,only_seeds=None,fine_spin=False,blackout=None):
    if shapes and torus_only:
        raise ValueError('Choose either --shapes or --torus-only')
    if baseline and variant:
        raise ValueError('Choose either --baseline or --variant')
    tasks=select_tasks(seed,periods,shapes,period_filter,balanced)
    if facets is not None:
        if baseline or torus_only or variant=='routed':
            raise ValueError('Faceted trial requires a separate panel')
        if not shapes:
            tasks=[t for t in tasks if t['shape'] in SOLIDS]
    if torus_only:
        tasks=[t for t in tasks if t['shape']==193]
    if only_seeds is not None:
        tasks=[t for t in tasks if t['seed'] in only_seeds]
        if not tasks or sorted(t['seed'] for t in tasks)!=sorted(only_seeds):
            raise ValueError('Every selected seed must occur exactly once')
    if blackout is not None:
        set_blackout(tasks,blackout)
    variant=controller(variant,facets) if not baseline else None
    # Keep the contact rollout and the worker on the same substep clock.
    if fine_spin or variant in SURFACE_ARMS:
        for task in tasks:
            task['worker_hz']=120
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    if baseline:
        arms={'intercept':(STUDENT,lambda *_:options(visual,clock,lead))}
    elif variant!='routed':
        arms={variant:(STUDENT,experiment(visual,clock,lead,facets or DEFAULT_READER,variant))}
    else:
        print('Using the earlier cap and ring controller.')
        arms={'routed':(STUDENT,make_factory(visual,clock,lead))}
    with render_slot(ROOT/'Local'):
        print('Controller:',next(iter(arms)),flush=True)
        episodes=run(WORLD,out,tasks,arms,slot=slot)
    frames,contacts=clocks(worker_log(out))
    rows=[]
    for e in episodes:
        task=e['task']
        first,last=int(e['ack'][0]),int(e['ack'][-1])
        rows.append(dict(shape=task['lesson'],period=task['spin'][0],axis=task['mode'][-1],
                         seed=e['seed'],terminal=e['terminal'],hit=int(e['terminal']=='paint'),
                         angle_deg=e.get('error_deg'),seconds=contacts[last]-frames[first][0] if last in contacts else None,
                         **conditions(e['seed'],task['lesson'])))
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
    parser.add_argument('--shapes',choices=list(SHAPES.values()),nargs='+',
                        help='Filter after generating the matched schedule, preserving seeds')
    parser.add_argument('--period-filter',type=float,nargs='+',help='Keep selected periods with their original seeds')
    parser.add_argument('--slot',type=int,choices=[7,8],default=7)
    parser.add_argument('--baseline',action='store_true',help='Replay the original sphere-only controller')
    parser.add_argument('--balanced',action='store_true',
                        help='Each period gets H and V crossings for both spin signs with stratified phase and tilt')
    parser.add_argument('--fine-spin',action='store_true',help='Use isolated 120 Hz worker with 20 Hz control')
    parser.add_argument('--blackout',type=int,nargs=2,metavar=('START','DURATION'),
                        help='Blank both cameras for DURATION exposures from START (20 Hz, zero based)')
    parser.add_argument('--torus-only',action='store_true',help='Restrict the environment to moving rings')
    parser.add_argument('--only-seeds',type=int,nargs='+',help='Keep specific seeds in schedule order')
    parser.add_argument('--facets',type=Path,help='Reader checkpoint for cube, octahedron and cylinder trials')
    parser.add_argument('--variant',choices=['routed',*VARIANTS])
    trial(**vars(parser.parse_args()))
