"""Fit an intervention rule to matched first-touch outcomes on whole swims."""
import argparse
import json
from pathlib import Path

import numpy as np

from contact_feedback import PARENTS
from decision_audit import prefix
from decision_panel import digest,validate_manifest
from rotation_panel import BLOCK_MASK
from steering_decision import FEATURES,launch_inputs,select
from train_contact_feedback import block_folds

MARGIN = dict(kind='margin')
THRESHOLDS = (0.,.025,.05,.10,.15)


def example(root,seed,path,pair):
    c,n = [json.loads((root/f'{seed}-{a}.json').read_text())['diagnostic'] for a in 'CN']
    check = prefix(root,seed,c,n)
    if not check['matched']:
        raise ValueError(f'Unmatched observations before steering {check}')
    j = check['tick']
    x = None
    if j is not None:
        p = n[j]['prediction']
        x = launch_inputs(p['feedback_input'],p['feedback'],p.get('patch_age_s'))
    return dict(seed=seed,path=path,block=seed&BLOCK_MASK,x=x,prefix=check,
                hit=[pair[a]['marked'] for a in 'CN'],touch=[pair[a]['touched'] for a in 'CN'],
                gain=pair['N']['marked']-pair['C']['marked'])


def fit(rows):
    """Strongly regularized linear estimate of E[marked_N - marked_C | x]."""
    valid = [r for r in rows if r['x'] is not None]
    if not valid:
        raise ValueError('No valid launch pairs')
    y = np.array([r['gain'] for r in valid])
    x = np.asarray([r['x'] for r in valid])
    mu = x.mean(0)
    scale = np.maximum(1.e-4,x.std(0))
    z = ((x-mu)/scale).clip(-3.,3.)
    weights = np.linalg.solve(z.T@z+len(x)*np.eye(z.shape[1]),z.T@(y-y.mean()))
    return dict(kind='ridge',features=FEATURES,weights=weights.tolist(),mean=mu.tolist(),
                scale=scale.tolist(),intercept=float(y.mean()),threshold=0.)


def enough(rows):
    return all(sum(r['gain']==v and r['x'] is not None for r in rows)>=2 for v in (-1,1))


def evaluate(rows,choices):
    if len(rows)!=len(choices):
        raise ValueError('Incomplete decision list')
    selected = list(zip(rows,choices))
    return dict(count=len(rows),allowed=sum(choices),
                marks=sum(r['hit'][int(k)] for r,k in selected),
                contacts=sum(r['touch'][int(k)] for r,k in selected),
                rescued=sum(k and r['gain']==1 for r,k in selected),
                spoiled=sum(k and r['gain']==-1 for r,k in selected))


def predict(rule,rows):
    return [select(rule,r['x'])['allow'] for r in rows]


def tune(rows):
    # Inner leave-one-block-out predictions choose the threshold without
    # training on the outcomes from the corresponding four swims.
    scores = {}
    for b in sorted({r['block'] for r in rows}):
        model = fit([r for r in rows if r['block']!=b])
        for r in rows:
            if r['block']==b:
                scores[r['seed']] = select(model,r['x'])['benefit']
    def rank(t):
        stats = evaluate(rows,[scores[r['seed']] is not None and scores[r['seed']]>t for r in rows])
        return stats['marks'],stats['contacts'],-stats['spoiled'],t
    return dict(fit(rows),threshold=max(THRESHOLDS,key=rank))


def validate(rows):
    folds = block_folds(rows)
    result = []
    tests = []
    for fold in range(4):
        train = [r for r in rows if folds[r['block']]!=fold]
        test = [r for r in rows if folds[r['block']]==fold]
        model = tune(train)
        flags = predict(model,test)
        tests.append(dict(fold=fold,enough=enough(train),threshold=model['threshold'],
                          held=evaluate(test,flags)))
        result.extend(dict(r,fold=fold,ridge=k,margin=select(MARGIN,r['x'])['allow'])
                      for r,k in zip(test,flags))
    compare = {k:evaluate(result,[r[k] for r in result]) for k in ('ridge','margin')}
    compare.update(C=evaluate(rows,[False]*len(rows)),N=evaluate(rows,[True]*len(rows)))
    # Choose the simpler policy for a tie or insufficient paired evidence.
    learned = compare['ridge']
    use = (all(x['enough'] for x in tests) and learned['marks']>compare['margin']['marks']
           and learned['contacts']>=compare['margin']['contacts'])
    model = tune(rows)
    rule = model if use else MARGIN
    return dict(rule=rule,ridge=model,comparison=compare,folds=tests,held=result)


def train(manifest,folders,out):
    data = json.loads(manifest.read_text())
    validate_manifest(data)
    parts = set()
    examples = []
    controller = None
    parent = None
    for root in folders:
        spec = json.loads((root/'experiment.json').read_text())
        part = spec['decision_part']
        if (part not in ('collect-a','collect-b') or part in parts or
                spec['decision_manifest']!=digest(manifest) or data['parts'][part]!=spec['tasks']):
            raise ValueError('Unexpected or duplicate training split')
        parts.add(part)
        identity = {k:spec[k] for k in (*PARENTS,'steering_hash')}
        if controller is not None and identity!=controller:
            raise ValueError('Mixed controllers')
        controller = identity
        parent = spec['steering_hash']
        report = json.loads((root/'rotation_report.json').read_text())
        index = {(r['seed'],r['arm']):r for r in report['trials']}
        if len(index)!=len(report['trials']) or len(index)!=2*len(spec['tasks']):
            raise ValueError('Incomplete matched pairs')
        for seed,path,*_ in spec['tasks']:
            examples.append(example(root,seed,path,{a:index[seed,a] for a in 'CN'}))
    if len(parts)!=2:
        raise ValueError('Use both predeclared collection splits')
    result = validate(examples)
    result['rule'] = dict(result['rule'],manifest=digest(manifest),parent=parent,
                          training_blocks=sorted(set(r['block'] for r in examples)))
    out.mkdir(parents=True,exist_ok=False)
    (out/'validation.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    (out/'rule.json').write_text(json.dumps(result['rule'],indent=2,allow_nan=False))
    print('Chosen',result['rule']['kind'],result['comparison'],result['folds'])


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('manifest',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('folders',nargs='+',type=Path)
    args = cli.parse_args()
    train(args.manifest,args.folders,args.output)
