"""Compare the predicted patch and nose contact with the actual first touch."""
import argparse
import ast
from collections import Counter, defaultdict
import csv
import math
from pathlib import Path
import numpy as np
from .outer_audit import angle,write


def analyze(root,arm='windows'):
    with (root/'swims.csv').open() as f:
        scores=[r for r in csv.DictReader(f) if r['arm']==arm and r['lesson']=='moving']
    def key(r):
        return r['seed'],r['mode'],r.get('mask',r.get('mask_s'))
    keys={key(r) for r in scores}
    if not scores or len(keys)!=len(scores):
        raise ValueError('Expected unique paired conditions')
    history=defaultdict(list)
    with (root/'audit/timeline.csv').open() as f:
        for r in csv.DictReader(f):
            if r['arm']==arm and key(r) in keys:
                history[key(r)].append(r)
    cap=180/7
    rows=[]
    for s in scores:
        ticks=history[key(s)]
        if not ticks:
            raise ValueError('Missing diagnostic trace')
        polar=[r for r in ticks if r['actual_remaining_s']]
        terminal='hit' if int(s['hit']) else 'timeout' if int(s['timeout']) else 'off-mark'
        age=float(s['age_s']) if s['age_s'] else None
        if terminal=='hit':
            case='hit'
        elif terminal=='timeout':
            case='receding' if int(s['receding']) else 'deadline'
        elif age is None:
            case='never seen'
        elif age>=8:
            case='stale paint'
        elif float(s['contact_deg'])-cap<5:
            case='edge'
        else:
            case='other'
        entry=dict(seed=s['seed'],mode=s['mode'],mask_s=s['mask'],arm=arm,
                   terminal=terminal,case=case,age_s=age,outline_gap_s=s['outline_gap_s'],
                   receding=s['receding'],switches=s['switches'],closest_cm=s['closest_cm'],
                   unreachable=s['unreachable'],margin_deg=cap-float(s['contact_deg']) if s['contact_deg'] else None)
        for r in polar:
            lag=len(ticks)-1-int(r['tick'])
            prefix=f't{lag}_'
            for field in ('actual_remaining_s','arrival_bias_ms','mark_deg','normal_deg','confidence','sigma'):
                entry[prefix+field]=r[field]
            if r['mark'] and r['normal']:
                a,b=(np.array(ast.literal_eval(r[k])) for k in ('mark','normal'))
                margin=cap-angle(a,b)
                entry[prefix+'forecast_margin_deg']=margin
                if r['sigma']:
                    entry[prefix+'margin_minus_2sigma_deg']=margin-2*math.degrees(float(r['sigma']))
        rows.append(entry)
    write(root/(arm+'_forensics.csv'),rows)
    print(arm,Counter(r['case'] for r in rows))
    for r in rows:
        if r['terminal']=='off-mark':
            print(r['seed'],r['mode'],r['case'],*[round(float(r[k]),1) if r.get(k) else None for k in
                  ('margin_deg','t3_forecast_margin_deg','t3_margin_minus_2sigma_deg','t3_mark_deg','t3_normal_deg')])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--arm',default='windows')
    analyze(**vars(p.parse_args()))
