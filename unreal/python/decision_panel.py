"""Offline scheduling for the paired steering decision experiment."""
import argparse
import hashlib
import json
from pathlib import Path
import random

from rotation_panel import BLOCK_MASK,MOVING,VARIED,WATERS,tilt

SPLITS = {'collect-a':8,'collect-b':8,'compare':4,'validate':12}
OPTIONS = 'NGKJ'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def previous(local):
    excluded = set()
    for p in sorted(local.glob('*/experiment.json')):
        old = json.loads(p.read_text())
        for task in old.get('tasks',[]):
            if isinstance(task,list) and task and isinstance(task[0],int):
                excluded.add(task[0]&BLOCK_MASK)
        for name in ('rotation_timing','steering_model'):
            for seed in (old.get(name) or {}).get('training_seeds',[]):
                excluded.add(seed&BLOCK_MASK)
    return excluded


def make_manifest(excluded,seed):
    used = set(excluded)
    rng = random.Random(seed)
    parts = {}
    for part,n in SPLITS.items():
        tasks = []
        for i in range(n):
            # Match four motions without changing phase, tilt or sign.
            # Balance varied blocks across excursion, period and spin rate.
            j = i//2
            index = j+(4 if part=='collect-b' else 0)
            while True:
                k = rng.randrange(100000,1000000000)
                k = (k&~3) | (((i+j)%2)<<1) | ((j//2+i)%2)
                if i%2:
                    a = index%4
                    b = (3*index+index//4+1)%4
                    c = (index+2*(index//4)+2)%4
                    if part=='validate':
                        b,c = (index+index//4)%4,(3*index+index//4)%4
                    if part=='compare':
                        a,b,c = 3-2*j,3-2*j,3-3*j
                    k = (k&~((3<<8)|(3<<14)|36)) | (a<<8) | (b<<14) | ((c&1)<<2) | ((c>>1)<<5)
                if k&BLOCK_MASK not in used and min(3,(abs(tilt(k))-15)//15)==(j+2*(i%2))%4:
                    break
            used.add(k&BLOCK_MASK)
            water = WATERS[1+index%3] if i%2 else WATERS[0]
            for m,path in enumerate(MOVING):
                tasks.append([k+m*(61<<22),path,193 if m>=2 else 0,
                              VARIED[m] if i%2 else path,list(water),None])
        parts[part] = tasks
    return dict(version=1,seed=seed,excluded=sorted(excluded),parts=parts)


def validate_manifest(data):
    if data.get('version')!=1 or set(data['parts'])!=set(SPLITS):
        raise ValueError('Unknown decision panel')
    used = set(data['excluded'])
    for part,count in SPLITS.items():
        tasks = data['parts'][part]
        if len(tasks)!=4*count:
            raise ValueError('Incomplete decision panel')
        for j in range(0,len(tasks),4):
            base = tasks[j][0]
            family = base&BLOCK_MASK
            if family in used:
                raise ValueError('Repeated or reserved block')
            used.add(family)
            for i,path in enumerate(MOVING):
                t = tasks[j+i]
                if t[:4]!=[base+i*(61<<22),path,193 if i>=2 else 0,VARIED[i] if j%8 else path] or t[4:]!=tasks[j][4:]:
                    raise ValueError('Changed motion block')


def configure(spec,manifest,part,rule):
    data = json.loads(manifest.read_text())
    validate_manifest(data)
    if part not in SPLITS or (rule is not None)!=(part in ('compare','validate')):
        raise ValueError('A locked rule is required only for comparison or validation')
    if spec['rotation_repeats']!=SPLITS[part] or spec['rotation_ticks']!=335:
        raise ValueError('Mismatched split or duration')
    spec.update(decision_part=part,decision_manifest=digest(manifest),tasks=data['parts'][part])
    if rule is not None:
        model = json.loads(rule.read_text())
        if model['manifest']!=spec['decision_manifest'] or model['parent']!=spec['steering_hash']:
            raise ValueError('Mismatched decision rule or parent')
        trained = {t[0]&BLOCK_MASK for split in ('collect-a','collect-b') for t in data['parts'][split]}
        if set(model.get('training_blocks',[]))!=trained or model.get('kind') not in ('margin','ridge'):
            raise ValueError('Unverified training split or rule')
        if (part=='validate')!=('candidate' in model):
            raise ValueError('Only a candidate selected on the comparison panel can use reserved trials')
        spec.update(decision_rule=model,decision_hash=digest(rule))


def design(spec):
    part = spec['decision_part']
    if part=='compare':
        names = 'LCNGKJ'
        # Counterbalance first and last positions. Reverse each paired order.
        order = []
        for i in range(8):
            shift = (i*5)%len(names)
            item = names[shift:]+names[:shift]
            order.extend([item,item[::-1]])
    else:
        names = 'CN' if part.startswith('collect-') else 'L'+spec['decision_rule']['candidate']
        if names[1] not in OPTIONS:
            raise ValueError('Invalid candidate')
        order = [names,names[::-1],names[::-1],names]+[names[::-1],names,names,names[::-1]]
    arms = {}
    for a in names:
        arms[a] = dict(memory=True,planner=True,swept=a!='L',steer=a!='L')
        if a in OPTIONS:
            arms[a].update(feedback=True,decision=a in 'GJ',sector=a in 'KJ')
    return order,arms


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('output',type=Path)
    cli.add_argument('--seed',type=int,default=221001)
    cli.add_argument('--local',type=Path,default=Path('Local'))
    args = cli.parse_args()
    data = make_manifest(previous(args.local),args.seed)
    validate_manifest(data)
    with args.output.open('x') as f:
        json.dump(data,f,indent=2)
    print('Excluded',len(data['excluded']),'prior blocks',digest(args.output))
