"""Paired first-contact audit for a frozen baseline and a learned aim."""
import argparse
from pathlib import Path
import json

import numpy as np
import torch

from .cube_approach import audit
from .landing import examples,load
from .outer_audit import write
from .replay import recordings


def compare(a,b):
    if (a['arm']!='rim_entry' or b['arm']!='landing' or a['task']!=b['task']):
        raise ValueError('Expected matched clearance and learned swims')
    triggers = [(i,t) for i,t in enumerate(b['outer']) if 'landing_m' in t]
    if len(triggers)>1:
        raise ValueError('Expected at most one adjustment')
    i,t = triggers[0] if triggers else (None,None)
    moved = t is not None and any(t['landing_shift'])
    end = i+1 if moved else None
    for key in ('sent','applied'):
        torch.testing.assert_close(a[key][:end],b[key][:end],rtol=0,atol=0)
    if not moved and a['terminal']!=b['terminal']:
        raise ValueError('Changed result with no adjustment')
    return i,t


def paired(pairs,checkpoint):
    model = load(checkpoint)
    training = set(torch.load(checkpoint,map_location='cpu',weights_only=True)['families'])
    seen = set()
    for base,panel in pairs:
        if len({json.loads((p/'experiment.json').read_text())['worker'] for p in (base,panel)})!=1:
            raise ValueError('Worker changed between arms')
        scores = {(r['arm'],r['seed']):r for r in audit([base,panel],hull=True)}
        samples = {seed:(x,y) for _,seed,x,y in examples([base])}
        for a,b in zip(recordings(base),recordings(panel),strict=True):
            i,t = compare(a,b)
            if b['landing_sha256']!=model.sha256:
                raise ValueError('Different landing checkpoint')
            seed = a['seed']
            family = seed%(61<<22)
            if family in training or family in seen:
                raise ValueError('Repeated or training family')
            seen.add(family)
            r = scores[a['arm'],seed]
            row = dict(base=r['terminal'],base_angle=r['angle_deg'],base_s=r['seconds'],
                       **scores[b['arm'],seed],triggered=int(t is not None))
            if t is not None:
                x,y = samples[seed]
                torch.testing.assert_close(x,torch.tensor(t['landing_inputs']),rtol=0,atol=1e-6)
                if not np.isclose(float(model(x)[0]),t['landing_m'],rtol=0,atol=1e-6):
                    raise ValueError('Observation replay disagrees with live forecast')
                row.update(tick=i,aim_cm=100*float(x[0,5]),predicted_cm=100*t['landing_m'],
                           baseline_contact_cm=100*float(y[0]),
                           adjustment_cm=100*float(np.linalg.norm(t['landing_shift'])))
            yield row


def summary(rows):
    # Each seed is a separate family. Draw whole paired starts within
    # each period so differences in difficulty retain their design weights.
    rng = np.random.default_rng(28873)
    diff = np.array([int(r['terminal']=='paint')-int(r['base']=='paint') for r in rows])
    periods = np.array([r['period'] for r in rows])
    draws = np.zeros(10000)
    for p in np.unique(periods):
        block = diff[periods==p]
        draws += rng.choice(block,(len(draws),len(block))).sum(1)
    times = [r['seconds']-r['base_s'] for r in rows if r['terminal']==r['base']=='paint']
    return dict(n=len(rows),won=int(sum(diff>0)),lost=int(sum(diff<0)),shared=len(times),
                mean_shared_s=float(np.mean(times)) if times else None,
                paired_interval=np.percentile(draws/len(rows),[2.5,97.5]).tolist())


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkpoint',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pair',type=Path,nargs=2,action='append',required=True)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    torch.set_num_threads(1)
    rows = list(paired(args.pair,args.checkpoint))
    print(summary(rows))
    write(args.out,rows)
