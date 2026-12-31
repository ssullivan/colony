"""Fit stereo support errors by shape using pre-contact frames only."""
import argparse
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .cube_outline import PROJECTORS,outline
from .edge_calibration import Calibration,features

WEIGHTS = Path(__file__).with_name('surface45.npz')
SHAPES = ('spiky','cube','octahedron','cylinder','torus')


def samples(panels):
    from projection import Vision
    from .hull_audit import attitude,events,worker_log,clocks,recordings,conditions
    cam = Vision('warped','matched',1024,.25,3.)
    focal = 128/np.tan(np.radians(cam.fov/2))
    for p in panels:
        log = worker_log(p)
        states,_,labels,_ = events(log)
        frames,_ = clocks(log)
        for e in recordings(p):
            if e['task']['worker_hz']!=120:
                raise ValueError('Calibration requires fine-spin recordings')
            shape = SHAPES.index(e['task']['lesson'])+1
            images = np.load(e['source'],mmap_mode='r')
            meta = conditions(e['seed'],'cube')
            tilt = np.radians(meta['tilt_deg'])
            axis = meta['spin_sign']*np.array([-np.cos(tilt),np.sin(tilt)])
            for j in range(0,min(91,len(e['sent'])),3):
                k = int(e['ack'][j])
                center = (labels[k][3:]-labels[k][:3])/100.
                if center[0]<2.1:
                    continue
                edge = outline(images[j])
                if edge is None:
                    continue
                mark = states[k]
                phase = np.arctan2(mark[1:3]@axis,-mark[0])
                ideal = PROJECTORS[shape](center[None],attitude(frames[k])[None],axis,
                                         np.array([phase]),focal,cam.baseline_cm/200)[0]
                yield e['seed']%(61<<22),shape-1,edge,edge-ideal


def train(out,panels,validation,device):
    if out.exists():
        raise FileExistsError(out)
    family,index,edge,target = map(np.stack,zip(*samples(panels)))
    other,labels,eyes,truth = map(np.stack,zip(*samples(validation)))
    if set(family)&set(other):
        raise ValueError('Repeated family in validation')
    print('Train and validation',len(set(family)),len(set(other)),len(edge),len(eyes),flush=True)
    x = torch.tensor(features(edge).reshape(-1,14),dtype=torch.float32,device=device)
    y = torch.tensor(target.ravel(),device=device,dtype=torch.float32)
    ids = torch.tensor(index.repeat(64),device=device,dtype=torch.long)
    test = torch.tensor(features(eyes),device=device,dtype=torch.float32)
    def report(pred):
        err = pred-truth
        scores = [np.abs(err[labels==i]).mean() for i in range(5)]
        print('pixel MAE',np.round(scores,4),'mean',round(float(np.mean(scores)),4),flush=True)
        return float(np.mean(scores))
    print('Cube checkpoint')
    report(Calibration()(eyes))
    best = np.inf
    for widths in [(),(32,),(64,32)]:
        torch.manual_seed(1273)
        layers = []
        n = x.shape[-1]
        for width in widths:
            layers.extend((nn.Linear(n,width),nn.Tanh()))
            n = width
        net = nn.Sequential(*layers,nn.Linear(n,5)).to(device)
        opt = torch.optim.AdamW(net.parameters(),lr=.004)
        for _ in range(1800):
            batch = torch.randint(len(x),(2048,),device=device)
            pred = net(x[batch]).gather(1,ids[batch,None]).squeeze(1)
            loss = nn.functional.smooth_l1_loss(pred,y[batch],beta=.12)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        with torch.no_grad():
            result = net(test).cpu().numpy()
        print(widths)
        score = report(np.take_along_axis(result,labels[:,None,None,None],axis=-1)[...,0].clip(-1.,2.))
        if score<best:
            best = score
            data = dict(families=np.unique(family),selection=np.unique(other),depth=len(widths))
            for i,param in enumerate(net.parameters()):
                data[f'w{len(widths)}_{i}'] = param.detach().cpu().numpy()
    np.savez(out,**data)


def range_bias(panels,path=WEIGHTS):
    """Measure residual depth bias using labeled pose initialization on training data."""
    from course_hold import InertialTrack
    from projection import Vision
    from .cube_outline import Outline
    from .hull_audit import events,worker_log,recordings,conditions
    with np.load(path) as data:
        train_ids = set(data['families'])
    model = SurfaceCalibration(path)
    cam = Vision('warped','matched',1024,.25,3.)
    errors = {s:{} for s in SHAPES}
    for panel in panels:
        states,_,labels,_ = events(worker_log(panel))
        for e in recordings(panel):
            family = e['seed']%(61<<22)
            name = e['task']['lesson']
            if family not in train_ids or family in errors[name]:
                raise ValueError('Expected unique training swims')
            body,origin = InertialTrack(),np.zeros(3)
            tracker = Outline(projector=PROJECTORS[SHAPES.index(name)+1])
            tracker.blind_model = model
            images = np.load(e['source'],mmap_mode='r')
            # Force full sampling without applying the dense bias under study.
            for j in range(79):
                body.update(e['sensors'][j].numpy())
                origin += body.velocity*.05
                if j<78:
                    tracker.observe(images[j],body,origin,e['motion'][j],True,cam)
            tracker.tick = 78
            k = int(e['ack'][78])
            depth = (labels[k][3]-labels[k][0])/100.
            meta = conditions(e['seed'],'cube')
            tilt = np.radians(meta['tilt_deg'])
            axis = meta['spin_sign']*np.array([-np.cos(tilt),np.sin(tilt)])
            phase = np.arctan2(states[k][1:3]@axis,-states[k][0])
            tr = tracker.estimate(depth,axis,phase,2*np.pi/e['task']['spin'][0],cam,
                                  blind_origin=origin-body.velocity/48)
            if tr is None:
                raise ValueError('Missing training fit')
            errors[name][family] = tr.depth-depth
    if any(set(rows)!=train_ids for rows in errors.values()):
        raise ValueError('Incomplete training panel')
    return {s:round(float(np.median(list(rows.values()))),5) for s,rows in errors.items()}


class SurfaceCalibration(Calibration):
    def __init__(self,path=WEIGHTS):
        with np.load(path) as data:
            depth = int(data['depth'])
            selection = set(data['selection'])
        super().__init__(path,depth)
        self.families.update(selection)

    def __call__(self,edge,shape):
        if not 1<=shape<=len(SHAPES):
            raise ValueError('Unknown surface')
        x = features(edge)
        for w,b in self.layers[:-1]:
            x = np.tanh(x@w+b)
        w,b = self.layers[-1]
        return (x@w[:,shape-1]+b[shape-1]).clip(-1.,2.)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--validation',type=Path,nargs='+',required=True)
    parser.add_argument('--device',default='cuda')
    train(**vars(parser.parse_args()))
