"""Isolated surge training. The speed command and tail force are separate."""
import argparse
from pathlib import Path
import torch
from torch import nn
from body import DT
from course_hold import body_hash

ECONOMY,CRUISE,MAXIMUM = 'economy','cruise','maximum'


def demand(request,limit,objective=None,fraction=None):
    """Existing drive codes, or an explicit signed fraction of usable speed."""
    if fraction is not None:
        if not -1.<=fraction<=1.:
            raise ValueError('Expected a fraction in [-1,1]')
        request = limit*fraction
    if objective is None:
        if fraction is None and request>=1.59:
            objective = MAXIMUM
        elif fraction is None and abs(request-.8)<1.e-5:
            objective,request = ECONOMY,.5*limit
        else:
            objective = CRUISE
    if objective not in (ECONOMY,CRUISE,MAXIMUM):
        raise ValueError('Unknown propulsion objective')
    return (limit if objective==MAXIMUM else max(-limit,min(limit,request))),objective


class Surge(nn.Module):
    """Learn feedback around the estimated equilibrium thrust."""
    def __init__(self):
        super().__init__()
        self.gains = nn.Sequential(nn.Linear(6,16),nn.Tanh(),nn.Linear(16,2))

    def forward(self,v,m,goal,scale,flow,strength,delay,economy):
        relative = goal-flow
        trim = (scale*relative*(.55+.7*relative.abs())/(2.1*strength)).clamp(-1,1)
        error = goal-v
        x = torch.stack((error.abs(),trim.abs(),m.abs(),scale/strength,delay/4,economy),-1)
        kp,kd = self.gains(x).sigmoid().unbind(-1)
        return (trim+5*kp*error-1.25*kd*(m-trim)).clamp(-1,1)


def batch(net,n,steps):
    def sample(low,high):
        return low+(high-low)*torch.rand(n)
    scale = sample(.6,2.1)
    flow = sample(-.075,.075)
    strength = sample(.75,1.25)
    delay = torch.randint(0,5,(n,))
    speed = sample(-.8,1.4)
    motor = sample(-.8,.8)
    queue = motor[:,None].expand(n,5)
    economy = (torch.rand(n)<.4).float()
    limit = flow+((.55**2+5.88*strength/scale).sqrt()-.55)/1.4
    approx = scale*sample(.93,1.07)
    gain = strength*sample(.96,1.04)
    current = flow+sample(-.02,.02)
    total = 0.
    for i in range(steps):
        if i%24==0:
            goal = limit*sample(-.8,1.)
            goal[::4] = 0.
            goal[1::5] = .5*limit[1::5]
        cmd = net(speed,motor,goal,approx,current,gain,delay,economy)
        pending = torch.cat((cmd[:,None],queue[:,:4]),1)
        applied = pending.gather(1,delay[:,None]).squeeze(1)
        delta = cmd-queue[:,0]
        queue = pending
        motor = .57375*motor+.42625*applied
        w = speed-flow
        speed = speed+DT*(2.1*strength*motor-scale*w*(.55+.7*w.abs()))/.9
        total = total+((speed-goal).square()+(.001+.13*economy)*cmd.square()
                       +(.008+.05*economy)*delta.square()).mean()
    return total/steps


def restore(path,body):
    state = torch.load(path,map_location='cpu',weights_only=True)
    if state.get('format')!='surge-1' or state['body']!=body_hash(body):
        raise ValueError('Surge policy needs its matching adaptive body')
    with torch.random.fork_rng(devices=[]):
        net = Surge()
    net.load_state_dict(state['model'])
    return net.requires_grad_(False).eval()


def train(checkpoint,out,updates=350,seed=35201):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    body = torch.load(checkpoint,map_location='cpu',weights_only=True)['body']
    net = Surge()
    opt = torch.optim.AdamW(net.parameters(),lr=.018)
    out.parent.mkdir(exist_ok=True,parents=True)
    best = float('inf')
    for i in range(updates+1):
        if i:
            if i==int(.8*updates):
                opt.param_groups[0]['lr'] = .004
            opt.zero_grad()
            loss = batch(net,384,48)
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
            opt.step()
        if i%25==0 or i==updates:
            with torch.no_grad(),torch.random.fork_rng(devices=[]):
                torch.manual_seed(9817)
                validation = float(batch(net,2048,72))
            print(i,validation,flush=True)
            if validation<best:
                best = validation
                torch.save(dict(format='surge-1',body=body_hash(body),model=net.state_dict(),
                                validation=best,seed=seed,updates=i,fish=384,steps=48),out.with_suffix('.tmp'))
                out.with_suffix('.tmp').replace(out)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--updates',type=int,default=350)
    p.add_argument('--seed',type=int,default=35201)
    train(**vars(p.parse_args()))
