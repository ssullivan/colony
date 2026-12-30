"""Compare controllers on the same recorded starts, keeping timeouts visible."""
import argparse
import json
from pathlib import Path

import numpy as np

from propulsion_report import events
from .outer_audit import clocks, worker_log, write
from .replay import recordings


def summarize(out,reference,panels):
    if out.exists():
        raise FileExistsError(out)
    runs = {panel:recordings(panel) for panel in panels}
    if not runs or not all(runs.values()):
        raise ValueError('Expected full controller trials')
    trials = {e['seed']:e['task'] for block in runs.values() for e in block}
    runs[reference] = [e for e in recordings(reference) if e['seed'] in trials]
    rows = []
    seen = {}
    for panel,episodes in runs.items():
        text = worker_log(panel)
        labels = events(text)[2]
        frames,contacts = clocks(text)
        for e in episodes:
            arm,seed,task = e['arm'],e['seed'],e['task']
            if trials[seed]!=task or seed in seen.setdefault(arm,set()):
                raise ValueError('Different task or duplicate arm and seed')
            seen[arm].add(seed)
            keys = e['ack'].tolist()
            positions = np.stack([labels[k] for k in keys])
            distance = np.linalg.norm(positions[:,3:]-positions[:,:3],axis=1)/100
            elapsed = contacts[keys[-1]]-frames[keys[0]][0] if keys[-1] in contacts else None
            if (elapsed is None)!=(e['terminal']=='timeout'):
                raise ValueError('Missing or unexpected contact time')
            rows.append(dict(arm=arm,shape=task['lesson'],period=task['spin'][0],seed=seed,
                             terminal=e['terminal'],angle_deg=e.get('error_deg'),seconds=elapsed,
                             closest_m=round(float(distance.min()),4),last_m=round(float(distance[-1]),4),
                             ticks=len(e['x']),overrides=int(e['forced'].sum())))
    if len(seen)<2 or not runs[reference] or any(seeds!=set(trials) for seeds in seen.values()):
        raise ValueError('Every model requires the complete reference set')
    write(out,rows)


def errors(path,world,pixel,extended=None,recovery=None):
    if path.exists():
        raise FileExistsError(path)
    a,b = (json.loads((folder/'report.json').read_text()) for folder in (world,pixel))
    if a['dataset_sha256']!=b['dataset_sha256']:
        raise ValueError('Different held-out tasks')
    models = {name:v['test'] for name,v in a['models'].items()}
    models.update(stereo=b['test'],repeat=a['repeat'])
    for name,folder in (('stereo_extended',extended),('stereo_recovery',recovery)):
        if not folder:
            continue
        report = json.loads((folder/'report.json').read_text())
        if report['dataset_sha256']!=a['dataset_sha256']:
            raise ValueError('Incompatible extended training data')
        models[name] = report['test']
    write(path,[dict(model=k,subset=part,**r[part]) for k,r in models.items()
                for part in ('all','changes')])


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('reference',type=Path)
    p.add_argument('panels',type=Path,nargs='+')
    p.add_argument('--errors',type=Path,nargs=3,metavar=('CSV','WORLD','STEREO'))
    p.add_argument('--extended',type=Path)
    p.add_argument('--recovery',type=Path)
    args = p.parse_args()
    summarize(args.out,args.reference,args.panels)
    if args.errors:
        errors(*args.errors,extended=args.extended,recovery=args.recovery)
