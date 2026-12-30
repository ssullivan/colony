"""Offline, matched first physical touch evaluation. No range threshold earns a hit."""
from control_budget import control_timing
import argparse
import csv
import json
from pathlib import Path
import numpy as np

from train_physical_intercept import read_trial,episode

ARMS = ('current','joint','contact')


def summarize(group):
    result = {}
    for a in ARMS:
        rows = [r for r in group if r['arm']==a]
        times = [r['tick']*.05 for r in rows if r['touch']]
        control = [v for r in rows for v in r['control']]
        result[a] = dict(n=len(rows),touch=len(times),
                         median_s=round(float(np.median(times)),3) if times else None,
                         **control_timing(control),
                         ticks=len(control),over80=sum(t>80 for t in control),
                         **{k:sum(r[k] for r in rows) for k in
                         ('obstacles','glide','active','close_miss')})
    for a in ARMS[:-1]:
        d = {r['seed']:r for r in group if r['arm']==a}
        paired = [(d[r['seed']],r) for r in group if r['arm']=='contact']
        shared = [(c['tick']-b['tick'])*50 for b,c in paired if b['touch'] and c['touch']]
        result[a]['versus_contact'] = dict(gained=sum(c['touch']>b['touch'] for b,c in paired),
             lost=sum(c['touch']<b['touch'] for b,c in paired),shared=len(shared),
             median_delta_ms=float(np.median(shared)) if shared else None)
    return result


def report(root):
    spec,table,events,log = read_trial(root)
    if not spec['contact'] or spec['solo']:
        raise ValueError('Expected three-arm comparison')
    records = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    tasks = spec['tasks']
    if len(records)!=3*len(tasks):
        raise ValueError('Incomplete evaluation')
    rows = []
    for i,(seed,path,shape) in enumerate(tasks):
        triplet = records[3*i:3*i+3]
        if {r['arm'] for r in triplet}!=set(ARMS):
            raise ValueError('Incomplete comparison')
        reference = None
        for order,r in enumerate(triplet):
            a = r['arm']
            if (r['seed'],r['path'],r['shape'])!=(seed,path,shape):
                raise ValueError('Mismatched target')
            diag,truth,tick,obstacles = episode(root,seed,shape,a,table,events,log)
            if reference is None:
                reference = truth[:,1]
            if not np.allclose(reference,truth[:,1],atol=.001,rtol=0):
                raise ValueError(f'Changed trajectory for {seed}')
            if np.ptp(reference,axis=0).max()<.1:
                raise ValueError('Stationary target')
            if any(d['glide'] and abs(d['action'][0])>1e-6 for d in diag):
                raise ValueError('Powered glide')
            prefix = diag[:tick]
            active = sum('contact_tick' in d['prediction'] for d in prefix)
            if active and a!='contact':
                raise ValueError('Contact head leaked into baseline')
            rows.append(dict(seed=seed,arm=a,order=order+1,path=path,
                             shape='torus' if shape else 'sphere',extra=int(i>=len(tasks)-spec['extra_loops']),
                             tick=tick,touch=int(tick is not None),obstacles=obstacles,
                             closest=r['closest'],close_miss=int(tick is None and r['closest']<=.6),
                             glide=sum(d['glide'] for d in prefix),active=active,
                             control=[d['control_ms'] for d in prefix]))
    if not any(r['active'] for r in rows):
        raise ValueError('No physical planner activity')
    groups = dict(all=rows,balanced=[r for r in rows if not r['extra']],
                  loop_sphere=[r for r in rows if r['path']=='loop' and r['shape']=='sphere'])
    for field in ('shape','path'):
        for key in sorted({r[field] for r in rows}):
            groups[key]=[r for r in rows if r[field]==key]
    results = {k:summarize(v) for k,v in groups.items()}
    for k,v in results.items():
        print(k,[v[a]['touch'] for a in ARMS],'of',v['current']['n'])
    print(results['all'])
    (root/'results.json').write_text(json.dumps(results,indent=2,allow_nan=False))
    with (root/'pairs.csv').open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=[k for k in rows[0] if k!='control'],extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    report(**vars(p.parse_args()))
