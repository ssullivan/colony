"""Separate moving-mark panel for learning paired launch advantages."""
import argparse
import json
import os
from pathlib import Path

from decision_panel import previous,make_manifest,digest
from rotation_panel import BLOCK_MASK,MOVING,VARIED,WATERS
from window_panel import check as check_parent

COLLECT = ('adv-a','adv-b')
PARTS = (*COLLECT,'adv-test')


def validate_tasks(part,tasks):
    if part in ('adv-motor','adv-sweep','adv-fast'):
        part = 'adv-test'
    test = part=='adv-test'
    if part not in PARTS or len(tasks)!=(28 if test else 12):
        raise ValueError('Incomplete advantage panel')
    groups = set()
    start = 16 if test else 0
    for i,(seed,path,shape,mode,water,after) in enumerate(tasks):
        m = i%4 if i<start else 3
        block = i//4 if i<start else i-start
        varied = block%2
        if (path!=MOVING[m] or mode!=(VARIED if varied else MOVING)[m]
                or shape!=(193 if m>=2 else 0) or after is not None
                or tuple(water) not in (WATERS[1:] if varied else WATERS[:1])):
            raise ValueError('Unexpected movement, target or water regime')
        key = seed&BLOCK_MASK
        if i<start and m:
            if key!=tasks[i-m][0]&BLOCK_MASK or tasks[i-m][4]!=water:
                raise ValueError('Paired scenarios differ')
        elif key in groups:
            raise ValueError('Scenario reused')
        groups.add(key)
    return groups


def check(data):
    if data['version']!=1 or set(data['parts'])!=set(PARTS):
        raise ValueError('Unknown advantage study')
    seen = set(data['excluded'])
    for p in PARTS:
        ids = validate_tasks(p,data['parts'][p])
        if seen&ids:
            raise ValueError('Training, comparison or prior block overlap')
        seen.update(ids)


def create(prior,seed):
    parent = json.loads(prior.read_text())
    check_parent(parent)
    used = previous(prior.parent)|set(parent['excluded'])
    used.update(t[0]&BLOCK_MASK for part in parent['parts'].values() for t in part)
    out = dict(version=1,seed=seed,parent=digest(prior),excluded=sorted(used),parts={})
    for i,part in enumerate(PARTS):
        p = make_manifest(used,seed+i)['parts']
        # The generated blocks are fresh. Never use the existing reserved panel.
        records = (p['compare'] if part=='adv-test' else [])+p['validate'][3::4]
        used.update(t[0]&BLOCK_MASK for t in records)
        out['parts'][part] = records
    check(out)
    return out


def configure(spec,path,part,weights):
    data = json.loads(path.read_text())
    check(data)
    tasks = data['parts']['adv-test' if part in ('adv-motor','adv-sweep','adv-fast') else part]
    if len(tasks)!=4*spec['rotation_repeats'] or spec['rotation_ticks']!=335:
        raise ValueError('Use three repeats for collection and seven for the test')
    if (part in ('adv-test','adv-motor','adv-sweep','adv-fast'))!=(weights is not None):
        raise ValueError('Load advantage model only for the final comparison')
    spec.update(window_part=part,decision_part='window-'+part,decision_manifest=digest(path),tasks=tasks)
    if weights:
        model = json.loads(weights.read_text())
        if part=='adv-fast':
            from launch_physics import DLL,kernels
            from resweep import verify
            if data.get('frozen')!=digest(weights):
                raise ValueError('Incorrect frozen controller')
            verify(model['Z'],model['Y'])
            kernels()
            spec['launch_kernel'] = digest(DLL)
            overlap = os.environ.get('COLONY_LAUNCH_OVERLAP','2')
            if overlap not in ('0','1','2'):
                raise ValueError('COLONY_LAUNCH_OVERLAP must be 0, 1 or 2')
            spec.update(launch_overlap=overlap!='0',launch_prefit=overlap=='2')
            model = model['Y']
        elif part=='adv-sweep':
            from resweep import verify
            verify(model['Z'],model['Y'])
            spec['previous_choice'] = model['Z']
            model = model['Y']
        elif part=='adv-motor':
            from delay_choice import verify_pair
            verify_pair(model['Q'],model['Z'])
            spec['previous_choice'] = model['Q']
            model = model['Z']
        else:
            from launch_advantage import validate
            validate(model)
        if (model['parent']!=spec['steering_hash'] or (part!='adv-fast' and model['manifest']!=spec['decision_manifest'])
                or set(model['blocks'])&validate_tasks(part,tasks)):
            raise ValueError('Mismatched weights or test overlap')
        spec.update(window_model=model,window_hash=digest(weights))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('prior',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--seed',type=int,default=223091)
    parser.add_argument('--frozen',type=Path,help='Bind a fresh timing panel to a fixed comparison bundle')
    args = parser.parse_args()
    data = create(args.prior,args.seed)
    if args.frozen:
        data['frozen'] = digest(args.frozen)
    with args.out.open('x') as f:
        json.dump(data,f,indent=2)
    print('Excluded',len(data['excluded']),'blocks',digest(args.out))
