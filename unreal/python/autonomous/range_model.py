"""Estimate residual stereo range error from pre-blackout cube silhouettes."""
from pathlib import Path

import numpy as np

from .cube_outline import project

WEIGHTS = Path(__file__).with_name('range56.npz')


def features(frames, params, yz, err, corr, focal, baseline):
    """Omit absolute range and first-frame distance to avoid learning the spawn point."""
    t,p,r,_,obs = map(np.stack,zip(*frames))
    dist,angle,phase,rate = params
    center = np.column_stack((np.full(len(t),dist),yz))+p[-1]-p
    pred = project(center,r,[np.cos(angle),np.sin(angle)],phase+rate*(t-t[-1]),focal,baseline)
    res = obs-pred
    view = (center[:,None,:]@r)[:,0]
    x,z = (view[:,1:]/view[:,:1]).T
    mag = np.maximum(abs(x),abs(z))
    basic = [np.cos(4*angle),np.cos(8*angle),err,abs(np.cos(angle)),np.cos(2*angle),
             np.sin(2*angle),abs(np.sin(angle*2)),rate]
    s = np.stack([x,z,abs(x),abs(z),mag,mag**2,np.minimum(abs(x),abs(z)),
                  np.linalg.norm(yz,axis=1),np.abs(x*z),np.abs(x-z),np.abs(x+z),
                  np.abs(x*np.cos(angle)+z*np.sin(angle)),np.abs(x*np.sin(angle)-z*np.cos(angle)),
                  corr.mean((1,2)),corr.std((1,2)),np.abs(res).mean((1,2)),res.std((1,2)),
                  res.mean((1,2)),np.median(res,(1,2)),res[:,0].mean(1)-res[:,1].mean(1),
                  np.mean(res**3,(1,2)),np.mean(res[:,:,::8],(1,2)),np.mean(res[:,:,4::8],(1,2))],1)
    return np.hstack([basic,s.mean(0),s.std(0),s[-16:].mean(0),s[:16].mean(0)])


class RangeModel:
    def __init__(self,path=WEIGHTS):
        from .benchmark import fingerprint
        self.sha256 = fingerprint(path)
        with np.load(path) as data:
            self.mean,self.std,self.w,self.bias = (data[k] for k in ('mean','std','w','bias'))
            self.families = set(data['families'])

    def __call__(self,x):
        z = ((x-self.mean)/self.std).clip(-4,4)
        return float(np.clip(z@self.w+self.bias,-8.,8.))*.001


def train(path,seed,x,y,rate):
    """Fit in millimeters on slower swims, reserving all fast families."""
    families = seed%(61<<22)
    selected = ~np.isin(families,families[rate>11.5])
    x,y = x[selected],y[selected]
    mean,std = x.mean(0),x.std(0)+1.e-8
    g = ((x-mean)/std).clip(-4,4)
    w = np.linalg.solve(g.T@g+10*np.eye(g.shape[1]),g.T@(y-y.mean()))
    with path.open('xb') as f:
        np.savez(f,mean=mean,std=std,w=w,bias=y.mean(),families=np.unique(families[selected]),
                 seeds=seed[selected])


def samples(panels):
    """Offline calibration only. Seed the silhouette solver from labels as in surface_calibration."""
    from course_hold import InertialTrack
    from projection import Vision
    from .cube_outline import Outline,fit
    from .hull_audit import events,worker_log,recordings,conditions
    from .surface_calibration import SurfaceCalibration
    cam = Vision('warped','matched',1024,.25,3.)
    focal,baseline = 128/np.tan(np.radians(cam.fov/2)),cam.baseline_cm/200
    model = SurfaceCalibration()
    seen = set()
    for panel in panels:
        states,_,labels,_ = events(worker_log(panel))
        for e in recordings(panel):
            seed,task = e['seed'],e['task']
            if (task['lesson']!='cube' or seed in seen or task.get('worker_hz')!=120
                    or task['spin'][0]>1.3 or len(e['sent'])<79):
                continue
            images = np.load(e['source'],mmap_mode='r')
            tracker = Outline()
            tracker.blind_model = model
            body,origin = InertialTrack(),np.zeros(3)
            for j in range(79):
                body.update(e['sensors'][j].numpy())
                origin += body.velocity*.05
                if j<78:
                    tracker.observe(images[j],body,origin,e['motion'][j],True,cam)
            if len(tracker.blind_frames)<60:
                continue
            k = int(e['ack'][78])
            depth = (labels[k][3]-labels[k][0])/100.
            meta = conditions(seed,'cube')
            tilt = np.radians(meta['tilt_deg'])
            axis = meta['spin_sign']*np.array([-np.cos(tilt),np.sin(tilt)])
            phase = np.arctan2(states[k][1:3]@axis,-states[k][0])
            rate = 2*np.pi/task['spin'][0]
            history = tracker.blind_frames
            travel = (origin-body.velocity/48-history[-1][1])[0]
            delta = model(np.stack([row[-1] for row in history]),2)
            frames = [(*row[:4],row[-1]-d) for row,d in zip(history,delta)]
            result = fit(frames,depth+travel,axis,phase-rate*(3.9-history[-1][0]),rate,focal,baseline)
            if result is None:
                continue
            seen.add(seed)
            x = features(frames,*result,delta,focal,baseline)
            yield seed,x,1000*(result[0][0]-travel-depth-.00541),rate


def compare(seed,x,y,rate,device='cuda'):
    import torch
    from torch import nn
    torch.manual_seed(563)
    family=seed%(61<<22)
    test=rate>11.5
    train=~np.isin(family,family[test])
    tr=train&(family%5!=1)
    val=train&~tr
    if not tr.any() or not val.any() or not test.any():
        raise ValueError('Need separate training, validation and fast test families')
    print(device,tr.sum(),val.sum(),test.sum())
    mean=x[tr].mean(0)
    std=x[tr].std(0)+1.e-8
    X=((x-mean)/std).clip(-4,4)
    g=X[tr]
    def report(name,p):
        err=abs(y[val]-p[val])
        print(name,np.round([err.mean(),np.sqrt(np.mean(err**2)),np.percentile(err,90)],3),flush=True)
    report('fixed',np.zeros(len(x)))
    for w in [.1,1,10,50]:
        pred=X@np.linalg.solve(g.T@g+w*np.eye(x.shape[1]),g.T@(y[tr]-y[tr].mean()))+y[tr].mean()
        report(f'ridge penalty {w}',pred)
    allx=torch.tensor(X,dtype=torch.float32,device=device)
    a=allx[tr]
    b=torch.tensor(y[tr,None]/5,dtype=torch.float32,device=device)
    for width in (32,128):
        scores=[]
        for _ in range(4):
            net=nn.Sequential(nn.Linear(a.shape[1],width),nn.SiLU(),nn.Linear(width,1)).to(device)
            opt=torch.optim.AdamW(net.parameters(),lr=.008)
            for step in range(250):
                opt.zero_grad()
                loss=(net(a)-b).square().mean()
                loss.backward()
                opt.step()
            scores.append(net(allx).detach().cpu().numpy().ravel()*5)
        report(f'four networks of width {width}',np.mean(scores,0))


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='*')
    parser.add_argument('--dataset',type=Path,help='Precomputed arrays from the recorded swims')
    parser.add_argument('--compare',choices=['cuda','cpu'])
    args = parser.parse_args()
    if bool(args.dataset)==bool(args.panels):
        parser.error('Choose training panels or a precomputed dataset')
    if args.dataset:
        with np.load(args.dataset) as d:
            rows = [d[k] for k in ('seed','x','y','rate')]
    else:
        rows = list(map(np.stack,zip(*sorted(samples(args.panels)))))
    if args.compare:
        compare(*rows,device=args.compare)
    train(args.out,*rows)
