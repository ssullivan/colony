"""Evaluate action choice on assigned swims using outer held-out blocks.

The assigned W/F actions execute precisely the best feasible wait/glide
proposals. No action outcome is imputed, including at a forced release.
"""
import argparse
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path

from window_model import rank
from window_train import train


def assign(group,model,probability_only=False):
    a = group['A']
    if not a['visible'] or a['reason']!='observe':
        return 'A'
    event = deepcopy(a['event'])
    index = rank(event,model)
    if probability_only:
        # Diagnostic only. Remove switching costs without bypassing any
        # time, contact or safety exclusions. Keep launch on an exact tie.
        index = max((j for j,o in enumerate(event['options'])
                     if o.get('finalist') and not o.get('rejected')),
                    key=lambda j:event['options'][j]['probability'])
    selected = event['options'][index]
    action = {0:'A',2:'W',4:'F'}[selected['drive']]
    row = group[action]
    if not row['visible'] or any(row['option'][k]!=selected[k] for k in
            ('drive','delay','lane','deadline','point','paint','raw')):
        raise ValueError('Assigned trajectory does not cover this choice')
    return action


def score(results):
    return {name:dict(attempts=len(results),hits=sum(r['hit'][r[name]] for r in results),
                      choices=Counter(r[name] for r in results),
                      gains=sum(r['hit'][r[name]]>r['hit']['A'] for r in results),
                      losses=sum(r['hit'][r[name]]<r['hit']['A'] for r in results),
                      contacts=sum(r['touch'][r[name]] for r in results))
            for name in ('current','physical','trained','probability_only')}


def evaluate(cases):
    blocks = list(dict.fromkeys(r['block'] for r in cases))
    if len(blocks)<8:
        raise ValueError('Use the expanded panel for nested validation')
    groups = {}
    for row in cases:
        groups.setdefault(row['seed'],{})[row['arm']] = row
    results,folds = [],[]
    for fold in range(4):
        unseen = set(blocks[fold::4])
        rows = [r for r in cases if r['block'] not in unseen and r['visible'] and
                ((r['arm']=='A' and r['reason']=='observe') or r['reason']=='matched action')]
        # Model selection, feature scaling and support limits are all fit
        # inside the split, then frozen for the entire outer fold.
        model,_ = train(rows)
        base = dict(model,use_prob=False,use_point=False,use_time=False)
        folds.append(dict(held_out=sorted(unseen),probability=model['use_prob'],
                          time=model['use_time'],point=model['use_point']))
        for seed,g in groups.items():
            a = g['A']
            if a['block'] not in unseen:
                continue
            results.append(dict(seed=seed,fold=fold,path=a['path'],ring=a['ring'],current='A',
                                physical=assign(g,base),trained=assign(g,model),
                                probability_only=assign(g,model,True),
                                hit={k:r['hit'] for k,r in g.items()},
                                touch={k:r['touched'] for k,r in g.items()}))
    return dict(folds=folds,all=score(results),torus=score([r for r in results if r['ring']]),
                sphere=score([r for r in results if not r['ring']]),cases=results)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    args = cli.parse_args()
    result = evaluate(json.loads((args.root/'outcomes.json').read_text()))
    (args.root/'nested.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    print(result['torus'])
