"""Matched live results for prospective launch selection. Offline only."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np
from window_audit import observe,prefix
from window_panel import check,digest


def percentile(values,p=95):
    return float(np.percentile(values,p)) if values else None


def summarize(rows):
    scored = [r for r in rows if r['visible']]
    measured = [r for r in scored if 'point_cm' in r]
    def median(field):
        return percentile([abs(x[field]) for x in measured],50)
    def mean(values):
        return float(np.mean(values)) if values else None
    def times(field):
        return [t for r in rows for t in r[field]]
    return dict(attempts=len(rows),marks=sum(x['hit'] for x in rows),touches=sum(x['touched'] for x in rows),
        choices=Counter({label:sum(x['drive']==mode for x in scored)
                         for mode,label in [(0,'launch'),(2,'wait'),(4,'glide')]}),
        reasons=Counter(x.get('reason','no check') for x in rows),
        valid_points=len(measured),invalid_preview=sum(x.get('invalid',False) for x in rows),
        point_cm=median('point_cm'),time_s=median('eta_error'),paint_deg=median('paint_deg'),
        time_mae_s=mean([abs(x['eta_error']) for x in measured]),
        learned_time_mae_s=mean([abs(x['option']['expected_time']-x['actual_eta'])
                                 for x in measured if x['option'].get('expected_time') is not None]),
        brier={k:mean([(x['option']['resweep']['raw']-x['hit'])**2 if 'resweep' in x['option']
                       else (x['option'][k]-x['hit'])**2 for x in scored if k in x['option']])
               for k in ('raw','probability')},
        turn_deg=median('heading_deg'),early=sum(x['premature'] for x in rows),
        holds=sum(x.get('hold_ticks',0)>0 for x in rows),
        station=sum(x.get('station_ticks',0)>0 for x in rows if x.get('drive')==2),
        glides=sum(x['gliding']>0 for x in rows),
        rechecks=sum(max(0,x['events']-1) for x in rows),
        overrides=sum(x['overrides'] for x in rows),
        earlier=sum(bool(x['early_tracking']) for x in rows),
        cost_p95_ms=percentile(times('costs')),decision_p95_ms=percentile(times('rescored_ms')),
        decision_late=sum(t>85 for t in times('rescored_ms')),decision_count=len(times('rescored_ms')))


def paired(a,b):
    base = {x['seed']:x for x in b}
    if set(base)!={x['seed'] for x in a} or len(a)!=len(b):
        raise ValueError('Unpaired panel')
    plus,minus,angles,old = [],[],[],[]
    for row in a:
        previous = base[row['seed']]
        if row['hit']!=previous['hit']:
            (plus if row['hit'] else minus).append(row['seed'])
        if row['touched'] and previous['touched']:
            angles.append(row['error'])
            old.append(previous['error'])
    return dict(rescues=plus,spoiled=minus,shared=len(angles),median_deg=percentile(angles,50),
                previous_deg=percentile(old,50))


def report(root,manifest):
    panel = json.loads(manifest.read_text())
    check(panel)
    spec,samples,_ = observe(root)
    part = spec['window_part']
    if (part not in ('test','final') or digest(manifest)!=spec['decision_manifest']
            or panel['parts'][part]!=spec['tasks']):
        raise ValueError('Panel mismatch')
    data = json.loads((root/'rotation_report.json').read_text())
    groups = {arm:[x for x in samples if x['arm']==arm] for arm in spec['arms']}
    paths = {seed:mode for seed,_,_,mode,*_ in spec['tasks']}
    result = {}
    filters = dict(all=lambda x:True,torus=lambda x:x['ring'],sphere=lambda x:not x['ring'],
                   standard=lambda x:paths[x['seed']]==x['path'],varied=lambda x:paths[x['seed']]!=x['path'])
    for name in {x['path'] for x in samples}:
        filters[name] = lambda x,n=name:x['path']==n
    for name,fn in filters.items():
        subsets = {arm:list(filter(fn,g)) for arm,g in groups.items()}
        result[name] = {a:dict(summarize(g),paired={b:paired(g,subsets[b]) for b in subsets if b!=a})
                        for a,g in subsets.items()}
    qualifying = []
    for arm,g in groups.items():
        sub = data['comparison'][arm]
        times = [t['p95_ms'] for t in data['trials'] if t['arm']==arm]
        result['all'][arm].update(p95_ms=sub['p95_ms'],late_pct=sub['over_budget_pct'],
                                  swims_over=sum(t>85 for t in times),max_p95_ms=max(times))
        if part=='test' and arm in 'EUX' and sub['p95_ms']<=85 and all(
                sub['marks']>data['comparison'][b]['marks'] and
                sub['contacts']>=data['comparison'][b]['contacts'] and
                all(result[shape][arm]['marks']>=result[shape][b]['marks'] for shape in ('sphere','torus'))
                for b in 'CK'):
            qualifying.append(arm)
    if qualifying:
        winner = max(qualifying,key=lambda a:(result['all'][a]['marks'],result['torus'][a]['marks'],
                                               -result['all'][a]['p95_ms']))
        (root/'locked.json').write_text(json.dumps(dict(spec['window_model'],candidate=winner),indent=2))
    identical = {}
    if part=='test':
        for old,new in ('KU','EX'):
            unchanged = [r for r in groups[new] if not r.get('delay',0)]
            identical[old+new] = dict(cases=len(unchanged),exposures=sum(
                prefix(r['seed'],(root,old),(root,new),True) for r in unchanged))
    for item in samples:
        item.pop('event',None)
    (root/'window_report.json').write_text(json.dumps(dict(groups=result,qualifying=qualifying,
                                                swims=samples,unchanged=identical),indent=2,allow_nan=False))
    for a in groups:
        g = result['all'][a]
        print(a,g['marks'],'toruses',result['torus'][a]['marks'],g['choices'],round(g['p95_ms'],2))
    print('Qualified',qualifying)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    cli.add_argument('manifest',type=Path)
    args = cli.parse_args()
    report(args.root,args.manifest)
