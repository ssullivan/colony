"""Separate comparison with deliberate synthetic exposure outside 2–10 s."""
import argparse
import json
from pathlib import Path
import torch
from torch.nn import functional as F
from .general_control import General
from .outer_split import MOTION,fingerprint
from .spin_trial import CLOCK,TURN,STUDENT,VisualSteering,load_timing
from .train_general import broad,crossing
from .rotation_split import sample_periods


def periods(n):
    u=torch.rand(n,1)
    return torch.where(u<.25,1.5+.5*torch.rand_like(u),
                       torch.where(u<.5,10+2.5*torch.rand_like(u),sample_periods(n)))


def train(out,steps=400,seed=37100):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    clock=load_timing(CLOCK,VisualSteering(TURN,STUDENT))
    model=General(clock,'combined',MOTION)
    old=General(clock,'combined',MOTION)
    payload=json.loads(MOTION.read_text())
    scores={}
    for name in ('drive','crossing_drive'):
        layer=model.drive if name=='drive' else model.crossing
        prior=old.drive if name=='drive' else old.crossing
        layer.requires_grad_(True)
        opt=torch.optim.AdamW(layer.parameters(),lr=.0003)
        for step in range(steps+1):
            if name=='drive':
                x,y=broad(2048 if step==steps else 256,periods)
            else:
                x,y,ok=crossing(512 if step==steps else 64,periods)
                x,y=x[ok],y[ok]
            pred=layer(x).flatten()
            target=prior(x).flatten()
            if step==steps:
                scores[name]=dict(original=float((target-y).abs().mean()),
                                  widened=float((pred.detach()-y).abs().mean()))
                break
            loss=F.smooth_l1_loss(pred,y,beta=.1)+.25*F.mse_loss(pred,target)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        payload[name]={k:v.tolist() for k,v in layer.state_dict().items()}
    payload['expanded']=dict(parent=fingerprint(MOTION),training_seconds=[1.5,12.5],
                             tested_support='stress only',steps=steps,seed=seed,synthetic_mae=scores)
    with out.open('x') as stream:
        json.dump(payload,stream)
    print(scores)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    train(**vars(p.parse_args()))
