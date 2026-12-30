"""Predict changes in angular speed from a rolling history of accepted stereo fixes."""
import argparse
import copy
import hashlib
import json
from collections import deque
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from strategic import DT,HORIZON


def track_features(obs,now):
    if len(obs)<12 or now-obs[-1][0]>8 or obs[-1][0]-obs[0][0]<24:
        return None
    xyz = np.stack([p for _,p in obs])
    t = (np.array([i for i,_ in obs])-now)*DT
    z = xyz[:,1]+1j*xyz[:,2]
    if np.std(z)<.16:
        return None
    # Fit the transverse circle with a weak prior toward the initial optical
    # axis. Short arcs otherwise have a poorly determined center.
    m = xyz[:,1:]-xyz[:,1:].mean(0)
    g = m.T@m
    cy,cz = np.linalg.solve(g+np.eye(2)*len(t)*.22,.5*m.T@(abs(z)**2))
    center = cy+1j*cz
    arc = z-center
    radius = np.median(abs(arc))
    if not .22<radius<2.6:
        return None
    phase = np.unwrap(np.angle(arc))
    # Downweight noisy ranges and large phase residuals without discarding
    # actual changes in the speed of rotation.
    weight = 1/(1+((abs(arc)-radius)/.22)**2)
    design = np.stack((np.ones_like(t),t,.5*t*t),1)
    for _ in range(2):
        normal = design.T*weight
        params = np.linalg.solve(normal@design+np.diag([0.,.001,.055]),normal@phase)
        residual = phase-design@params
        weight = weight/(1+(residual/.22)**2)
    err = float(np.sqrt(np.average(residual**2,weights=weight)))
    if weight.sum()<6 or err>.26:
        return None
    sign = 1. if params[1]+.5*params[2]*t[0]>=0 else -1.
    angle,w,a = params
    # Rotation and reflection invariant inputs. Segment slopes measure how
    # speed changed across the track, including irregular sampling.
    f = [sign*w,sign*a*5,-t[0]/6,-t[-1],len(t)/120,err*5,radius,
         float(np.std(abs(arc))),float(abs(center))]
    for left,right in ((-6.,0.),(-3.,0.),(-1.,0.),(-6.,-3.),(-3.,-1.)):
        select = (t>=left)&(t<=right)
        ww = weight*select
        mass = ww.sum()
        if mass<1.5:
            f.extend([0.,0.,0.])
            continue
        x = t-ww@t/mass
        f.extend([sign*((ww*x)@phase)/max(.01,(ww*x)@x),
                  sign*float(ww@residual/mass)*5,mass/len(t)])
    trust = min(1.,-t[0]/2.5)*float(np.clip((.25-err)/.17,0.,1.))
    return np.array(f,dtype='f'),(angle,sign,cy,cz,radius),float(np.median(xyz[-15:,0])),float(trust),err


class ChangeNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(24,48),nn.SiLU(),nn.Linear(48,32),
                                 nn.SiLU(),nn.Linear(32,7))

    def forward(self,x):
        y = self.net(x)
        logits = y[:,:3]
        prob = logits.softmax(1)  # slowing, steady, speeding up
        accel = (prob[:,2]-prob[:,0])*.4*y[:,3].sigmoid()
        speed = (x[:,0]+.8*y[:,4].tanh()).clamp(.03,3.8)
        return speed,accel,.5*y[:,5].tanh(),.38*y[:,6].tanh(),logits


def sweep(w,a,h):
    # Stop at zero angular speed, avoiding a fictional reversal.
    active = torch.minimum(h,w[:,None]/(-a[:,None]).clamp_min(1.e-6))
    return active*(w[:,None]+.5*a[:,None]*active)


@torch.no_grad()
def predict(model,obs,now):
    track = track_features(obs,now)
    if track is None:
        return None
    x,(angle,sign,cy,cz,radius),depth,trust,err = track
    w,a,offset,dr,_ = model(torch.from_numpy(x[None]))
    h = torch.arange(1,HORIZON+1)*DT
    phase = angle+sign*(float(offset[0])+sweep(w,a,h)[0].numpy())
    arc = max(.1,radius+float(dr[0]))*np.exp(1j*phase)
    points = np.column_stack((np.full(HORIZON,depth),cy+arc.real,cz+arc.imag))
    return points,trust,sign*float(w[0]),sign*float(a[0]),err


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def restore(path,parent):
    state = torch.load(path,map_location='cpu',weights_only=True)
    if state['meta']['retarget']!=digest(parent):
        raise ValueError('Changing-speed predictor belongs to another controller')
    model = ChangeNet()
    model.load_state_dict(state['weights'])
    return model.eval(),state['meta']


# Everything below here runs offline. Simulator positions are labels only.
def angular_labels(target):
    yz = target[:,1:]
    c = np.linalg.lstsq(np.column_stack((2*yz,np.ones(len(yz)))),(yz**2).sum(1),rcond=None)[0][:2]
    arc = yz-c
    t = np.arange(len(yz))*DT
    angle = np.unwrap(np.arctan2(arc[:,1],arc[:,0]))
    alpha,w,_ = np.polyfit(t,angle,2)
    return w+2*alpha*t,2*alpha


def samples(rows,truth):
    w,a = angular_labels(truth[:,1])
    obs = deque(maxlen=120)
    for i,row in enumerate(rows):
        p = row['prediction']
        if 'observation' in p:
            if obs and i-obs[-1][0]>24:
                obs.clear()
            obs.append((i,np.asarray(p['observation'])))
        while obs and obs[0][0]<i-120:
            obs.popleft()
        if i%4 or i+5>=len(truth):
            continue
        track = track_features(obs,i)
        if track is None:
            continue
        x,pose,_,_,_ = track
        times = i+np.arange(5,HORIZON+1,5)
        target = truth[np.minimum(times,len(truth)-1),1]-truth[i,0]+row['viewpoint']['body']
        yield x,pose,abs(w[i]),np.sign(w[i])*a,target[:,1:],times<len(truth)


def train(out,parent,roots):
    from train_physical_intercept import read_trial,episode
    from strategic import load_eta
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(2)
    torch.manual_seed(972)
    _,base = load_eta(parent)
    data = [[],[]]
    used,held = set(),set()
    counts = [0,0]
    for root in roots:
        spec,table,events,log = read_trial(root)
        if spec.get('timing')!=base['timing']:
            raise ValueError('Incompatible visual controller')
        for seed,path,shape in spec['tasks']:
            if path.removeprefix('fast_') not in ('loop','accelerate','decelerate'):
                continue
            if seed in used:
                raise ValueError('Repeated training case')
            used.add(seed)
            # Keep every replay of the same phase, period and direction
            # together, including rate and shape variants.
            valid = ((seed>>16)%40+(seed>>12)%8+int(bool(seed&8)))%5==0
            if valid:
                held.add(seed)
            arm = 'retarget' if spec.get('retarget') else 'strategic' if spec.get('strategic') else 'timing'
            rows,truth,touch,_ = episode(root,seed,shape,arm,table,events,log)
            end = touch or len(rows)
            rows,truth = rows[:end],truth[:end+1]
            counts[valid] += 1
            data[valid].extend(samples(rows,truth))
            # Reversing a recorded ramp produces an opposite ramp. Keep
            # reversed tracks exclusively on the fitting side of the split.
            if not valid and not path.endswith('loop'):
                data[0].extend(samples(rows[::-1],truth[:end][::-1]))

    def pack(group):
        return tuple(torch.tensor(np.stack(v),dtype=torch.float32) for v in zip(*group))
    fit,test = map(pack,data)
    model = ChangeNet()
    opt = torch.optim.AdamW(model.parameters(),lr=.003)
    horizons = torch.arange(1,37)*.25
    def loss(x,pose,w,a,target,valid):
        angle,sign,cy,cz,radius = pose.T
        rate,accel,offset,dr,logits = model(x)
        phase = angle[:,None]+sign[:,None]*(offset[:,None]+sweep(rate,accel,horizons))
        yz = torch.stack((cy,cz),1)[:,None]+(radius+dr)[:,None,None]*torch.stack((phase.cos(),phase.sin()),2)
        error = (yz-target).norm(dim=2)
        weights = valid/(1.+horizons*.25)
        value = (error*weights).sum()/weights.sum()
        cls = (a/.04).round().clamp(-1,1).long()+1
        objective = value+.6*(rate-w).abs().mean()+1.6*(accel-a).abs().mean()+.12*F.cross_entropy(logits,cls)
        return objective,value,(accel-a).abs().mean(),(logits.argmax(1)==cls).float().mean()
    best = float('inf')
    for e in range(55):
        for idx in torch.randperm(len(fit[0])).split(256):
            opt.zero_grad()
            loss(*(v[idx] for v in fit))[0].backward()
            opt.step()
        with torch.no_grad():
            score,err,ae,accuracy = map(float,loss(*test))
            if score<best:
                best,step,weights = score,e+1,copy.deepcopy(model.state_dict())
                metrics = dict(transverse_m=err,acceleration_mae=ae,accuracy=accuracy)
    meta = dict(retarget=digest(parent),seeds=sorted(used),validation=sorted(held),
                swims=counts,windows=list(map(len,data)),epoch=step,**metrics)
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(dict(meta=meta,weights=weights),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print('swims',counts,'windows',meta['windows'],'epoch',step,metrics)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('parent',type=Path)
    parser.add_argument('roots',nargs='+',type=Path)
    train(**vars(parser.parse_args()))
