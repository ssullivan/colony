"""Predict first-touch displacement in the plane of a translating cube."""
from pathlib import Path
import math

import numpy as np
import torch
from torch import nn

from .lead_control import radial_shift,rim_shift
from .policy import DT


def axes(axis):
    """Unit vectors in up/right order, second pointing toward the short edge."""
    a = np.asarray(axis,dtype=float)
    if a.shape!=(2,) or not np.isclose(a@a,1.):
        raise ValueError('Expected unit spin tangent')
    j = int(np.argmax(abs(a)))
    b = np.eye(2)[j]*np.sign(a[j])-abs(a[j])*a
    if np.linalg.norm(b)<1.e-6:
        b = np.array([-a[1],a[0]])
    return np.stack((a,b/np.linalg.norm(b)))[:,::-1].copy()


def inputs(crossing,axis,eta,rate):
    offsets,velocity,gyro,speed = crossing
    basis = axes(axis)
    projected = basis@offsets.numpy()
    aim = radial_shift(offsets,axis,eta,rate)+rim_shift(axis,eta)
    # Index 3 is the forecast 1.5 seconds from the current frame.
    return torch.tensor(np.column_stack((
        projected[:,3],2*(projected[:,3]-projected[:,2]),
        4*(projected[:,4]-2*projected[:,3]+projected[:,2]),
        basis@velocity.numpy(),basis@gyro.numpy(),basis@aim,
        np.full(2,speed),np.full(2,rate),np.full(2,max(abs(axis))),
        [1.,0.])),dtype=torch.float32)


def examples(panels):
    from course_hold import InertialTrack
    from propulsion_report import events
    from .facet_memory import FaceTrack
    from .outer_audit import worker_log
    from .replay import recordings
    rows = []
    for group,panel in enumerate(panels):
        touches = events(worker_log(panel))[1]
        for e in recordings(panel):
            if e['arm']!='rim_entry' or e['task']['lesson']!='cube' or e['terminal'] not in ('paint','miss'):
                raise ValueError('Require scored clearance swims')
            i,t = next((i,t) for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
            track = InertialTrack()
            origin = np.zeros(3)
            memory = FaceTrack()
            for j in range(i+1):
                track.update(e['sensors'][j].numpy())
                origin += track.velocity*DT
                if j>=4:
                    memory.advance(e['general'][j][2])
            if not math.isclose(memory.rate,t['rate'],abs_tol=1.e-6):
                raise ValueError('Inconsistent observed spin')
            motion = e['motion'][i]
            crossing = (motion-motion.new_tensor(origin[[2,1]])[:,None],
                        motion.new_tensor(track.velocity[[2,1]]),
                        motion.new_tensor([-track.gyro[1],track.gyro[2]]),float(track.velocity[0]))
            x = inputs(crossing,memory.axis,t['phase_time'],memory.rate)
            # Only the training label sees the measured point on the hull.
            touch = touches[int(e['ack'][-1])]
            y = axes(memory.axis)@np.array(touch[2:4])[::-1]/100.
            rows.append((group,e['seed'],x,torch.tensor(y,dtype=torch.float32)))
    if len({s%(61<<22) for _,s,_,_ in rows})!=len(rows):
        raise ValueError('Repeated start family')
    return rows


def network(deep):
    if deep:
        return nn.Sequential(nn.Linear(10,24),nn.SiLU(),nn.Linear(24,12),nn.SiLU(),nn.Linear(12,1))
    return nn.Linear(10,1)


def fit(x,y,deep,device):
    # Regress displacement relative to the current aim in decimeters.
    mean = x.mean((0,1))
    scale = x.flatten(0,1).std(0).clamp_min(.02)
    z = ((x-mean)/scale).clamp(-3.,3.).to(device)
    target = ((y-x[:,:,5])*10).to(device)
    weights = []
    for seed in (2948,2949,2950):
        torch.manual_seed(seed)
        model = network(deep).to(device)
        opt = torch.optim.AdamW(model.parameters(),lr=.018,weight_decay=.08)
        for _ in range(60):
            loss = nn.functional.smooth_l1_loss(model(z).squeeze(-1),target,beta=.4)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        weights.append(model.cpu().state_dict())
    return dict(mean=mean,scale=scale,weights=weights,deep=deep)


def predictor(data):
    nets = []
    for weights in data['weights']:
        model = network(data['deep'])
        model.load_state_dict(weights)
        nets.append(model.eval().requires_grad_(False))
    def predict(x):
        z = ((x-data['mean'])/data['scale']).clamp(-3.,3.)
        return x[...,5]+torch.stack([net(z).squeeze(-1) for net in nets]).mean(0)/10
    return predict


def corner_gap(predicted,axis,rate,speed=1.28):
    """Estimate the gap needed at face-on time to clear the preceding edge."""
    side = max(abs(np.asarray(axis)))
    other = math.sqrt(max(0.,1.-side**2))
    along,across = np.clip(np.asarray(predicted,dtype=float),[-.35,-.15],[.35,.15])
    from .paint import RADIUS
    # At the edge, the painted normal coordinate and the dominant
    # transverse cube coordinate both equal the half width.
    tangent = (RADIUS-other*across)/side
    depth = math.sqrt(RADIUS**2+tangent**2-along**2)
    lead = math.atan2(tangent,RADIUS)-math.atan2(along,depth)
    return depth-RADIUS-speed*lead/rate


def corner_advance(gap,weight):
    # A large contribution from the rapid speed head can bring the hull
    # to a projecting edge too early. Keep a dead band in between.
    delay = .045*np.clip((gap-.095)/.025,0.,1.)*np.clip(weight/.45,0.,1.)
    advance = .017*np.clip((.085-gap)/.025,0.,1.)
    return float(advance-delay)


def adjustment(predicted,axis):
    # Aim for about 22 degrees of travel at the near face. Leave the
    # transverse clearance unchanged and avoid chasing small differences.
    error = .17-float(predicted[0])
    change = np.sign(error)*min(.055,.65*max(0.,abs(error)-.025))
    return change*axes(axis)[0]


def load(path):
    from .benchmark import fingerprint
    data = torch.load(path,weights_only=True,map_location='cpu')
    if data['dt']!=DT:
        raise ValueError('Landing model requires the original decision cadence')
    predict = predictor(data)
    predict.sha256 = fingerprint(path)
    return predict


def train(panels,out,device):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    groups,seeds,features,targets = zip(*examples(panels))
    x,y = torch.stack(features),torch.stack(targets)
    if len(set(groups))<2:
        raise ValueError('Need independent groups')
    print(len(seeds),'starts, uncorrected mean absolute error (cm)',100*(x[:,:,5]-y).abs().mean(0),flush=True)
    scores = []
    for deep in (False,True):
        pred = torch.zeros_like(y)
        for group in sorted(set(groups)):
            test = torch.tensor(groups)==group
            pred[test] = predictor(fit(x[~test],y[~test],deep,device))(x[test])
        err = (pred-y).abs().mean(0)
        print('nonlinear' if deep else 'linear','held group error (cm)',100*err,flush=True)
        scores.append((float(err[0]),deep))
    data = fit(x,y,min(scores)[1],device)
    data.update(dt=DT,families=sorted(s%(61<<22) for s in seeds))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(data,out)


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--device',default='cuda')
    train(**vars(parser.parse_args()))
