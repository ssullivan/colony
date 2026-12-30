"""Evaluate motor estimates and the consequences of changing a launch, offline."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import numpy as np
import torch

from advantage_panel import check,digest
from advantage_report import history
from course_hold import body_hash
from delay_choice import compare,verify_pair
from launch_advantage import rank
from surge import restore
from train_advantage import ARMS
from train_delay import measure
from window_audit import observe,rows
from window_report import summarize,paired


def grade(cases,models):
    """Separate from the live test. Every assigned action was executed."""
    decisions = []
    for c in cases:
        recorded = c['targets']
        actions = dict(K='A')
        for name,score in [('Q',rank),('Z',compare)]:
            event = deepcopy(c['event'])
            j = score(event,models[name]) if event else 0
            actions[name] = ARMS[event['options'][j]['drive']] if j else 'A'
        decisions.append(dict(seed=c['seed'],selected=actions,
                         hits={a:recorded[act][0] for a,act in actions.items()}))
    return dict(scores={a:sum(x['hits'][a] for x in decisions) for a in 'KQZ'},
                decisions=decisions)


def evaluate_motor(data,models,panel):
    cases = data['cases']
    expected = {t[0] for part in ('adv-a','adv-b') for t in panel['parts'][part]}
    if (set(data['parts'])!={'adv-a','adv-b'} or len(cases)!=24 or
            {r['seed'] for r in cases}!=expected or data['parent']!=models['Z']['parent'] or
            set(models['Z']['blocks']).intersection(c['block'] for c in cases) or
            data['manifest']!=models['Z']['manifest']):
        raise ValueError('Unexpected or overlapping response cases')
    report = {name:measure(cases,models['Z']['motor'],mode)
              for name,mode in [('wait',2),('glide',4)]}
    report.update(heldout=grade(cases,models),histories=data['matched'],exposures=data['exposures'])
    return report


def timing(samples):
    result = {}
    for j,name in enumerate(('choice','release')):
        times = [r['rescored_ms'][j] for r in samples if len(r['rescored_ms'])>j]
        result[name] = dict(n=len(times),late=sum(t>85 for t in times),
                            p95=float(np.percentile(times,95)) if times else None)
    return result


def report(root,path,models,checkpoint,surge):
    panel = json.loads(path.read_text())
    check(panel)
    spec,samples,_ = observe(root)
    names,part = ('KZY','adv-sweep') if 'Y' in models else ('KQZ','adv-motor')
    previous,candidate = names[1:]
    if spec['window_part']=='adv-fast' and candidate=='Y':
        names,part,previous = 'KY','adv-fast',None
    if (spec['window_part']!=part or spec['decision_manifest']!=digest(path)
            or spec['tasks']!=panel['parts']['adv-test'] or set(spec['arms'])!=set(names)
            or spec['window_model']!=models[candidate] or (previous and spec['previous_choice']!=models[previous])
            or spec['source']!=body_hash(checkpoint) or spec['surge']!=body_hash(surge)):
        raise ValueError('Controller, body or panel mismatch')
    policy = restore(surge,torch.load(checkpoint,map_location='cpu',weights_only=True)['body'])
    arms = {a:{r['seed']:r for r in samples if r['arm']==a} for a in names}
    verification = {}
    cases = []
    for a in names[1:]:
        counts = [history(root,s,row,models[a],a,policy,spec)[0] for s,row in arms[a].items()]
        verification[a] = dict(exposures=sum(counts),cases=len(counts))
    for i,(s,path,_,mode,*_) in enumerate(spec['tasks']):
        case = dict(seed=s,path=path,standard=path==mode,subset='mixed' if i<16 else 'focused')
        for a in arms:
            r = arms[a][s]
            case[a] = {k:r.get(k) for k in ('hit','touched','error','delay','drive','reason',
                       'hold_ticks','station_ticks','gliding','premature','decision')}
        z = arms[candidate][s]
        if z.get('delay'):
            response = z['option']['response']
            k = z['decision']+z['delay']
            seq = rows(root,s,candidate)
            if k<len(seq):
                case['speed'] = dict(original=response['baseline'],prediction=response['release'],
                                     recorded=seq[k]['capability']['speed'])
        cases.append(case)
    conditions = dict(all=lambda r:True,mixed=lambda r:r['subset']=='mixed',
                      focused=lambda r:r['subset']=='focused',torus=lambda r:'Ring' in r['path'],
                      sphere=lambda r:'Ring' not in r['path'])
    for p in ('spinH','spinV','spinRingH','spinRingV'):
        conditions[p] = lambda r,p=p:r['path']==p
    for name,standard in [('regular',True),('varied',False)]:
        conditions['vertical_'+name] = lambda r,v=standard:r['path']=='spinRingV' and r['standard']==v
    scores = {}
    for k,f in conditions.items():
        ids = [r['seed'] for r in cases if f(r)]
        g = {a:[arms[a][s] for s in ids] for a in arms}
        scores[k] = {a:summarize(rows) for a,rows in g.items()}
        scores[k].update({'vs_'+a:paired(g[candidate],g[a]) for a in names[:-1]})
        print(k,[scores[k][a]['marks'] for a in names],'of',len(ids))
    raw = json.loads((root/'rotation_report.json').read_text())
    costs = {a:dict(p95=raw['comparison'][a]['p95_ms'],late_pct=raw['comparison'][a]['over_budget_pct'],
                    swims_over=sum(t['p95_ms']>85 for t in raw['trials'] if t['arm']==a),
                    **timing(arms[a].values())) for a in arms}
    print(verification,costs)
    errors = {}
    for name,d in [('wait',2),('glide',4),('all',None)]:
        records = [c['speed'] for c in cases if 'speed' in c and (d is None or c[candidate]['drive']==d)]
        errors[name] = dict(n=len(records),mae=[float(np.mean([abs(v[k]-v['recorded']) for v in records]))
                            for k in ('original','prediction')] if records else [])
    return dict(cases=cases,verification=verification,groups=scores,timing=costs,release_speed=errors)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('manifest',type=Path)
    cli.add_argument('bundle',type=Path)
    cli.add_argument('--check',type=Path)
    cli.add_argument('--live',type=Path)
    cli.add_argument('--body',type=Path)
    cli.add_argument('--surge',type=Path)
    args = cli.parse_args()
    models = json.loads(args.bundle.read_text())
    verify_pair(models['Q'],models['Z'])
    if digest(args.manifest)!=models['Z']['manifest']:
        raise ValueError('Wrong panel')
    if args.check:
        scores = evaluate_motor(json.loads(args.check.read_text()),models,json.loads(args.manifest.read_text()))
        print(scores['wait'],scores['glide'],scores['heldout']['scores'])
        (args.bundle.parent/'validation.json').write_text(json.dumps(scores,indent=2,allow_nan=False))
    if args.live:
        out = report(args.live,args.manifest,models,args.body,args.surge)
        (args.live/'delay_report.json').write_text(json.dumps(out,indent=2,allow_nan=False))
