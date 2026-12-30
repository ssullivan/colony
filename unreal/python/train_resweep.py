"""Fit the first-contact change inputs against matched, previously executed actions."""
import argparse
import json
from pathlib import Path
import torch

from advantage_panel import check,digest,validate_tasks
from course_hold import body_hash
from delay_choice import EXTRA
from resweep import DELTA,encode,verify
from resweep_replay import rebuild
from surge import restore
from train_advantage import fit
from train_delay import folds,motor
from window_audit import rows
from window_model import finalists


def index(roots,body,surge,parent):
    runs = {}
    for folder in roots:
        spec = json.loads((folder/'experiment.json').read_text())
        if (spec['source']!=body_hash(body) or spec['surge']!=body_hash(surge) or
                spec['steering_hash']!=parent or set(spec['arms'])!=set('AWF')):
            raise ValueError('Source controller mismatch')
        for seed,*_ in spec['tasks']:
            if seed in runs:
                raise ValueError('Duplicate training run')
            runs[seed] = (folder,spec)
    return runs


def train(original,more,prior,body,surge,panel,dest,roots):
    old,new,parent,data = [json.loads(p.read_text()) for p in (original,more,prior,panel)]
    check(data)
    cases = old['cases']+new['cases']
    runs = index(roots,body,surge,parent['parent'])
    blocks = {c['block'] for c in cases}
    if (len(cases)!=88 or set(runs)!={c['seed'] for c in cases} or
            set(parent['blocks'])!=blocks or old['parent']!=new['parent'] or
            new['parent']!=parent['parent'] or old['manifest']!=data['parent'] or
            any(blocks&validate_tasks(k,v) for k,v in data['parts'].items()) or
            motor(cases)!=parent['motor']):
        raise ValueError('Unexpected training source or overlapping blocks')
    policy = restore(surge,torch.load(body,map_location='cpu',weights_only=True)['body'])
    count = denied = 0
    for training,held in folds(cases):
        model = motor(training)
        for c in held:
            event = c['event']
            if not event:
                continue
            folder,spec = runs[c['seed']]
            if spec['decision_manifest'] not in (old['manifest'],new['manifest']):
                raise ValueError('Different source manifest')
            cache,_ = rebuild(rows(folder,c['seed'],'A'),event,policy,spec['rotation_timing'],spec['rotation_ticks'])
            x = encode(event,model,cache)
            for i,example in zip(finalists(event['options']),c['options'],strict=True):
                opt = event['options'][i]
                example['x'] = x[id(opt)]
                if i:
                    count += 1
                    denied += int(not opt['resweep']['feasible'])
    trained = fit(cases,resume=parent,extra=EXTRA+DELTA,kind='resweep-v1')
    trained.update({k:parent[k] for k in ('parent','blocks','motor','motor_features')})
    trained.update(previous=digest(prior),manifest=digest(panel))
    verify(parent,trained)
    dest.mkdir(parents=True,exist_ok=False)
    for name,obj in [('model',trained),('comparison',dict(Z=parent,Y=trained))]:
        (dest/(name+'.json')).write_text(json.dumps(obj,allow_nan=False))
    print(len(cases),'cases',count,'recomputed actions',denied,'ineligible after second sweep')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for k in ('original','more','prior','body','surge','panel','dest'):
        parser.add_argument(k,type=Path)
    parser.add_argument('roots',nargs='+',type=Path)
    torch.set_num_threads(1)
    train(**vars(parser.parse_args()))
