"""Learn scheduled-action response errors from recorded proprioception."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from advantage_panel import check,digest,validate_tasks
from delay_motion import F,RECOVERY,design,corrected,distance
from launch_advantage import validate
from train_advantage import fit
from window_model import finalists
from delay_choice import inputs,EXTRA,validate_motor


def items(cases,mode):
    for c in cases:
        e = c['event']
        if not e:
            continue
        for j in finalists(e['options'])[1:]:
            o = e['options'][j]
            if o['drive']==mode:
                yield e,o,c['response'][str(mode)]


def regress(cases,mode):
    blocks = []
    for e,o,response in items(cases,mode):
        raw = e['motor_state'][str(mode)]['curve']
        speed = response['speed']
        if not speed:
            continue
        d = o['delay']
        n = len(speed)
        k = np.arange(n)
        delivery = np.asarray(response['delivered'],float)
        share = (delivery.cumsum()/np.arange(1,len(delivery)+1))[np.minimum(k,len(delivery)-1)]
        # Keep long delays from dominating. Emphasize the release exposure
        # and the half-second recovery endpoint in each recorded swim.
        weight = np.where(k<d,1./d,.5/RECOVERY)
        weight += .7*(k==d-1)+.3*(k==d+RECOVERY-1)
        blocks.append((design(e,o)[:n],np.c_[np.subtract(speed,raw[:n]),share],weight))
    x,y,weight = (np.concatenate(a) for a in zip(*blocks))
    mean = np.average(x,axis=0,weights=weight)
    scale = np.maximum(.02,np.sqrt(np.average((x-mean)**2,axis=0,weights=weight)))
    z = ((x-mean)/scale).clip(-3,3)
    z = np.column_stack((z,np.ones(len(x))))
    # Shrink noisy effects toward zero. Robustly downweight atypical
    # speed residuals without changing the supervised response labels.
    penalty = np.eye(z.shape[1])*.55*weight.sum()
    penalty[-1,-1] = .01
    w = weight
    for _ in range(4):
        a = z.T*w
        beta = np.linalg.solve(a@z+penalty,a@y)
        residual = np.abs((y-z@beta)[:,0])
        w = weight*np.minimum(1.,.12/np.maximum(1.e-6,residual))
    return dict(w=beta[:-1].tolist(),b=beta[-1].tolist(),mean=mean.tolist(),
                scale=scale.tolist(),gain=1.,n=len(blocks))


def motor(cases):
    return {str(m):regress(cases,m) for m in (2,4)}


def measure(cases,models,mode):
    errors = {}
    def add(name,base,pred,actual):
        errors.setdefault(name,[]).append([float(np.mean(np.abs(np.subtract(v,actual)))) for v in (base,pred)])
    for e,o,y in items(cases,mode):
        d = o['delay']
        m = models(e) if callable(models) else models
        out = corrected(e,o,m)
        base = np.asarray(e['motor_state'][str(mode)]['curve'])
        pred = np.asarray(out['speed'])
        truth = np.asarray(y['speed'])
        n = min(d,len(truth))
        if n>0:
            add('delay_curve_mps',base[:n],pred[:n],truth[:n])
        if n==d:
            add('release_mps',base[n-1],pred[n-1],truth[n-1])
            add('release_cm',100*out['physics_m'],100*out['delay_m'],100*distance(e['speed'],truth)[n-1])
            add('delivery',1.,out['delivery'],np.mean(y['delivered']))
        if len(truth)==d+RECOVERY:
            add('recovery_mps',base[-1],pred[-1],truth[-1])
            add('recovery_cm',100*distance(e['speed'],base)[-1],100*out['travel'][-1],
                100*distance(e['speed'],truth)[-1])
    return {k:dict(n=len(v),mae=np.mean(v,0).tolist()) for k,v in errors.items()}


def folds(cases):
    groups = list(dict.fromkeys(c['block'] for c in cases))
    for i in range(4):
        hold = {g for j,g in enumerate(groups) if j//2%4==i}
        yield [c for c in cases if c['block'] not in hold],[c for c in cases if c['block'] in hold]


def train(first,second,base,manifest,dest):
    old,new,parent,panel = [json.loads(p.read_text()) for p in (first,second,base,manifest)]
    check(panel)
    validate(parent)
    cases = old['cases']+new['cases']
    blocks = {c['block'] for c in cases}
    if (len({c['seed'] for c in cases})!=88 or set(parent['blocks'])!=blocks or
        old['parent']!=new['parent'] or new['parent']!=parent['parent'] or
        new['manifest']!=parent['manifest'] or old['manifest']!=panel['parent'] or
        any(blocks&validate_tasks(name,tasks) for name,tasks in panel['parts'].items())):
        raise ValueError('Unexpected or overlapping motor training cases')
    # Never append a fitted response to its own training run.
    by_event = {}
    for train_cases,held in folds(cases):
        fit_motor = motor(train_cases)
        for c in held:
            if c['event']:
                by_event[id(c['event'])] = fit_motor
    scores = {name:measure(cases,lambda e:by_event[id(e)],mode)
              for name,mode in [('wait',2),('glide',4)]}
    for c in cases:
        e = c['event']
        if e:
            for i,example in zip(finalists(e['options']),c['options'],strict=True):
                example['x'] = inputs(e,e['options'][i],by_event[id(e)])
    trained = fit(cases,resume=parent,extra=EXTRA)
    trained.update(kind='motor-choice-v1',motor=motor(cases),motor_features=F,
                   parent=parent['parent'],blocks=sorted(blocks),previous=digest(base),
                   manifest=digest(manifest))
    validate_motor(trained)
    dest.mkdir(parents=True,exist_ok=False)
    for file,data in [('model',trained),('fit',scores)]:
        (dest/(file+'.json')).write_text(json.dumps(data,allow_nan=False,indent=2))
    print(scores)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    for arg in ('first','second','base','manifest','dest'):
        cli.add_argument(arg,type=Path)
    torch.set_num_threads(1)
    train(**vars(cli.parse_args()))
