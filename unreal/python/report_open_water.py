"""Audit paired open-water tests. Unreal state is used only after collection."""
from control_budget import control_timing
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from train_joint_intercept import labels
from joint_intercept import KNOTS

ARMS = ('current','joint')


def aggregate(rows):
    ticks = [t for r in rows for t in r['ms']]
    return dict(cases=len(rows),caught=sum(r['arrival'] for r in rows),
                mean_closest_m=round(float(np.mean([r['closest'] for r in rows])),4),
                **control_timing(ticks),ticks=len(ticks),
                over80=sum(t>80 for t in ticks),glide=sum(r['glide'] for r in rows),
                active=sum(r['active'] for r in rows),contacts=sum(r['hits'] for r in rows))


def report(root):
    spec = json.loads((root/'experiment.json').read_text())
    if not spec['glide'] or not spec['network']:
        raise ValueError('Expected paired gliding experiment')
    table = labels(root,spec)
    records = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    if len(records)!=2*len(spec['tasks']):
        raise ValueError('Incomplete evaluation')
    rows,errors,linear,deviation = [],[],[],[]
    for i,(seed,path,shape) in enumerate(spec['tasks']):
        pair = records[2*i:2*i+2]
        if {r['arm'] for r in pair}!=set(ARMS):
            raise ValueError('Missing paired arm')
        positions = []
        for rec in pair:
            arm = rec['arm']
            trace = json.loads((root/f'{seed}-{arm}.json').read_text())
            if ((rec['seed'],rec['path'],rec['shape'])!=(seed,path,shape)
                    or trace['seed']!=seed or trace['beacon']!=shape):
                raise ValueError('Mismatched case')
            diag = trace['diagnostic']
            if len(diag)!=rec['ticks'] or 'glide' not in rec['drive']:
                raise ValueError('Unexpected control settings')
            ack = [r['ack'] for r in diag]
            if not np.all(np.diff(ack)==2):
                raise ValueError('Nonconsecutive frame')
            truth = np.stack([table[k] for k in ack+[ack[-1]+2]])
            positions.append(truth[:,1])
            closest = float(np.linalg.norm(truth[:,1]-truth[:,0],axis=1).min())
            if abs(closest-rec['closest'])>.001 or rec['arrival']!=(rec['closest']<=.6):
                raise ValueError('Arrival disagrees with Unreal log')
            active = 0
            for j,row in enumerate(diag):
                if row['glide'] and abs(row['action'][0])>1e-6:
                    raise ValueError('Powered glide')
                p = row['prediction']
                if 'joint_tick' not in p:
                    continue
                active += 1
                future = j+KNOTS
                target = truth[future.clip(max=len(diag)),1]-truth[j,0]+row['viewpoint']['body']
                target[future>len(diag)] = np.nan
                simple = np.array(p['position'])+(KNOTS[:,None]*.05+p['age'])*p['velocity']
                body = truth[future.clip(max=len(diag)),0]-truth[j,0]+row['viewpoint']['body']
                body[future>len(diag)] = np.nan
                deviation.append(np.linalg.norm(p['fish_knots']-body,axis=1))
                errors.append(np.linalg.norm(p['target_knots']-target,axis=1))
                linear.append(np.linalg.norm(simple-target,axis=1))
            if arm=='current' and active:
                raise ValueError('Contaminated baseline')
            rows.append(dict(seed=seed,path=path,shape='torus' if shape else 'sphere',arm=arm,
                             arrival=int(rec['arrival']),closest=rec['closest'],ticks=len(diag),
                             hits=rec['hits'],glide=rec['drive']['glide'],active=active,
                             ms=[r['control_ms'] for r in diag]))
        n = min(map(len,positions))
        if not np.allclose(positions[0][:n],positions[1][:n],atol=.001,rtol=0):
            raise ValueError(f'Target trajectory changed for seed {seed}')
    if not errors:
        raise ValueError('No network interventions')
    groups = {'all':rows}
    for key in ('path','shape'):
        for name in sorted({r[key] for r in rows}):
            groups[name] = [r for r in rows if r[key]==name]
    result = {k:{a:aggregate([r for r in group if r['arm']==a]) for a in ARMS}
              for k,group in groups.items()}
    delta = [next(r['arrival'] for r in rows if r['seed']==seed and r['arm']=='joint')-
             next(r['arrival'] for r in rows if r['seed']==seed and r['arm']=='current')
             for seed,_,_ in spec['tasks']]
    data = dict(groups=result,gained=delta.count(1),lost=delta.count(-1),
                forecast_m=np.nanmean(errors,axis=0).tolist(),linear_m=np.nanmean(linear,axis=0).tolist(),
                path_deviation_m=np.nanmean(deviation,axis=0).tolist(),
                count=np.isfinite(errors).sum(0).tolist())
    with (root/'paired.csv').open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=[k for k in rows[0] if k!='ms'],extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)
    (root/'results.json').write_text(json.dumps(data,indent=2,allow_nan=False))
    print(result['all'])
    for k,v in result.items():
        print(k,[(a,v[a]['caught'],v[a]['mean_closest_m']) for a in ARMS])
    print('Gained',data['gained'],'lost',data['lost'],'2.5s error',data['forecast_m'][-1])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    report(**vars(parser.parse_args()))
