"""Summarize paired timing experiments, retaining failures in the denominators."""
from control_budget import control_timing
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
from report_factorial import collect

ARMS = ('shape','stereo','learned')


def key(r):
    return r['seed'],r['path'],r['shape']


def summarize(rows):
    shared = set.intersection(*({key(r) for r in rows if r['arm']==a and r['touch']} for a in ARMS))
    result = {}
    for arm in ARMS:
        chosen = [r for r in rows if r['arm']==arm]
        errors = [abs(r['error_ms']) for r in chosen if key(r) in shared]
        totals = {k:sum(r[k] for r in chosen) for k in
                  ('success','clean','collision','impacts','touch','clean_touch','near100','near250',
                   'passed','eta_ticks','adjusted_ticks','attention','rim')}
        result[arm] = dict(n=len(chosen),**totals,shared=len(shared),
                           shared_mae_ms=round(float(np.mean(errors)),1) if errors else None,
                           mean_closest_m=round(float(np.mean([r['closest_m'] for r in chosen])),3))
    return result


def report(root,partial=False):
    rows,times,config = collect(root,ARMS)
    cases = Counter((key(r),r['arm']) for r in rows)
    if not rows or any(cases[key(r),a]!=1 for r in rows for a in ARMS):
        raise ValueError('Missing or duplicated paired swims')
    if not partial:
        for a in ARMS:
            arm = [r for r in rows if r['arm']==a]
            if Counter(r['order'] for r in arm)!=Counter({1:8,2:8,3:8}):
                raise ValueError('Incomplete or unbalanced trial')
            for task in ('moving','timed'):
                subset = [r for r in arm if r['task']==task]
                if len({(r['seed'],r['shape']) for r in subset})!=12:
                    raise ValueError('Missing reef or shape')
                if a=='learned' and not any(r['adjusted_ticks'] for r in subset):
                    raise ValueError('Timing intervention inactive')
    groups = dict(all=rows)
    for field in ('task','path'):
        for v in sorted({r[field] for r in rows}):
            group = groups[v] = [r for r in rows if r[field]==v]
            for shape in ('sphere','torus'):
                groups[v+'_'+shape] = [r for r in group if r['shape']==shape]
    data = {k:summarize(group) for k,group in groups.items() if group}
    pairs = {}
    for name in ('moving','timed','loop','decelerate'):
        if name not in groups:
            continue
        for control in ('shape','stereo'):
            arms = {a:{key(r):r for r in groups[name] if r['arm']==a} for a in (control,'learned')}
            pair = [(r,arms['learned'][k]) for k,r in arms[control].items()]
            pairs[name+'_'+control] = {metric:dict(
                gained=sum(b[metric]>a[metric] for a,b in pair),
                lost=sum(b[metric]<a[metric] for a,b in pair))
                for metric in ('success','clean','collision','touch','near100','near250')}
    latency = {a:dict(ticks=len(t),**control_timing(t),
                      over80=sum(x>80 for x in t)) for a,t in times.items()}
    print('arm order',ARMS,'| wins / touches / collisions / n')
    for k,v in data.items():
        if '_' not in k:
            print(k,[(r['success'],r['touch'],r['collision'],r['n']) for r in v.values()])
    print(latency)
    if not partial:
        with (root/'swims.csv').open('w',newline='') as f:
            w = csv.DictWriter(f,fieldnames=rows[0])
            w.writeheader()
            w.writerows(rows)
        (root/'analysis.json').write_text(json.dumps(dict(groups=data,paired=pairs,latency=latency,config=config),indent=2))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('--partial',action='store_true')
    report(**vars(p.parse_args()))
