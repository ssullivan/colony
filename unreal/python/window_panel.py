"""Immutable train and test blocks for prospective first-contact selection."""
import argparse
import json
from pathlib import Path

from decision_panel import make_manifest,previous,digest,validate_manifest
from rotation_panel import BLOCK_MASK

PARTS = ('shadow','pilot-a','pilot-b','extra-a','extra-b','test','final')
TRAIN = ('pilot-a','pilot-b','extra-a','extra-b')
ARMS = 'CKEUX'


def create(local,prior,seed):
    earlier = json.loads(prior.read_text())
    validate_manifest(earlier)
    used = previous(local)
    used.update(t[0]&BLOCK_MASK for rows in earlier['parts'].values() for t in rows)
    data = make_manifest(used,seed)
    p = data['parts']
    parts = dict(shadow=earlier['parts']['compare'],test=p['compare'],final=earlier['parts']['validate'])
    for i in 'ab':
        parts['pilot-'+i] = p['collect-'+i][:8]
        parts['extra-'+i] = p['collect-'+i][8:]
    return dict(version=1,seed=seed,prior=digest(prior),excluded=sorted(used),parts=parts)


def check(data):
    groups = set()
    if set(data['parts'])!=set(PARTS) or data['version']!=1:
        raise ValueError('Invalid launch study')
    for k,v in data['parts'].items():
        if len(v)!=(48 if k=='final' else 24 if k.startswith('extra') else 8 if k.startswith('pilot') else 16):
            raise ValueError('Incomplete launch study')
        ids = {x[0]&BLOCK_MASK for x in v}
        if len(ids)*4!=len(v) or groups&ids or (k not in ('shadow','final') and ids.intersection(data['excluded'])):
            raise ValueError('Overlapping window blocks')
        groups.update(ids)


def configure(spec,path,part,weights):
    data = json.loads(path.read_text())
    check(data)
    tasks = data['parts'][part]
    if len(tasks)!=4*spec['rotation_repeats'] or spec['rotation_ticks']!=335:
        raise ValueError('Use the specified repeats and 16.75 s trial limit')
    if (part in ('test','final'))!=(weights is not None):
        raise ValueError('Window weights are only for the locked comparisons')
    spec.update(window_part=part,decision_part='window-'+part,decision_manifest=digest(path),tasks=tasks)
    if weights:
        m = json.loads(weights.read_text())
        if m['parent']!=spec['steering_hash'] or m['manifest']!=spec['decision_manifest']:
            raise ValueError('Mismatched steering weights or panel')
        if (part=='final')!=('candidate' in m) or any((t[0]&BLOCK_MASK) in m['blocks'] for t in tasks):
            raise ValueError('Invalid candidate or training overlap')
        spec.update(window_model=m,window_hash=digest(weights))


def design(spec):
    part = spec['window_part']
    if part=='adv-fast':
        names = 'KY'
    elif part=='adv-sweep':
        names = 'KZY'
    elif part=='adv-motor':
        names = 'KQZ'
    elif part=='adv-test':
        names = 'KQ'
    elif part in ('adv-a','adv-b'):
        names = 'AWF'
    elif part=='shadow':
        names = 'A'
    elif part in TRAIN:
        names = 'AWF'
    elif part=='test':
        names = ARMS
    else:
        names = 'L'+spec['window_model']['candidate']
    order = []
    for i in range(len(names)):
        s = names[i:]+names[:i]
        order.extend([s,s[::-1]])
    if part in ('adv-test','adv-fast'):
        # Reverse the starting controller between complete blocks and in
        # the additional vertical-only subset, balanced within each regime.
        order = [s.replace('Q',names[1]) for s in ('KQ','QK','QK','KQ','QK','KQ','KQ','QK')]
    arms = {a:dict(memory=True,planner=True,swept=a!='L',steer=a!='L',feedback=a not in 'CL',
                   sector=a not in 'CL',decision=False) for a in names}
    return order,arms


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('prior',type=Path)
    cli.add_argument('dest',type=Path)
    cli.add_argument('--seed',type=int,default=222036)
    cfg = cli.parse_args()
    panel = create(cfg.dest.parent,cfg.prior,cfg.seed)
    check(panel)
    with cfg.dest.open('x') as f:
        json.dump(panel,f,indent=2)
    print('Excluded',len(panel['excluded']),'blocks',digest(cfg.dest))
