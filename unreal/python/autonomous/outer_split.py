"""Independent, preassigned families for the rotation extrapolation experiment."""
import argparse
import json
import random
from pathlib import Path
from rotation_panel import WATERS
from .benchmark import ROOT, fingerprint
from .rotation_split import AXES, PARENTS, excluded
from .sequences import family, exclusions

MOTION = ROOT/'Local/general-1/motion.json'
WEIGHTS = {**PARENTS,'motion':MOTION}
# Tenths of a second, inclusive. Stress stays outside even the wider comparison.
BANDS = dict(dev=[[15,16],[122,125]],confirm=[[17,19],[105,120]],
             stress=[[12,14],[130,150]],regression=[[30,30],[60,60],[35,38],[77,81]])
MASKS = (1,3,6,8,10,12)
SLOW_BANDS = dict(BANDS,early=[[105,120]],boundary=[[95,104]])
LONG_PERIODS=(12.,13.,14.,15.,18.,20.,23.,25.5)
LONG_BANDS={'endurance':[[120,255]]}
MIXED_PERIODS=(1.3,1.6,1.9,2.4,3.,4.5,5.,6.,7.4,8.8,9.5,10.,
               10.5,11.2,11.8,12.,12.5,13.5,14.5,15.,17.,19.,22.,25.5)
MIXED_BANDS={'mixed':[[13,255]]}


def mixed_panel(seed,n):
    if n<1 or n%len(MIXED_PERIODS):
        raise ValueError('Mixed comparison requires whole blocks of 24 families')
    tasks=long_panel(seed,n)['endurance']
    rng=random.Random(seed)
    for i in range(0,n,4):
        # In each second block rotate the assigned periods by one family.
        # The schedule alternates spin sign, and rotating paths also change.
        start=i%len(MIXED_PERIODS)
        if i//len(MIXED_PERIODS)%2==0:
            order=rng.sample(MIXED_PERIODS[start:start+4],4)
        else:
            prev=i-len(MIXED_PERIODS)
            order=[tasks[4*(prev+(k+1)%4)]['spin'][0] for k in range(4)]
        for j,p in enumerate(order):
            for task in tasks[4*(i+j):4*(i+j+1)]:
                task.update(split='mixed',spin=[p,p,2.5],
                            group='fast' if p<2 else 'slow' if p>10 else 'control')
    return {'mixed':tasks}


def long_panel(seed,n):
    if n%len(LONG_PERIODS):
        raise ValueError('Use complete blocks of eight periods')
    from .live import LIMIT
    from .policy import DT
    tasks=schedule(seed,n)['confirm'][4*n:]
    periods=list(LONG_PERIODS)
    rng=random.Random(seed)
    common=LIMIT+round(2*max(periods)/DT)
    for i in range(n):
        if i%len(periods)==0:
            rng.shuffle(periods)
        period=periods[i%len(periods)]
        for t in tasks[4*i:4*i+4]:
            t.update(split='endurance',band=0,spin=[period,period,2.5],limit_ticks=common)
    return dict(endurance=tasks)


def schedule(seed,n=8,local=ROOT/'Local',slow=False):
    if n<1:
        raise ValueError('Positive number of families required')
    rng=random.Random(seed)
    blocked={family(k) for k in exclusions(local,set())}
    panels={}
    for panel,bands in (SLOW_BANDS if slow else BANDS).items():
        tasks=[]
        for band,(lo,hi) in enumerate(bands):
            order=list(range(lo,hi+1))
            rng.shuffle(order)
            start=rng.randrange(32)
            for i in range(n):
                period=order[i%len(order)]/10
                # The same seed starts all axes with zero translation.
                for _ in range(100000):
                    k=rng.randrange(100000,2000000000)
                    k &= ~((31<<16)|(15<<10)|(3<<8)|(3<<14)|2)
                    k |= ((start+4*i+i//8)%32)<<16 | ((i+start)%2)<<1 | ((i//2+start)%2)<<13
                    k |= ((i+start)%4)<<8 | ((i//2+start+i%2)%4)<<14
                    if panel=='early':
                        phase=((1 if k&2 else -1)*(1+i%2))%32
                        k=(k & ~(31<<16)) | phase<<16
                    if family(k) in blocked or family(k)%3!=(1 if panel=='dev' else 2):
                        continue
                    if ((k>>6)%61)*8//61==(i*3+start)%8:
                        break
                else:
                    raise ValueError('No unused family available')
                blocked.add(family(k))
                for mode in (AXES if i%2==0 else AXES[::-1]):
                    tasks.append(dict(seed=k,mode=mode,split=panel,band=band,group='control' if panel in ('regression','boundary') else ('fast' if band==0 and panel!='early' else 'slow'),shape=0,blackout=[0,0],
                                      painted=True,lesson='fixed' if mode==AXES[0] else 'moving',
                                      spin=[period,period,2.5],water=WATERS[(i+i//4+band)%4]))
        panels[panel]=tasks
    return panels


def validate(panels,n):
    used=set()
    bands_by_panel=LONG_BANDS if 'endurance' in panels else SLOW_BANDS if 'early' in panels else BANDS
    if 'mixed' in panels:
        bands_by_panel=MIXED_BANDS
    for panel,bands in bands_by_panel.items():
        tasks=panels[panel]
        if panel in ('endurance','mixed'):
            from .live import LIMIT
            from .policy import DT
            expected=LIMIT+round(2*max(LONG_PERIODS)/DT)
            periods=MIXED_PERIODS*(n//len(MIXED_PERIODS)) if panel=='mixed' else LONG_PERIODS*(n//8)
            if (any(t.get('limit_ticks')!=expected for t in tasks) or
                    sorted(t['spin'][0] for t in tasks[::4])!=sorted(periods)):
                raise ValueError('Incomplete long-period coverage or unequal deadlines')
        if len(tasks)!=4*n*len(bands):
            raise ValueError('Incomplete panel')
        for i in range(0,len(tasks),4):
            block=tasks[i:i+4]
            first=block[0]
            f=family(first['seed'])
            band=i//(4*n)
            lo,hi=bands[band]
            a,b,_=first['spin']
            if (f in used or first['split']!=panel or first['band']!=band or a!=b
                    or not lo<=10*a<=hi or round(10*a)!=10*a or
                    {r['mode'] for r in block}!=set(AXES) or
                    any(any(r[k]!=first[k] for k in ('seed','spin','water','band','split')) for r in block)):
                raise ValueError('Leaking family, period or unmatched path')
            used.add(f)


def lock(path,seed,n,slow=False,endurance=False,mixed=False):
    panels=mixed_panel(seed,n) if mixed else long_panel(seed,n) if endurance else schedule(seed,n,slow=slow)
    validate(panels,n)
    spec=dict(schema=3 if endurance else 2 if slow else 1,seed=seed,n=n,panels=panels,
              bands=LONG_BANDS if endurance else SLOW_BANDS if slow else BANDS,mask_seconds=MASKS,
              primary_exclusions=sorted(excluded()),weights={k:fingerprint(v) for k,v in WEIGHTS.items()})
    if mixed:
        spec.update(schema=4,bands=MIXED_BANDS)
    with path.open('x') as f:
        json.dump(spec,f,indent=2)
    print(fingerprint(path))


def load(path,digest):
    if fingerprint(path)!=digest:
        raise ValueError('Changed manifest')
    spec=json.loads(path.read_text())
    expected={1:BANDS,2:SLOW_BANDS,3:LONG_BANDS,4:MIXED_BANDS}[spec['schema']]
    if spec['weights']!={k:fingerprint(v) for k,v in WEIGHTS.items()} or spec['bands']!=expected or set(spec['panels'])!=set(expected):
        raise ValueError('Changed model or split')
    validate(spec['panels'],spec['n'])
    return spec


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('path',type=Path)
    p.add_argument('--seed',type=int,default=617182)
    p.add_argument('--n',type=int,default=8)
    group=p.add_mutually_exclusive_group()
    group.add_argument('--slow',action='store_true')
    group.add_argument('--endurance',action='store_true')
    group.add_argument('--mixed',action='store_true')
    lock(**vars(p.parse_args()))
