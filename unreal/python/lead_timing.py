"""Residual motion prediction from causal binocular tracks and odometry."""
import argparse
import copy
import hashlib
import json
from collections import deque
from pathlib import Path
import numpy as np
import torch
from torch import nn
from joint_intercept import KNOTS,History

ORIGIN = np.array([6.8,0.,0.])


class Window:
    def __init__(self):
        self.rows = deque(maxlen=41)

    def push(self,p,body):
        if 'position' not in p or p['age']>1.2:
            self.rows.clear()
            return
        self.rows.append(np.r_[np.asarray(p['position'])-ORIGIN,p['velocity'],body,p['age']])
        if len(self.rows)<11:
            return
        z = np.array([self.rows[max(0,len(self.rows)-1-i)] for i in range(0,41,5)])
        # Velocities are already compensated for ego motion. Difference over
        # half a second to limit amplification of stereo jitter.
        accel = ((z[:-2,3:6]-z[2:,3:6])*2).clip(-3.,3.)
        relative = z[0,:3]+ORIGIN-z[0,6:9]
        vrel = z[0,3:6]-2*(z[0,6:9]-z[2,6:9])
        return np.concatenate((z[:,:6].flatten(),accel.flatten(),relative,vrel,z[:,9])).astype('f')


class Lead(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(90,96),nn.SiLU(),nn.Linear(96,64),
                                 nn.SiLU(),nn.Linear(64,30))
        nn.init.zeros_(self.net[-1].weight)
        nn.init.zeros_(self.net[-1].bias)

    def forward(self,z):
        return self.net(z).view(-1,10,3).tanh()*1.2


def encounter(delta,radius,ring):
    # Closest point between consecutive 50 ms samples in relative coordinates.
    # The torus metric follows axial distance and offset from the rim.
    if ring:
        delta = torch.stack((delta[...,0],delta[...,1:].norm(dim=-1)-.78*radius),-1)
    step = torch.diff(delta,dim=1,append=delta[:,-1:])
    phase = (-(delta*step).sum(-1)/step.square().sum(-1).clamp_min(1.e-9)).clamp(0,1)
    miss = (delta+phase[...,None]*step).norm(dim=-1)
    # Also prefer opportunities robust to one command of timing error.
    spread = step.norm(dim=-1)
    spread[:,-1] = spread[:,-2]
    return miss+.25*spread,phase


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def restore(path,contact):
    state = torch.load(path,map_location='cpu',weights_only=True)
    if state['meta']['contact']!=digest(contact):
        raise ValueError('Contact checkpoint mismatch')
    model = Lead()
    model.load_state_dict(state['weights'])
    return model.eval(),state['meta']


def train(out,contact,roots):
    from physical_intercept import load_contact
    from train_physical_intercept import read_trial,episode
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(2)
    torch.manual_seed(775)
    base = load_contact(contact)[0].net
    data = [[],[]]
    seeds,held = set(),[]
    for root in roots:
        spec,table,events,log = read_trial(root)
        if spec['contact']!=digest(contact):
            raise ValueError('Unexpected planner')
        for j,(seed,path,shape) in enumerate(spec['tasks']):
            if seed in seeds:
                raise ValueError('Repeated case')
            seeds.add(seed)
            valid = j in (1,2,5,6,9,21,26)
            if valid:
                held.append(seed)
            arms = ('D','memory') if spec.get('memory') else ('A','B','C','D')
            if spec.get('timing'):
                arms = ('baseline','timing')
            if spec.get('replan'):
                arms = ('timing','replan')
            for arm in arms:
                rows,truth,hit,_ = episode(root,seed,shape,arm,table,events,log)
                end = hit or len(rows)
                history,window = History(),Window()
                for i,r in enumerate(rows[:end]):
                    p = r['prediction']
                    body = np.asarray(r['viewpoint']['body'])
                    z = window.push(p,body)
                    x = history.push(p)
                    if z is None or x is None or 'observation' not in p or i+5>end:
                        continue
                    ticks = np.minimum(i+KNOTS,end)
                    target = truth[ticks,1]-truth[i,0]+body-ORIGIN
                    gap = np.linalg.norm(truth[ticks,1]-truth[ticks,0],axis=1)
                    weights = (i+KNOTS<=end)*(1.+3.*(gap<1.2))
                    data[valid].append((x,z,target,weights))
    def pack(rows):
        x,z,y,w = [torch.tensor(np.stack(a),dtype=torch.float32) for a in zip(*rows)]
        with torch.no_grad():
            return z,y-base(x),w
    fit,test = map(pack,data)
    model = Lead()
    opt = torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=.01)
    def loss(z,y,w):
        d = (model(z)-y).norm(dim=-1)
        return (d*w).sum()/w.sum()
    with torch.no_grad():
        best = initial = float(loss(*test))
    weights = copy.deepcopy(model.state_dict())
    step = 0
    for epoch in range(36):
        for ids in torch.randperm(len(fit[0])).split(256):
            opt.zero_grad()
            value = loss(*(a[ids] for a in fit))
            value.backward()
            opt.step()
        with torch.no_grad():
            score = float(loss(*test))
            if score<best:
                best,weights,step = score,copy.deepcopy(model.state_dict()),epoch+1
    meta = dict(epoch=step,initial=initial,error=best,train=len(data[0]),val=len(data[1]),
                contact=digest(contact),seeds=sorted(seeds),validation=held)
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(step,initial,best,len(data[0]),len(data[1]))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('contact',type=Path)
    p.add_argument('roots',nargs='+',type=Path)
    train(**vars(p.parse_args()))
