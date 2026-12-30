"""Learn speed requests during a committed approach to a moving solid."""
import argparse
from pathlib import Path

import torch
from torch import nn

from .outer_audit import write
from .benchmark import fingerprint
from .replay import recordings


def samples(episodes):
    rows, starts, periods = [], set(), set()
    for e in episodes:
        if e['arm'] != 'reacquire':
            raise ValueError('Expected the original solid timing controller')
        task = e['task']
        if task['lesson'] == 'torus':
            continue
        if task['lesson'] not in ('spiky','cube','octahedron','cylinder') or task['spin'][0]!=task['spin'][1]:
            raise ValueError('Expected a solid rotating at constant speed')
        starts.add(task['seed'] % (61 << 22))
        periods.add(task['spin'][0])
        if len(e['outer']) != len(e['proposed']) or len(e['forced']) != len(e['outer']):
            raise ValueError('Timing trace does not align with commands')
        for i,t in enumerate(e['outer']):
            if not i or t['mode_sync'] != 'cross' or e['forced'][i]:
                continue
            # All features precede the current command. Previous proposal
            # is only used as the persistence baseline.
            rows.append([t['gap'],t['phase_time'],t['closing'],t['delay_ticks'],
                         t['speed_bias'],float(e['proposed'][i-1,2]),float(e['proposed'][i,2])])
    data = torch.tensor(rows)
    if not rows or not data.isfinite().all():
        raise ValueError('Expected finite crossing samples')
    return data, starts, periods


def features(data,kind):
    x = data[:,:5]
    if kind == 'timing':
        gap,eta = x[:,0],x[:,1]
        x = torch.cat((x,(gap-1.32*eta)[:,None],(eta<=.3).float()[:,None]),1)
    return x


def network(width):
    return nn.Sequential(nn.Linear(width,32),nn.SiLU(),nn.Linear(32,32),nn.SiLU(),nn.Linear(32,1))


def load_crossing(path):
    state = torch.load(path,map_location='cpu',weights_only=True)
    net = network(7)
    net.load_state_dict(state['weights'])
    net.eval().requires_grad_(False)
    def request(gap,eta,trace):
        x = torch.tensor([[gap,eta,trace['closing'],trace['delay_ticks'],trace['speed_bias']]],dtype=torch.float32)
        z = (features(x,'timing')-state['mean'])/state['scale']
        return float(net(z).clamp(.05,1.55).item())
    request.sha256 = fingerprint(path)
    return request


def fit(train,test,kind,checkpoint=None):
    x, z = features(train,kind), features(test,kind)
    mean, scale = x.mean(0), x.std(0,unbiased=False).clamp_min(.01)
    x, z = (x-mean)/scale, (z-mean)/scale
    torch.manual_seed(73)
    net = nn.Linear(x.size(1),1) if kind=='linear' else network(x.size(1))
    optimizer = torch.optim.AdamW(net.parameters(),lr=.01)
    for _ in range(600):
        loss = (net(x).flatten()-train[:,-1]).square().mean()
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    if checkpoint and kind=='timing':
        checkpoint.parent.mkdir(parents=True,exist_ok=True)
        with checkpoint.open('xb') as f:
            torch.save(dict(weights=net.state_dict(),mean=mean,scale=scale),f)
    return net(z).detach().flatten().clamp(.05,1.55)


def compare(train,test,checkpoint=None):
    x,starts,periods = samples(train)
    z,held,speeds = samples(test)
    if starts & held or periods & speeds:
        raise ValueError('Use separate starts and periods')
    changed = (z[:,-1]-z[:,-2]).abs()>=.1
    results = []
    for kind in ('repeat','linear','mlp','timing'):
        pred = z[:,-2] if kind=='repeat' else fit(x,z,kind,checkpoint)
        error = (pred-z[:,-1]).abs()
        results.append(dict(model=kind,train_ticks=len(x),test_ticks=len(z),
                            mae_mps=float(error.mean()),changes=int(changed.sum()),
                            change_mae_mps=float(error[changed].mean()) if changed.any() else None))
    return results


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('train','test','out'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--checkpoint',type=Path)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    torch.set_num_threads(1)
    write(args.out,compare(recordings(args.train),recordings(args.test),args.checkpoint))
