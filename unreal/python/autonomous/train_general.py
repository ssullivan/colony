"""Ablate broader period sampling separately from the crossing-aware drive."""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F
from .adaptation import Correction, TIME
from .benchmark import fingerprint
from .rotation_split import BASE, excluded, sample_periods
from .spin_trial import CLOCK, TURN, STUDENT
from .steering import VisualSteering
from .timing import load_timing
from .train_timing import approaches

# Seven up and right offsets, lateral velocity, gyro, closing velocity,
# forecast confidence and track validity. Time grid ends at three seconds.
EXTRA = 21


def expand(drive):
    head = deepcopy(drive)
    layer = nn.Linear(head[0].in_features+EXTRA,head[0].out_features)
    with torch.no_grad():
        layer.weight.zero_()
        layer.weight[:,:-EXTRA] = head[0].weight
        layer.bias.copy_(head[0].bias)
    head[0] = layer
    return head


def broad(n, sampler=sample_periods):
    period = sampler(n)
    phase = math.tau*torch.rand(n,1)
    omega = math.tau/period
    feedback, target = approaches(n,phase,omega)
    predicted = omega*(1+.06*torch.randn_like(omega))
    curve = (phase+.08*torch.randn_like(phase)+predicted*torch.tensor(TIME).float()).cos()
    return torch.cat((curve,feedback),1), target


def crossing(n, sampler=sample_periods):
    """Short rollouts for training only. Choose the earliest surface crossing
    for each speed. A later, better aligned intersection cannot earn credit.
    """
    period = sampler(n)
    phase = math.tau*torch.rand(n,1)
    omega = math.tau/period
    direction = F.normalize(torch.randn(n,2),dim=1)
    amp = (.4+.36*torch.rand(n,1))*(torch.rand(n,1)>.2)
    cycle = math.tau/(5.3+2.5*torch.rand(n,1))
    start = math.tau*torch.rand(n,1)
    gap = .07+2.55*torch.rand(n,1)
    speed = .15+1.25*torch.rand(n,1)
    lateral = .28*torch.randn(n,2)
    gyro = .22*torch.randn(n,2)
    heading = (.35*lateral+.1*gyro).clamp(-.55,.55)
    closing = speed*(1-.5*heading.square().sum(1,keepdim=True))
    here = (.09+.10*gap)*torch.randn(n,2)
    def path(t):
        return here[:,:,None]+direction[:,:,None]*(amp*((start+cycle*t).sin()-start.sin()))[:,None,:]
    horizon = torch.arange(7)*.5
    offsets = path(horizon)+torch.randn(n,2,7)*(.014+.035*horizon)
    valid = (torch.rand(n,1)>.08).float()
    confidence = torch.rand(n,1)
    sigma = .025+.20*(1-confidence)
    curve = (phase+sigma*torch.randn(n,1)+omega*(1+sigma*.5*torch.randn(n,1))*torch.tensor(TIME).float()).cos()
    feedback = torch.cat([gap,speed,torch.rand(n,1)*1.9-.3],1)
    extra = torch.cat([offsets.flatten(1)*valid,lateral,gyro,closing,confidence,valid],1)
    # Lateral pursuit with limited acceleration and actuator delay. The nose
    # moves toward the extrapolated center while forward speed loses a
    # fraction of travel to turning. Use 50 ms steps for the hull sweep.
    dt = .05
    t = torch.arange(1,61)*dt
    centers = path(t)
    requests = torch.linspace(.16,1.32,25)[None,:,None]
    lag = .12+.18*torch.rand(n,1,1)
    drag = .90+.1*torch.rand(n,1,1)
    travel = drag*requests*t+(closing[:,:,None]-drag*requests)*lag*(1-(-t/lag).exp())
    v = lateral[:,:,None]
    start_nose = .15*heading[:,:,None]
    # Approximate lateral tracking with a damped response, matched to
    # ordinary pursuit. A slow decision leaves less authority to turn.
    response = (1.7+requests*1.7)
    tau = (t-lag).clamp_min(0)
    ease = 1-(1+response*tau)*(-response*tau).exp()
    unturned = start_nose+v*(.35*(1-(-t/.35).exp()))
    lead = centers + torch.gradient(centers,spacing=dt,dim=2)[0]*.10
    delta = unturned[:,None,:,:]+ease[:,:,None,:]*(lead-unturned)[:,None,:,:]-centers[:,None,:,:]
    forward = travel-gap[:,:,None]-.425
    dist2 = forward.square()+delta.square().sum(2)
    inside = dist2<=.425**2
    first = inside.long().argmax(2,keepdim=True)
    normal = torch.cat((forward[:,:,None,:],delta),2).gather(3,first[:,:,None,:].expand(-1,-1,3,1)).squeeze(3)
    normal = F.normalize(normal,dim=2)
    arrival = (first.squeeze(2)+1)*dt
    theta = phase+omega*arrival
    axis = F.normalize(torch.randn(n,2),dim=1)
    mark = torch.cat((-theta.cos()[:,:,None],theta.sin()[:,:,None]*axis[:,None,:]),2)
    score = (mark*normal).sum(2)-.035*arrival-.015*(requests.squeeze(2)-speed).square()
    score = score.masked_fill(~inside.any(2),-10)
    eligible = inside.any((1,2))
    target = requests.flatten()[score.argmax(1)]
    return torch.cat((curve,feedback,extra),1), target, eligible


def train(out,steps=900,seed=7311):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    out.mkdir(parents=True,exist_ok=False)
    clock = load_timing(CLOCK, VisualSteering(TURN,STUDENT))
    base = Correction(clock,False,BASE).drive
    scores = {}
    for name in ['broad','motion']:
        motion = name=='motion'
        model = (expand(base) if motion else deepcopy(base)).requires_grad_(True)
        optimizer = torch.optim.AdamW(model.parameters(),lr=.00065)
        for step in range(steps+1):
            if motion:
                x,y,ok = crossing(64 if step<steps else 512)
                x,y = x[ok],y[ok]
            else:
                x,y = broad(256 if step<steps else 4096)
            original = base(x[:,:32]).flatten()
            pred = model(x).flatten()
            if step==steps:
                scores[name] = dict(original=float((original-y).abs().mean()),
                                    trained=float((pred.detach()-y).abs().mean()))
                break
            loss = F.smooth_l1_loss(pred,y,beta=.1)+.2*F.mse_loss(pred,original)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
        payload = json.loads(BASE.read_text())
        key = 'crossing_drive' if motion else 'drive'
        payload[key] = {k:v.tolist() for k,v in model.state_dict().items()}
        payload['general'] = dict(parent=fingerprint(BASE),seed=seed,steps=steps,kind=name,
                                  reserved=sorted(excluded()),speed_mae=scores[name])
        (out/(name+'.json')).write_text(json.dumps(payload))
        print(name,scores[name],flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--steps',type=int,default=900)
    train(**vars(parser.parse_args()))
