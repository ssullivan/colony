"""Learn subpixel silhouette corrections from prior cube swims."""
import argparse
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .cube_outline import outline, project, RAYS

WEIGHTS = Path(__file__).with_name('edge36.npz')


def features(edge):
    """Only observed support distances are available at inference."""
    x,y = np.broadcast_arrays(*RAYS,edge)[:2]
    opposite = np.roll(edge,16,-1)
    columns = [x,y,abs(x),abs(y),edge/64.,opposite/64.]
    for step in (1,2,4,8):
        a,b = np.roll(edge,step,-1),np.roll(edge,-step,-1)
        angle = step*np.pi/16
        columns.extend([(a-b)/(128*np.sin(angle)),(a+b-2*edge*np.cos(angle))/(4*step)])
    return np.stack(columns,-1)


def samples(panels):
    from projection import Vision
    from .hull_audit import attitude, events, worker_log, clocks, recordings, conditions
    cam = Vision('warped','matched',1024,.25,3.)
    focal = 128/np.tan(np.radians(cam.fov/2))
    for panel in panels:
        log = worker_log(panel)
        states,_,labels,_ = events(log)
        frames,_ = clocks(log)
        for e in recordings(panel):
            if e['task']['lesson']!='cube' or e['task']['worker_hz']!=120:
                raise ValueError('Need fine-spin cube recordings')
            i = next(i for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
            images = np.load(e['source'],mmap_mode='r')
            meta = conditions(e['seed'],'cube')
            tilt = np.radians(meta['tilt_deg'])
            axis = meta['spin_sign']*np.array([-np.cos(tilt),np.sin(tilt)])
            for j in range(i-84,i+1):
                if j<0 or (j%3 and j!=i):
                    continue
                edge = outline(images[j])
                if edge is None:
                    continue
                k = int(e['ack'][j])
                mark = states[k]
                phase = np.arctan2(mark[1:3]@axis,-mark[0])
                center = (labels[k][3:]-labels[k][:3])/100.
                ideal = project(center[None],attitude(frames[k])[None],axis,
                                np.array([phase]),focal,cam.baseline_cm/200)[0]
                yield e['seed']%(61<<22),edge,edge-ideal


def train(out,panels,device):
    if out.exists():
        raise FileExistsError(out)
    families,edge,delta = map(np.stack,zip(*samples(panels)))
    X = features(edge)
    print(len(np.unique(families)),'families',len(delta),'pairs',flush=True)
    print('observed dilation quantiles',np.percentile(delta,[5,50,95]))
    x = torch.tensor(X.reshape(-1,X.shape[-1]),device=device,dtype=torch.float32)
    y = torch.tensor(delta.reshape(-1,1),device=device,dtype=torch.float32)
    data = dict(families=np.unique(families))
    for widths in [(),(32,),(64,32)]:
        torch.manual_seed(1273)
        layers = []
        size = x.shape[1]
        for width in widths:
            layers.extend([nn.Linear(size,width),nn.Tanh()])
            size = width
        net = nn.Sequential(*layers,nn.Linear(size,1)).to(device)
        optim = torch.optim.AdamW(net.parameters(),lr=.004)
        for _ in range(1800):
            idx = torch.randint(len(x),(2048,),device=device)
            loss = nn.functional.smooth_l1_loss(net(x[idx]),y[idx],beta=.12)
            optim.zero_grad(set_to_none=True)
            loss.backward()
            optim.step()
        with torch.no_grad():
            print(widths,'training MAE',float((net(x)-y).abs().mean()),flush=True)
        for j,p in enumerate(net.parameters()):
            data[f'w{len(widths)}_{j}'] = p.detach().cpu().numpy()
    np.savez(out,**data)


class Calibration:
    def __init__(self,path=WEIGHTS,depth=2):
        from .benchmark import fingerprint
        self.sha256 = fingerprint(path)
        with np.load(path) as data:
            self.families = set(data['families'])
            self.layers = [(data[f'w{depth}_{i}'].T,data[f'w{depth}_{i+1}'])
                           for i in range(0,2*depth+1,2)]

    def __call__(self,edge):
        x = features(edge)
        for w,b in self.layers[:-1]:
            x = np.tanh(x@w+b)
        w,b = self.layers[-1]
        return (x@w+b)[...,0].clip(-.5,1.5)


def evaluate(out,panels):
    from .hull_audit import audit, write
    if out.exists():
        raise FileExistsError(out)
    families,edges,delta = map(np.stack,zip(*samples(panels)))
    rows = []
    for depth,name in enumerate(('constant','linear','32','64-32'),-1):
        model = Calibration(depth=depth) if depth>=0 else None
        if model and model.families.intersection(families):
            raise ValueError('Training family in evaluation panel')
        error = abs(delta-(.30 if model is None else model(edges)))
        forecasts = [r for p in panels for r in audit(p,outline=True,correction=model)]
        if len(np.unique(families))!=len(forecasts):
            raise ValueError('Missing or duplicate initial conditions')
        row = dict(model=name,swims=len(forecasts),pairs=len(edges),
                   fitted=sum(r['fitted'] for r in forecasts),
                   correct=sum(r['optical_match'] for r in forecasts))
        errors = {'edge_px':error}
        for key in ('depth_cm','side_cm','phase_deg'):
            errors[key] = [abs(r[key]) for r in forecasts]
        for key,values in errors.items():
            for q in (50,90,99):
                row[f'{key}_p{q}'] = float(np.percentile(values,q))
        rows.append(row)
    write(out,rows)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',nargs='+',type=Path)
    parser.add_argument('--device',default='cuda')
    parser.add_argument('--evaluate',action='store_true')
    args = parser.parse_args()
    if args.evaluate:
        evaluate(args.out,args.panels)
    else:
        train(args.out,args.panels,args.device)
