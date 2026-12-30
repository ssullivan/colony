"""Fit a shared action scorer to measured within-exposure differences."""
import argparse
from copy import deepcopy
from collections import Counter
import itertools
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

import advantage_panel
import window_panel
from decision_panel import digest
from launch_advantage import (FEATURES,HIDDEN,MEMBERS,advantages,features,
                              finalists,optics,rank,validate)
from window_audit import observe,rows

ARMS = {0:'A',2:'W',4:'F'}


def label(trial):
    """Two auxiliary heads supply dense supervision. Only hit gain chooses the action."""
    return [trial['hit'],trial['touched'],
            float(np.exp(-.5*(trial['error']/25.71)**2)) if trial['touched'] else 0.]


def matched(root,g):
    # Only use the nominal launch observation for every alternative. No
    # post-intervention trace, shape label, path ID or outcome is a feature.
    a = g['A']
    case = dict(seed=a['seed'],block=a['block'],path=a['path'],ring=a['ring'],
                targets={arm:label(t) for arm,t in g.items()},options=[],event=None)
    if not a['visible'] or a['reason']!='observe':
        return case
    event = deepcopy(a['event'])
    p = rows(root,a['seed'],'A')[a['decision']]['prediction']
    t = p['feedback_input']
    if (t['phase']!='launch' or t['tick']!=a['decision'] or any(
            p['feedback'][k]!=v for k,v in event['preview']['forecast'].items())):
        raise ValueError('Prelaunch trace did not reproduce the steering estimate')
    event['preview']['optics'] = optics(t)
    for i in finalists(event['options']):
        o = event['options'][i]
        arm = ARMS[o['drive']]
        sample = g[arm]
        if (sample.get('decision')!=a['decision'] or not sample['visible'] or
                (arm!='A' and sample['reason']!='matched action') or
                any(sample['option'][k]!=v for k,v in o.items())):
            raise ValueError(f'Unmatched intervention {a["seed"]} {arm}')
        case['options'].append(dict(arm=arm,x=features(event,o),y=label(sample),delay=o['delay']))
    case['event'] = event
    return case


def collect(manifest,roots):
    cases,parents,checks,origins = [],set(),[],set()
    source = json.loads(manifest.read_text())
    for root in roots:
        spec,samples,counts = observe(root,True)
        part = spec['window_part']
        if (part in origins or part not in source['parts'] or
                spec['decision_manifest']!=digest(manifest) or
                spec['tasks']!=source['parts'][part] or set(spec['arms'])!=set('AWF')):
            raise ValueError('Mismatched development data')
        origins.add(part)
        parents.add(spec['steering_hash'])
        checks.extend(counts)
        for seed,*_ in spec['tasks']:
            g = {s['arm']:s for s in samples if s['seed']==seed}
            cases.append(matched(root,g))
        print(part,len(counts),'matched histories',sum(counts),'exposure pairs',flush=True)
    if len(parents)!=1:
        raise ValueError('Changed parent controller')
    return dict(cases=cases,parent=parents.pop(),parts=sorted(origins),
                matched=len(checks),exposures=sum(checks),manifest=digest(manifest))


def pairs(cases):
    x,labels,indices = [],[],[]
    for case in cases:
        options = case['options']
        for i,j in itertools.combinations(range(len(options)),2):
            indices.append([len(x)+i,len(x)+j])
        for opt in options:
            x.append(opt['x'])
            labels.append(opt['y'])
    left,right = np.array(indices).T
    y = np.array(labels)
    return np.array(x),left,right,y[right]-y[left]


def fit(cases,resume=None,extra=(),kind=None):
    x,left,right,y = pairs(cases)
    mean,scale = x.mean(0),np.maximum(.01,x.std(0))
    names = FEATURES+list(extra)
    if resume:
        inherited = len(resume['features'])
        if names[:inherited]!=resume['features']:
            raise ValueError('Feature mismatch')
        validate(resume,extra=resume['features'][len(FEATURES):])
        mean[:inherited] = resume['mean']
        scale[:inherited] = resume['scale']
    z = torch.tensor(((x-mean)/scale).clip(-3.,3.),dtype=torch.float64)
    left,right = torch.tensor(left),torch.tensor(right)
    target = torch.tensor(y,dtype=z.dtype)
    weights = torch.tensor([1.,.12,.18],dtype=z.dtype)
    nets = []
    for member in range(MEMBERS):
        torch.manual_seed(1941+member)
        net = nn.Sequential(nn.Linear(len(names),HIDDEN),nn.Tanh(),
                            nn.Linear(HIDDEN,3,bias=False)).double()
        if resume:
            # Isolate motor adaptation. Only connections from the new
            # predictors may change. The zero initialization reproduces the parent.
            first,bias,head = resume['nets'][member]
            net.requires_grad_(False)
            net[0].weight.zero_()
            net[0].weight[:,:inherited] = torch.as_tensor(first,dtype=z.dtype)
            net[0].bias.copy_(torch.as_tensor(bias,dtype=z.dtype))
            net[2].weight.copy_(torch.as_tensor(head,dtype=z.dtype))
            net[0].weight.requires_grad_(True)
            optimizer = torch.optim.Adam([net[0].weight],lr=.007)
        else:
            optimizer = torch.optim.AdamW(net.parameters(),lr=.012,weight_decay=.025)
        for _ in range(32 if resume else 55):
            optimizer.zero_grad()
            scores = net(z)
            delta = scores[right]-scores[left]
            loss = ((delta-target).square()*weights).sum(1).mean()
            loss = loss+.0025*sum(w.square().sum() for w in net.parameters())
            loss.backward()
            if resume:
                net[0].weight.grad[:,:inherited] = 0.
            optimizer.step()
        packed = [v.detach().tolist() for v in net.parameters()]
        nets.append(packed)
        # Verify serialized inference against the training implementation.
        replay = advantages(dict(mean=mean,scale=scale,nets=[packed]),x)[0]
        np.testing.assert_allclose(replay[right.numpy()]-replay[left.numpy()],
            (net(z)[right]-net(z)[left]).detach().numpy(),atol=1.e-10,rtol=0.)
    model = dict(kind=kind or ('motor-choice-v1' if resume else 'paired-launch-v1'),features=names,mean=mean.tolist(),scale=scale.tolist(),
                 nets=nets,max_delay={str(k):max((o['delay'] for c in cases for o in c['options']
                                      if o['arm']==arm),default=0) for k,arm in ARMS.items() if k})
    validate(model,extra=extra,kind=kind)
    return model


def heldout(cases):
    # Interleave ordinary and changed water in each of four whole-block folds.
    blocks = list(dict.fromkeys(c['block'] for c in cases))
    detail = []
    for fold in range(4):
        held = {b for i,b in enumerate(blocks) if i//2%4==fold}
        model = fit([c for c in cases if c['block'] not in held])
        for case in cases:
            if case['block'] not in held:
                continue
            e = deepcopy(case['event'])
            j = rank(e,model) if e else 0
            action = ARMS[e['options'][j]['drive']] if j else 'A'
            outcomes = case['targets']
            detail.append(dict(seed=case['seed'],fold=fold,path=case['path'],ring=case['ring'],
                               action=action,hit=outcomes[action][0],base=outcomes['A'][0],
                               attainable=max(v[0] for v in outcomes.values()),
                               all_hits={k:v[0] for k,v in outcomes.items()}))
    def score(rows):
        return dict(n=len(rows),marks=sum(r['hit'] for r in rows),base=sum(r['base'] for r in rows),
                    gains=sum(r['hit']>r['base'] for r in rows),losses=sum(r['hit']<r['base'] for r in rows),
                    choices=Counter(r['action'] for r in rows),ceiling=sum(r['attainable'] for r in rows),
                    assigned={a:sum(r['all_hits'][a] for r in rows) for a in 'AWF'})
    return dict(all=score(detail),torus=score([r for r in detail if r['ring']]),
                vertical=score([r for r in detail if r['path']=='spinRingV']),detail=detail)


def train(old,new,manifest,dest):
    panel = json.loads(manifest.read_text())
    advantage_panel.check(panel)
    if (old['manifest']!=panel['parent'] or new['manifest']!=digest(manifest)
            or old['parent']!=new['parent'] or set(old['parts'])!=set(window_panel.TRAIN)
            or set(new['parts'])!=set(advantage_panel.COLLECT)):
        raise ValueError('Use both fresh groups and the four previous training groups')
    cases = old['cases']+new['cases']
    blocks = sorted({r['block'] for r in cases})
    if (len({c['seed'] for c in cases})!=88 or len(blocks)!=40 or
            set(blocks)&advantage_panel.validate_tasks('adv-test',panel['parts']['adv-test'])):
        raise ValueError('Training block count or split mismatch')
    result = heldout(cases)
    model = fit(cases)
    model.update(parent=old['parent'],manifest=digest(manifest),blocks=blocks)
    y = pairs(cases)[3]
    result.update(pairs=len(y),discordant=int(np.count_nonzero(y[:,0])),
                  histories=old['matched']+new['matched'],exposures=old['exposures']+new['exposures'])
    dest.mkdir(parents=True,exist_ok=False)
    for f,d in [('model',model),('report',result)]:
        (dest/(f+'.json')).write_text(json.dumps(d,indent=2,allow_nan=False))
    print('Outer holdouts',result['all'],result['vertical'],flush=True)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('panel',type=Path)
    cli.add_argument('dest',type=Path)
    cli.add_argument('roots',type=Path,nargs='+')
    cli.add_argument('--prior',type=Path)
    args = cli.parse_args()
    torch.set_num_threads(1)
    data = collect(args.panel,args.roots)
    if args.prior:
        train(json.loads(args.prior.read_text()),data,args.panel,args.dest)
    else:
        with args.dest.open('x') as f:
            json.dump(data,f,allow_nan=False)
