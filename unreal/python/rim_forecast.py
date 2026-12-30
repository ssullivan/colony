"""Offline torus diagnostic. Fit the direction of hull contact, conditional on touch."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from advantage_panel import digest
from resweep import encode,verify
from resweep_replay import rebuild
from rotation_report import error_deg
from surface_aim import extrapolate
from surge import restore
from train_delay import folds,motor
from train_resweep import index
from window_audit import observe,rows
from window_model import finalists

FEATURES = ['sweep','sweep_shift','original_schedule','learned_entry','yaw_pitch',
            'learned_aim','steering_mark','steering_shift','mark_tangent',
            'center_displacement','center_velocity','approach_error','wait_entry','glide_entry']


def unit(v):
    return np.asarray(v)/max(1.e-9,np.linalg.norm(v))


def design(event,o,sector):
    """Share coefficients between the two axes in the ring plane.
    Both axes use the same initial observation and the proposed maneuver."""
    contact = o.get('resweep',o)
    preview = event['preview']
    if contact['point'] is None or sector is None or sector['mark'] is None:
        return None
    t = contact['eta']
    sweep = unit(contact['point'][1:])
    start = event['options'][0]
    initial = unit(start['point'][1:]) if start['point'] is not None else np.zeros(2)
    n,w = np.asarray(sector['mark']),np.asarray(sector['omega'])
    paint = extrapolate(n,w,t)[1:]
    old = np.asarray(contact['paint'][1:])
    step = np.asarray(preview['optics']['step'])
    shift = np.asarray(preview['optics']['shift'])
    change = np.subtract(o['heading'][1:],preview['optics']['bearing'])
    projected = np.array([sweep,sweep-unit(o['point'][1:]),initial,
                         np.asarray(preview['forecast']['contact_m'][1:])/event['radius'],
                         preview['forecast']['turn_yz'],preview['correction'][1:],
                         paint,paint-old,np.cross(w,[0.,*paint])[1:],shift,step,change,
                         sweep*(o['drive']==2),sweep*(o['drive']==4)])
    return projected.T,paint


def record(e,o,sector,r):
    if not r['touched'] or not e['ring']:
        return None
    pair = design(e,o,sector)
    if pair is None:
        return None
    x,paint = pair
    contact = o.get('resweep',o)
    return dict(seed=r['seed'],drive=o['drive'],path=r['path'],x=x,paint=paint,truth=unit(r['measured'][1:]),
                phase=contact['paint'][1:],angle=r['error'])


def assigned(cases,runs,policy,model):
    targets = {(r['seed'],r['arm']):r for root in {v[0] for v in runs.values()} for r in observe(root)[1]}
    records = []
    for c in cases:
        event = c['event']
        if not event or not event['ring']:
            continue
        root,spec = runs[c['seed']]
        source = rows(root,c['seed'],'A')
        cache,_ = rebuild(source,event,policy,spec['rotation_timing'],spec['rotation_ticks'])
        encode(event,model(event),cache)
        sector = source[event['tick']]['prediction'].get('sector_guidance')
        for i in finalists(event['options']):
            o = event['options'][i]
            a = {0:'A',2:'W',4:'F'}[o['drive']]
            r = targets[c['seed'],a]
            if r['decision']!=event['tick'] or any(o[k]!=r['option'][k] for k in ('drive','lane','deadline','delay')):
                raise ValueError('Unmatched action')
            sample = record(event,o,sector,r)
            if sample:
                records.append(sample)
    return records


def fit(examples):
    x = np.concatenate([r['x'] for r in examples])
    y = np.concatenate([r['truth'] for r in examples])
    scale = np.maximum(.03,np.sqrt(np.mean(x*x,axis=0)))
    z = np.clip(x/scale,-3.,3.)
    weights = np.linalg.solve(z.T@z+.25*len(x)*np.eye(len(scale)),z.T@y)
    return dict(features=FEATURES,weights=weights.tolist(),scale=scale.tolist(),
                contacts=len(examples),scenarios=len({r['seed'] for r in examples}))


def evaluate(records,model):
    result = []
    for r in records:
        original = r['x'][:,0]
        vector = np.clip(r['x']/model['scale'],-3.,3.)@model['weights']
        estimate = unit(vector) if np.linalg.norm(vector)>1.e-6 else original
        truth = r['truth']
        actual = r['angle']
        result.append(dict(seed=r['seed'],drive=r['drive'],path=r['path'],
                     azimuth=[error_deg(v,truth) for v in (original,estimate)],
                     gap=[abs(error_deg(v,m)-actual) for v,m in
                          [(original,r['phase']),(original,r['paint']),(estimate,r['paint'])]]))
    def scores(group):
        return dict(n=len(group),**{k:np.mean([r[k] for r in group],0).tolist() if group else []
                                   for k in ('azimuth','gap')})
    return dict(all=scores(result),vertical=scores([r for r in result if r['path']=='spinRingV']),
                delayed=scores([r for r in result if r['drive']]),records=result)


def train(args,models):
    a,b,val = [json.loads(p.read_text())['cases'] for p in (args.original,args.more,args.check)]
    cases = a+b
    parent = models['Y']
    if (len(cases)!=88 or motor(cases)!=parent['motor'] or
            {r['block'] for r in cases}!=set(parent['blocks']) or
            set(parent['blocks']).intersection(r['block'] for r in val)):
        raise ValueError('Inconsistent or overlapping blocks')
    def runs(folders):
        return index(folders,args.body,args.surge,parent['parent'])
    policy = restore(args.surge,torch.load(args.body,map_location='cpu',weights_only=True)['body'])
    predictors = {}
    for training,held in folds(cases):
        sub = motor(training)
        predictors.update({id(c['event']):sub for c in held})
    train_rows = assigned(cases,runs(args.roots),policy,lambda e:predictors[id(e)])
    fitted = fit(train_rows)
    fitted.update(bundle=digest(args.bundle),blocks=parent['blocks'])
    path = args.bundle.parent/'rim.json'
    with path.open('x') as f:
        json.dump(fitted,f,allow_nan=False,indent=2)
    validation = assigned(val,runs(args.validation),policy,lambda e:parent['motor'])
    return fitted,evaluate(validation,fitted)


def live(args,models):
    path = args.bundle.parent/'rim.json'
    model = json.loads(path.read_text())
    spec,samples,_ = observe(args.live)
    if model['bundle']!=digest(args.bundle) or spec['window_model']!=models['Y']:
        raise ValueError('Model or study mismatch')
    records = []
    for r in samples:
        if r['arm']!='Y' or not r['ring'] or not r['visible']:
            continue
        j = r['decision']
        base,actual = [rows(args.live,r['seed'],a)[j] for a in 'KY']
        if actual['pose']!=base['pose'] or actual['sensors']!=base['sensors']:
            raise ValueError('Different steering reference')
        s = record(r['event'],r['option'],base['prediction'].get('sector_guidance'),r)
        if s:
            records.append(s)
    return evaluate(records,model)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('bundle',type=Path)
    for name in ('body','surge','original','more','check','live'):
        cli.add_argument('--'+name,type=Path)
    cli.add_argument('--roots',nargs='+',type=Path)
    cli.add_argument('--validation',nargs='+',type=Path)
    args = cli.parse_args()
    torch.set_num_threads(1)
    models = json.loads(args.bundle.read_text())
    verify(models['Z'],models['Y'])
    if args.live:
        report = live(args,models)
        output = args.live/'rim_report.json'
    else:
        model,report = train(args,models)
        print('Training contacts',model['contacts'],'scenarios',model['scenarios'])
        output = args.bundle.parent/'rim_validation.json'
    print(report['all'],report['vertical'],report['delayed'])
    output.write_text(json.dumps(report,allow_nan=False,indent=2))
