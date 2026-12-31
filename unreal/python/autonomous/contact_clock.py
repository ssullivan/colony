"""Estimate time to first contact when a recurrent prediction crosses a threshold."""
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

from .policy import DT
from .swim_memory import load,partition


def features(x,eta):
    """Use only the prefix up to and including the decision."""
    last = x[-1]
    short = x[-6:]
    gap = last[4]
    span = max(1,len(short)-1)*DT
    closing = (short[0,4]-gap)/span
    return torch.stack((eta,gap,closing,last[80],short[:,80].mean(),
                        gap-closing*eta,last[55],last[56],last[57],
                        last[60].clamp(0.,2.),last[20],last[21],
                        last[63].abs(),last[71:73].norm(),last[:2].norm(),
                        (last[5:19]-short[0,5:19]).norm()))


def history_features(x,eta):
    """One second of recent state. Shift the current ETA back at the same cadence."""
    rows = [features(x[:len(x)-lag],eta+lag*DT)
            for lag in reversed(range(min(20,len(x))))]
    return torch.stack([rows[0]]*(20-len(rows))+rows)


class TemporalClock(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru = nn.GRU(16,32,batch_first=True)
        self.head = nn.Sequential(nn.Linear(32,16),nn.SiLU(),nn.Dropout(.1),nn.Linear(16,1))

    def forward(self,x):
        return self.head(self.gru(x)[1][0])


def network(temporal=False):
    if temporal:
        return TemporalClock()
    return nn.Sequential(nn.Linear(16,32),nn.SiLU(),nn.Dropout(.1),
                         nn.Linear(32,16),nn.SiLU(),nn.Linear(16,1))


@torch.no_grad()
def examples(rows,model,horizon=1.,temporal=False):
    inputs,targets = [],[]
    for row in rows:
        x = row['x'].float()
        eta = model(x[None])[1][0,:,2].expm1().clamp(0.,10.)
        candidates = (eta<=horizon).nonzero()
        if not len(candidates) or row['y'][-1,6]<0:
            continue
        i = int(candidates[0])
        encode = history_features if temporal else features
        inputs.append(encode(x[:i+1],eta[i]))
        # Original episodes have contact in the last decision interval.
        # Use its midpoint for training. Evaluation uses the physics clock.
        targets.append((len(x)-i-.5)*DT)
    return torch.stack(inputs),torch.tensor(targets)


def train(source,checkpoint,out,device,horizon=1.,temporal=False):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    model = load(checkpoint,True)
    rows,_ = partition(torch.load(source,weights_only=True,map_location='cpu'))
    x,t = examples(rows,model,horizon,temporal)
    print(len(rows),'training swims,',len(x),'with a decision',flush=True)
    samples = x.reshape(-1,16)
    mean,scale = samples.mean(0),samples.std(0).clamp_min(.01)
    z = ((x-mean)/scale).clamp(-4.,4.).to(device)
    offset = (t-(x[:,-1,0] if temporal else x[:,0])).to(device)
    states = []
    for seed in range(5):
        torch.manual_seed(6483+seed)
        net = network(temporal).to(device)
        opt = torch.optim.AdamW(net.parameters(),lr=.006,weight_decay=.02)
        for step in range(300):
            loss = F.smooth_l1_loss(net(z).flatten(),offset,beta=.055)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        states.append(net.cpu().state_dict())
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(models=states,mean=mean,scale=scale,dt=DT,parent=model.sha256,horizon=horizon,temporal=temporal,
                    starts=sorted({r['seed']%(61<<22) for r in rows})),out)


def restore(path,parent):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['parent']!=parent or data['dt']!=DT:
        raise ValueError('Clock requires its original recurrent checkpoint and cadence')
    nets = []
    temporal = data.get('temporal',False)
    for state in data['models']:
        net = network(temporal)
        net.load_state_dict(state)
        nets.append(net.eval().requires_grad_(False))
    def predict(x,eta):
        encode = history_features if temporal else features
        z = ((encode(x,eta)-data['mean'])/data['scale']).clamp(-4.,4.)
        return (eta+torch.stack([net(z) for net in nets]).mean()).clamp(0.,3.)
    predict.horizon = data.get('horizon',1.)
    return predict


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('source','checkpoint','out'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--device',default='cuda',choices=['cpu','cuda'])
    parser.add_argument('--horizon',type=float,choices=[1.,1.5],default=1.)
    parser.add_argument('--temporal',action='store_true')
    train(**vars(parser.parse_args()))
