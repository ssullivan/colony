"""Matched numerical check on recorded proposed launches, no Unreal labels."""
import argparse
from copy import deepcopy
import json
from pathlib import Path
import numpy as np
import torch

from course_hold import body_hash
from resweep import compare
from resweep_replay import rebuild
from surge import restore
from window_audit import rows
from window_model import finalists


def verify(root,body,surge):
    spec = json.loads((root/'experiment.json').read_text())
    if (spec['window_part'] not in ('adv-sweep','adv-fast') or
            body_hash(body)!=spec['source'] or body_hash(surge)!=spec['surge']):
        raise ValueError('Wrong source recordings')
    policy = restore(surge,torch.load(body,map_location='cpu',weights_only=True)['body'])
    maximum = {}
    count = actions = 0
    for seed,*_ in spec['tasks']:
        original = next((r['prediction']['window'] for r in rows(root,seed,'Y')
                         if 'window' in r['prediction']),None)
        if not original or 'motor_state' not in original:
            continue
        ref = rows(root,seed,'K')
        counter = deepcopy(original)
        for o in counter['options']:
            for key in ('resweep','response','relative','votes','relative_std','rejected'):
                o.pop(key,None)
        if spec['window_part']=='adv-sweep':
            counter['fast_launch'] = {}
        else:
            counter.pop('fast_launch',None)
        cache,e = rebuild(ref,counter,policy,spec['rotation_timing'],spec['rotation_ticks'])
        choice = compare(counter,spec['window_model'],cache,e)
        if choice!=original['chosen']:
            raise ValueError(f'Different action on {seed}')
        count += 1
        def check(name,a,b):
            if a==b:
                maximum.setdefault(name,0.)
                return
            if a is None or b is None:
                raise ValueError(f'Different crossing on {seed}')
            error = float(np.max(np.abs(np.subtract(a,b))))
            if error>1.e-10:
                raise ValueError(f'{seed} {name} differs by {error}')
            maximum[name] = max(maximum.get(name,0.),error)
        for i in finalists(original['options']):
            actions += 1
            before,after = (event['options'][i] for event in (original,counter))
            check('score',before['relative'],after['relative'])
            if before['votes']!=after['votes'] or before.get('rejected')!=after.get('rejected'):
                raise ValueError('Different feasibility or ensemble agreement')
            if i:
                check('speed',before['response']['speed'],after['response']['speed'])
                for k in ('point','eta','gap','paint','raw','feasible','early'):
                    check(k,before['resweep'][k],after['resweep'][k])
    if count==0:
        raise ValueError('No launch decisions')
    return dict(decisions=count,options=actions,max_abs=maximum)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    for field in ('root','body','surge','out'):
        cli.add_argument(field,type=Path)
    args = cli.parse_args()
    torch.set_num_threads(1)
    result = verify(args.root,args.body,args.surge)
    print(result)
    args.out.write_text(json.dumps(result,indent=2))
