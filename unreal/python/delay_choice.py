"""Feed predicted delay dynamics to the paired launch network."""
import numpy as np

from delay_motion import F,corrected,forecast
from launch_advantage import FEATURES,features,rank,validate

EXTRA = ['predicted_speed','speed_residual','projected_distance','distance_residual',
         'delivery_shortfall','recovery_change','recovery_extra_m']


def validate_motor(m):
    if (m['motor_features']!=F or m['kind']!='motor-choice-v1'
            or m['features']!=FEATURES+EXTRA):
        raise ValueError('Wrong motor feature schema')
    validate(m,extra=EXTRA)
    for mode in ('2','4'):
        fit = m['motor'][mode]
        for key,shape in [('w',(len(F),2)),('b',(2,)),('mean',(len(F),)),('scale',(len(F),))]:
            if np.shape(fit[key])!=shape or not np.isfinite(fit[key]).all():
                raise ValueError('Invalid delay dynamics weights')
        if min(fit['scale'])<=0 or fit['gain']!=1.:
            raise ValueError('Invalid response scaling')


def inputs(event,o,model):
    original = features(event,o)
    if not o['delay']:
        return original+[0.]*len(EXTRA)
    p = corrected(event,o,model)
    o['response'] = p
    return original+[p['release'],p['release']-p['baseline'],p['delay_m'],
                     p['delay_m']-p['physics_m'],1-p['delivery'],
                     p['recovery']-p['physics_recovery'],p['extra_m']]


def compare(event,model,envelope=None):
    if envelope is not None:
        event['motor_state'] = forecast(envelope,event)
    return rank(event,model,encode=lambda e,o:inputs(e,o,model['motor']))


def verify_pair(original,updated):
    validate(original)
    validate_motor(updated)
    if original['parent']!=updated['parent'] or original['blocks']!=updated['blocks']:
        raise ValueError('Controller parent or training cases changed')
    if original['max_delay']!=updated['max_delay']:
        raise ValueError('Different action support')
    for key in ('mean','scale'):
        if original[key]!=updated[key][:len(FEATURES)]:
            raise ValueError('Original feature normalization changed')
    for before,after in zip(original['nets'],updated['nets']):
        if before[1:]!=after[1:] or not np.array_equal(before[0],np.array(after[0])[:,:len(FEATURES)]):
            raise ValueError('Original decision weights changed')


if __name__=='__main__':
    import argparse
    import json
    from pathlib import Path
    from decision_panel import digest
    cli = argparse.ArgumentParser()
    for key in ('old','model','output'):
        cli.add_argument(key,type=Path)
    args = cli.parse_args()
    old,new = [json.loads(p.read_text()) for p in (args.old,args.model)]
    if new['previous']!=digest(args.old):
        raise ValueError('Changed source model')
    verify_pair(old,new)
    with args.output.open('x') as f:
        json.dump(dict(Q=old,Z=new),f,allow_nan=False)
