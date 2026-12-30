"""Locked scenario families and rotation bands. Times are integer tenths here."""
import argparse
import json
import random
from pathlib import Path

import torch
from rotation_panel import OBLIQUE, WATERS
from .benchmark import ROOT, fingerprint
from .sequences import exclusions, family
from .spin_trial import CLOCK, WORLD, STUDENT, LEAD, TURN

BASE = ROOT/'Local/spin-drive-01.json'
PARENTS = dict(clock=CLOCK, world=WORLD, student=STUDENT, lead=LEAD, turn=TURN, adapter=BASE)
BANDS = {'dev': {'interpolation': [[42,44],[88,90]], 'extrapolation': [[15,16],[122,125]]},
         'final': {'interpolation': [[34,38],[77,81]], 'extrapolation': [[17,19],[105,120]]}}
REGRESSION = [20,30,40,60,100]
HISTORY = [25,85]
AXES = [OBLIQUE, 'varSpinH', 'varSpinV', 'varSpinD']


def excluded():
    return set(HISTORY).union(*(range(lo,hi+1) for groups in BANDS.values()
                                for bands in groups.values() for lo,hi in bands))


def sample_periods(n):
    # Sample a mixture uniform in period and in frequency. Reject complete
    # worker bins, including the edges of a held-out band after rounding.
    u = torch.rand(n, 1)
    periods = torch.where(torch.rand_like(u)<.5, 2+8*u, 1/(.1+.4*u))
    reserve = torch.tensor(sorted(excluded()))
    bad = torch.isin((10*periods).round().long(), reserve)
    while bad.any():
        periods[bad] = 2+8*torch.rand(int(bad.sum()))
        bad = torch.isin((10*periods).round().long(), reserve)
    anchors = torch.tensor(REGRESSION)[torch.randint(len(REGRESSION),(n,1))]/10
    return torch.where(torch.rand_like(periods)<.2, anchors, periods)


def build(first, split, repeats, groups, axes, local=ROOT/'Local'):
    if repeats < 1 or len(set(axes)) != len(axes) or len(set(groups)) != len(groups):
        raise ValueError('Choose unique groups and paths and positive repeats')
    blocked = {family(k) for k in exclusions(local,set())}
    rng = random.Random(first)
    tasks = []
    for group in groups:
        bands = BANDS[split].get(group)
        if group == 'regression':
            bands = [(p,p) for p in REGRESSION]
        elif group == 'change':
            bands = [(60,60),(40,40)]
        elif group == 'history':
            bands = [(p,p) for p in HISTORY]
        for band,(lo,hi) in enumerate(bands):
            offset = rng.randrange(32)
            for i in range(repeats):
                a = rng.randint(lo,hi)
                b = 100-a if group=='change' else a
                switch = rng.randint(18,54) if a!=b else 25
                # Phase 0 or pi for translation gives the same initial center
                # on all paths. The sign changes the initial direction.
                for _ in range(50000):
                    seed = rng.randrange(100000,2000000000)
                    seed &= ~((31<<16)|(15<<10)|2)
                    seed |= ((offset+4*i+i//8)%32)<<16 | ((i+offset)%2)<<1 | ((i//2+offset)%2)<<13
                    if family(seed)%3 != (1 if split=='dev' else 2) or family(seed) in blocked:
                        continue
                    if ((seed>>6)%61)*8//61 != (i*3+offset)%8:
                        continue
                    # Hold the largest excursion at the shortest cycle for final.
                    hard = (seed>>8)&3 == 3 and (seed>>14)&3 == 0
                    if hard != (split=='final' and i%4==0):
                        continue
                    break
                else:
                    raise ValueError('Exhausted independent families')
                blocked.add(family(seed))
                for mode in axes:
                    tasks.append(dict(seed=seed, mode=mode, group=group, band=band, split=split,
                                      lesson='fixed' if mode==OBLIQUE else 'moving', painted=True,
                                      blackout=[0,0], shape=0, spin=[a/10,b/10,switch/10],
                                      water=WATERS[(offset+i+i//4)%4],
                                      translation=[45+10*((seed>>8)&3),5.2+.8*((seed>>14)&3)] if mode!=OBLIQUE else [0,0]))
    return tasks


def lock(out, first, split, repeats, groups, axes):
    spec = dict(schema=1, first=first, split=split, repeats=repeats, groups=groups, axes=axes,
                bands=BANDS, excluded=sorted(excluded()), parents={k:fingerprint(v) for k,v in PARENTS.items()},
                tasks=build(first,split,repeats,groups,axes))
    with out.open('x') as f:
        json.dump(spec,f,indent=2)
    print(len(spec['tasks']), 'tasks', fingerprint(out))


def verify(path, digest):
    if fingerprint(path)!=digest:
        raise ValueError('Manifest changed')
    spec = json.loads(path.read_text())
    if (spec['schema']!=1 or spec['bands']!=BANDS or spec['excluded']!=sorted(excluded())
            or spec['parents']!={k:fingerprint(v) for k,v in PARENTS.items()}):
        raise ValueError('Changed split or parent weights')
    return spec


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('--first',type=int,required=True)
    p.add_argument('--split',choices=list(BANDS),required=True)
    p.add_argument('--repeats',type=int,default=8)
    p.add_argument('--groups',nargs='+',choices=['interpolation','extrapolation','change','regression','history'],
                   default=['interpolation','extrapolation','change','regression'])
    p.add_argument('--axes',nargs='+',choices=AXES,default=AXES)
    lock(**vars(p.parse_args()))
