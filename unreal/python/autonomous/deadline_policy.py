"""Learn a terminal timing choice from matched rotating-cube approaches."""
from pathlib import Path
import math

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import DT


def inputs(trace, memory, bearing, yaw_rate):
    eta = trace['phase_time']
    gap = trace['gap']
    closing = trace['closing']
    return [gap,eta,closing,memory.rate,float(np.max(np.abs(memory.axis))),
            trace['sigma'],gap-closing*eta,-float(memory.phase[0]),bearing,yaw_rate]


class Deadline(nn.Module):
    """Ten sensor inputs. The advance is a proposed action in seconds."""
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(10,24),nn.SiLU(),nn.Dropout(.15),
                                 nn.Linear(24,16),nn.SiLU(),nn.Linear(16,5))

    def forward(self,x,advance):
        threshold,late,across,arrival,slope = self.net(x).unbind(-1)
        # Advancing can catch the previous corner. If it clears, reduce
        # the angular lag and the time to contact as the advance increases.
        risk = (advance-(.046+.045*threshold))/.012
        lag = 28.+9.*late-advance*(75.+175.*slope.sigmoid())
        angle = torch.hypot(lag,12.*F.softplus(across))
        seconds = .11+.055*arrival-.55*advance-.20*risk.sigmoid()
        return risk,angle,seconds


def choose(models,x,rate):
    scale = min(1.,max(0.,(rate-5.4)/.65))
    candidates = torch.linspace(0.,.075,16)
    risks,angles,times = zip(*(net(x,candidates*scale) for net in models))
    early = torch.stack(risks).sigmoid()
    angles = torch.stack(angles)
    times = torch.stack(times)
    miss = early+(1.-early)*torch.sigmoid((angles-180/7)/3.)
    cost = miss.mean(0)+.2*miss.std(0,unbiased=False)+.15*times.mean(0)
    j = int(cost.argmin())
    return float(candidates[j]),float(early[:,j].mean()),float(angles[:,j].mean()),float(times[:,j].mean())


def load(path):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['dt']!=DT or data['schema']!=1:
        raise ValueError('Incompatible timing policy')
    nets = []
    for state in data['models']:
        net = Deadline()
        net.load_state_dict(state)
        nets.append(net.eval().requires_grad_(False))
    def policy(values):
        x = torch.tensor(values,dtype=torch.float32)
        if not torch.isfinite(x).all():
            raise ValueError('Invalid timing observation')
        return choose(nets,((x-data['mean'])/data['scale']).clamp(-3.,3.),values[3])
    policy.sha256 = fingerprint(path)
    return policy


def examples(panels):
    from course_hold import InertialTrack
    from .cube_approach import audit
    from .facet_control import velocity_advance
    from .facet_memory import FaceTrack
    from .replay import recordings
    rows = {}
    for panel in panels:
        for e,result in zip(recordings(panel),audit([panel]),strict=True):
            i,t = next((i,t) for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
            memory = FaceTrack()
            body = InertialTrack()
            for j in range(i+1):
                body.update(e['sensors'][j].numpy())
                if j>=4:
                    memory.advance(e['general'][j][2])
            if not math.isclose(memory.rate,t['rate'],abs_tol=1.e-6):
                raise ValueError('Unable to reproduce optical state')
            x = inputs(t,memory,float(e['sight'][i,1]),float(body.gyro[2]))
            arm = e['arm']
            if arm in ('velocity_arc','rate_arc'):
                velocity = torch.tensor(body.velocity[[2,1]],dtype=torch.float32)
                advance = velocity_advance((None,velocity),memory.axis,memory.rate if arm=='rate_arc' else 0.)
            else:
                advance = {'arc_cube':0.,'arc_early':DT/3,'arc_38':.038}[arm]
            advance *= min(1.,max(0.,(memory.rate-5.4)/.65))
            # Repeated identical commands on one start contribute once.
            key = (e['seed'],round(advance,6))
            rows[key] = (x,advance,float(result['along_deg']>0.),result['angle_deg'],
                         result['seconds']-i*DT-x[1])
    return rows


def train(panels,out,device):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    rows = examples(panels)
    starts = sorted(set(k[0] for k in rows))
    print('Actions',len(rows),'starts',len(starts),'device',device,flush=True)
    x,a,early,angle,seconds = [torch.tensor(v,dtype=torch.float32,device=device)
                              for v in zip(*rows.values())]
    mean,scale = x.mean(0),x.std(0).clamp_min(.01)
    x = ((x-mean)/scale).clamp(-3.,3.)
    states = []
    for seed in range(5):
        torch.manual_seed(3819+seed)
        net = Deadline().to(device)
        optimizer = torch.optim.AdamW(net.parameters(),lr=.009,weight_decay=.04)
        for _ in range(105):
            risk,pred,time = net(x,a)
            loss = (F.binary_cross_entropy_with_logits(risk,early)+
                    F.smooth_l1_loss(pred[early==0]/6,angle[early==0]/6)+
                    .35*F.smooth_l1_loss(time/.04,seconds/.04))
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
            optimizer.step()
        states.append(net.cpu().state_dict())
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(schema=1,dt=DT,models=states,mean=mean.cpu(),scale=scale.cpu(),starts=starts),out)


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--device',choices=['cuda','cpu'],default='cuda')
    train(**vars(parser.parse_args()))
