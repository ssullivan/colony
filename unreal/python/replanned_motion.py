"""Predict deviations from proposed motor paths under repeated replanning."""
import argparse
import copy
import json
from collections import deque
from pathlib import Path
import numpy as np
import torch
from torch import nn
from joint_intercept import KNOTS


class Trace:
    def __init__(self):
        self.past = deque(maxlen=21)

    def push(self,body,p):
        # Use the previous decisions, never the goal chosen later this step.
        pos = np.array(body)
        self.past.append((pos,None))
        if len(self.past)<11:
            return None
        rows = []
        for i in (1,5,10,15,20):
            prev,goal = self.past[max(0,len(self.past)-1-i)]
            rows.extend((pos-prev,np.zeros(3) if goal is None else goal-pos))
        return np.concatenate((*rows,np.asarray(p.get('velocity',[0.,0.,0.])),
                               [p.get('age',0.),p.get('confidence',0.)])).astype('f')

    def finish(self,p):
        if 'contact_tick' in p:
            self.past[-1] = self.past[-1][0],np.array(p['goal'])


class Replan(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(95,96),nn.SiLU(),nn.Linear(96,64),
                                 nn.SiLU(),nn.Linear(64,30))
        nn.init.zeros_(self.net[-1].weight)
        nn.init.zeros_(self.net[-1].bias)
        self.register_buffer('limit',torch.arange(1,11).view(1,10,1)*.25)

    def forward(self,x):
        return self.net(x).view(-1,10,3).tanh()*self.limit


def inputs(context,body,target,fish):
    x = np.empty((len(fish),95),np.float32)
    x[:,:35] = context
    x[:,35:65] = (target-body).reshape(30)
    x[:,65:] = (fish-body).reshape(-1,30)
    return torch.from_numpy(x)


@torch.no_grad()
def adjust(model,context,body,target,fish):
    knots = model(inputs(context,body,target[KNOTS-1],fish[:,KNOTS-1])).numpy()
    start = np.zeros_like(knots)
    start[:,1:] = knots[:,:-1]
    f = np.arange(1,6,dtype=np.float32)[None,None,:,None]/5.
    correction = start[:,:,None]+(knots-start)[:,:,None]*f
    # Preserve some path separation for proposals absent from the training log.
    return fish+.8*correction.reshape(fish.shape)


def examples(rows,truth):
    trace = Trace()
    for i,r in enumerate(rows):
        p = r['prediction']
        body = np.asarray(r['viewpoint']['body'])
        ctx = trace.push(body,p)
        trace.finish(p)
        if ctx is None or 'contact_tick' not in p or i+5>len(rows):
            continue
        raw = np.asarray(p.get('proposal_knots',p['fish_knots']))
        x = inputs(ctx,body,np.asarray(p['target_knots']),raw[None])[0]
        actual = truth[np.minimum(i+KNOTS,len(rows)),0]-truth[i,0]
        yield x,actual-(raw-body),i+KNOTS<=len(rows),i


def restore(file):
    state = torch.load(file,map_location='cpu',weights_only=True)
    net = Replan()
    net.load_state_dict(state['weights'])
    return net.eval(),state['meta']


def train(out,roots):
    from train_physical_intercept import read_trial,episode
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(521)
    torch.set_num_threads(2)
    sets = [[],[]]
    seeds,held = set(),[]
    base = None
    for root in roots:
        spec,table,events,log = read_trial(root)
        hashes = {k:spec[k] for k in ('source','contact','dynamics')}
        if base is not None and hashes!=base:
            raise ValueError('Different pilot or planner')
        base = hashes
        arms = ('baseline','timing') if spec.get('timing') else ('D','memory')
        if spec.get('replan'):
            arms = ('timing','replan')
        for j,(seed,path,shape) in enumerate(spec['tasks']):
            if seed in seeds:
                raise ValueError('Repeated seed')
            seeds.add(seed)
            val = j in (1,2,5,6,9,21,26)
            if val:
                held.append(seed)
            for arm in arms:
                rows,truth,hit,_ = episode(root,seed,shape,arm,table,events,log)
                sets[val].extend(examples(rows[:hit],truth))
    def pack(data):
        x,y,w,_ = zip(*data)
        return torch.stack(x),torch.tensor(np.stack(y),dtype=torch.float32),torch.tensor(np.stack(w))
    fit,val = map(pack,sets)
    model = Replan()
    opt = torch.optim.AdamW(model.parameters(),lr=.002)
    def score(x,y,w,blend):
        return ((model(x)*blend-y).norm(dim=-1)*w).sum()/w.sum()
    with torch.no_grad():
        best = initial = float(score(*val,.8))
    weights,step = copy.deepcopy(model.state_dict()),0
    for epoch in range(40):
        for idx in torch.randperm(len(fit[0])).split(256):
            opt.zero_grad()
            loss = score(*(a[idx] for a in fit),1.)
            loss.backward()
            opt.step()
        with torch.no_grad():
            err = float(score(*val,.8))
            if err<best:
                best,step,weights = err,epoch+1,copy.deepcopy(model.state_dict())
    meta = dict(base=base,seeds=sorted(seeds),validation=held,epoch=step,initial=initial,
                error=best,train=len(sets[0]),val=len(sets[1]))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(step,initial,best,len(sets[0]),len(sets[1]))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('roots',type=Path,nargs='+')
    train(**vars(parser.parse_args()))
