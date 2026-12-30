"""Offline labels only. Never imported by the live controller."""
import argparse
import json
import re
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from score_coral import labels
from score_interception import direction
from binocular import Rig
from directional_policy import VISION
from projection import rectify
from rim_detector import RimNet,prepare,peaks,grid_size


def samples(folder,full=False):
    rig = Rig()
    truth = labels(folder)
    text = next(folder.glob('worker-*.log')).read_text(errors='replace')
    radii = {int(a):float(r)*.01 for a,r in re.findall(r'MULTI_RADIUS (\d+) ([.\d]+)',text)}
    paths = list(folder.glob('gaze-*-learned.json')) or list(folder.glob('gaze-*-directional.json'))
    for p in sorted(paths):
        data = json.loads(p.read_text())
        frames = np.load(p.with_suffix('.npy'),mmap_mode='r')
        for i,row in enumerate(data['diagnostic'][:len(frames)]):
            ack = row['ack']
            n,yaw,pitch = truth[ack]
            ray = direction(np.radians([yaw,pitch]))
            mount = np.array([.12,0.,.02])
            b = mount@ray
            depth = np.sqrt(max(0.,b*b+row['distance']**2-mount@mount))-b
            radius = radii.get(ack,.425)
            if depth<radius*1.15 or 280<n<512:
                continue
            rotation = rig.camera(row['pose'],0).numpy().T
            pair = prepare(rectify(frames[i],VISION),full)
            for side,sign in enumerate([1.,-1.]):
                x,y,z = rotation@(ray*depth+[0.,sign*.03,0.])
                center = np.array([127.5,127.5])+rig.focal*np.array([y,-z])/max(.01,x)
                valid = x>.1 and n<=280 and np.max(abs(center-127.5))<127.
                if not valid and i%5:
                    continue
                scale = rig.focal*radius/max(x,.1)
                yield data['seed'],pair[side], [*center.clip(0,255),min(scale,144.),float(data['beacon']==193),float(valid)]


def loss(out,y):
    # Soft shoulder around center, focal loss for background.
    width,step = grid_size(out)
    centers = (y[:,:2]-(step-1)*.5)/step
    j = centers.round().long().clamp(0,width-1)
    pred = out[torch.arange(len(y),device=y.device),:,j[:,1],j[:,0]]
    good = y[:,4]
    count = good.sum().clamp_min(1.)
    heat = out[:,0]
    xy = torch.arange(width,device=y.device)
    d = (xy[None,:]-centers[:,0,None]).square()[:,None,:]+(xy[None,:]-centers[:,1,None]).square()[:,:,None]
    neg = (1-good[:,None,None]*torch.exp(-d/3)).pow(4)
    bg = (F.softplus(heat)*heat.sigmoid().square()*neg).sum()
    pos = F.softplus(-pred[:,0])*pred[:,0].neg().sigmoid().square()
    offset = (pred[:,1:3]-(centers-j)).square().sum(1)
    size = (pred[:,3]-torch.log(y[:,2]/(2*step))).square()
    ring = F.binary_cross_entropy_with_logits(pred[:,4],y[:,3],reduction='none')
    return (bg+((pos+2*offset+size+.25*ring)*good).sum())/count


def fit_drive(folders,excluded):
    inputs,outputs = [],[]
    for folder in folders:
        for p in folder.glob('gaze-*-learned.json'):
            data = json.loads(p.read_text())
            if data['seed'] in excluded:
                continue
            rows = data['diagnostic']
            x = np.array([r['viewpoint']['body'] for r in rows])
            speed = np.linalg.norm(np.diff(x,axis=0),axis=1)/.05
            for i in range(1,len(speed)):
                if rows[i]['contacts_after'] or rows[i]['speed']<0 or abs(speed[i]-speed[i-1])>.25:
                    continue
                inputs.append([speed[i-1],rows[i]['speed']])
                outputs.append(speed[i])
    retain,gain = np.linalg.lstsq(inputs,outputs,rcond=None)[0]
    print('drive',retain,gain,flush=True)
    if not (0<retain<1 and 0<gain<1):
        raise ValueError('Unstable drive fit')
    return [float(retain),float(gain)]


def train(out,folders,steps=1400):
    torch.manual_seed(415)
    torch.set_num_threads(4)
    data = [item for folder in folders for item in samples(folder)]
    seeds,x,y = zip(*data)
    x,y = torch.stack(x),torch.tensor(np.asarray(y),dtype=torch.float32)
    valid = set(sorted(set(seeds))[-2:])
    train = torch.tensor([i for i,s in enumerate(seeds) if s not in valid])
    test = torch.tensor([i for i,s in enumerate(seeds) if s in valid])
    print('frames',len(train),len(test),valid,flush=True)
    drive = fit_drive(folders,valid)
    model = RimNet()
    opt = torch.optim.AdamW(model.parameters(),lr=.003)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(opt,.003,total_steps=steps,pct_start=.08)
    best = -1.
    for step in range(1,steps+1):
        ids = train[torch.randint(len(train),(16,))]
        batch,target = x[ids],y[ids]
        for axis in (0,1):
            if torch.rand(())<.5:
                batch = batch.flip(-1-axis)
                target[:,axis] = 255.-target[:,axis]
        batch = (batch-128)*(.75+.5*torch.rand(16,1,1,1))+128+12*torch.randn(16,1,1,1)
        error = loss(model(batch),target)
        opt.zero_grad()
        error.backward()
        opt.step()
        scheduler.step()
        if step%100==0:
            model.eval()
            with torch.no_grad():
                a = torch.cat([peaks(model(x[k]))[:,0] for k in test.split(32)])
                b = y[test]
                correct = (a[:,:2]-b[:,:2]).norm(dim=1)<8.
                hit = (a[:,3]>.30)&correct&(b[:,4]>0)
                f1 = float(2*hit.sum()/((a[:,3]>.30).sum()+b[:,4].sum()))
                print(step,round(float(error.detach()),3),round(f1,3),int(hit.sum()),flush=True)
                if f1>best:
                    best = f1
                    torch.save(dict(model=model.state_dict(),drive=drive,seeds=sorted(set(seeds)),val=sorted(valid),f1=f1,step=step),out)
            model.train()


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('folders',type=Path,nargs='+')
    train(**vars(p.parse_args()))
