"""Optimize speed against a distribution of first contacts with a moving cube."""
import argparse
from pathlib import Path

import torch

from .face_speed import load_speed
from .paint import RADIUS
from .policy import DT


def contact_cost(radius, lateral, theta, side, margin):
    """Point relative to the rotating face, with a soft first-entry event."""
    normal = radius*theta.cos()-lateral*theta.sin()
    tangent = radius*theta.sin()+lateral*theta.cos()
    distance = torch.maximum(normal.abs(),side*tangent.abs())-RADIUS-margin
    enter = torch.sigmoid(-distance/.009)
    survival = torch.cumprod(1-enter,dim=-1)
    first = enter*torch.cat([torch.ones_like(enter[:,:1]),survival[:,:-1]],dim=-1)
    alignment = normal/torch.hypot(radius,lateral).clamp_min(.001)
    error = (1-alignment).clamp_min(0.)
    # Retain a gradient for misses well outside the painted sector.
    penalty = error + .3*torch.sigmoid((error-.099)/.025)
    return (first*penalty).sum(-1)+survival[:,-1]*(1+distance[:,-1].relu())


def rollout(model,n):
    device = next(model.parameters()).device
    def uniform(a,b):
        return a+(b-a)*torch.rand(n,device=device)
    rate = uniform(5.2,7.6)
    side = uniform(0.,torch.pi/4).cos()
    lag = uniform(.15,.29)
    gain = uniform(.9,1.05)
    v = uniform(.35,1.05)
    gap = uniform(.95,1.56)
    bias = uniform(-.02,.08)
    previous = v
    coast = -lag*torch.expm1(-DT/lag)
    history = [gap]
    effort = 0.
    for step in range(26,-4,-1):
        eta = torch.full_like(v,max(step,0)*DT)
        u = model(gap+bias,eta,v,rate,side)
        gap = gap-DT*u*gain-coast*(v-u*gain)
        v = v+(u*gain-v)*(coast/lag)
        history.append(gap)
        effort = effort+.0004*(u-previous).square()
        previous = u
    # Evaluate three physics ticks per motor command. Positive lateral
    # offsets follow paint travel. The policy never sees the sampled offsets.
    path = torch.stack(history,dim=1)
    radius = torch.nn.functional.interpolate(path[:,None],size=91,mode='linear',
                                              align_corners=True)[:,0]+RADIUS
    time = torch.arange(78,-13,-1,device=device)*(DT/3)
    theta = rate[:,None]*time+uniform(-.085,.085)[:,None]
    lateral = uniform(-.05,.22)[:,None]+uniform(-.22,.22)[:,None]*time
    cost = contact_cost(radius,lateral,theta,side[:,None],uniform(.015,.06)[:,None])
    return (cost+effort+.5*path[:,26].square()+.05*(1.34-v).relu().square()).mean()


def train(start,out,device,steps):
    if out.exists() or steps<1:
        raise ValueError('Use a new output and positive training steps')
    torch.manual_seed(32911)
    model = load_speed(start,swept=True).to(device).train().requires_grad_(True)
    opt = torch.optim.AdamW(model.parameters(),lr=.002)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps)
    hardware = torch.cuda.get_device_name() if device=='cuda' else 'CPU'
    print(hardware,flush=True)
    for i in range(steps):
        loss = rollout(model,4096)
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        schedule.step()
        if i%100==0 or i==steps-1:
            print(i+1,float(loss.detach()),flush=True)
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=model.cpu().state_dict(),dt=DT,radius=RADIUS,steps=steps,
                    swept=True,first_touch=True,hardware=hardware,parent=model.sha256),out)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('start',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    parser.add_argument('--steps',type=int,default=700)
    train(**vars(parser.parse_args()))
