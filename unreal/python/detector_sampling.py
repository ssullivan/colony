"""Standalone matched detector experiment. No control or navigation updates."""
import argparse
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import torch
from torch.nn import functional as F

from binocular import Rig
from course_hold import body_hash
from projection import Vision,rectify
from propulsion_report import events,first_touches
from rim_detector import prepare,peaks,load_detector
from score_coral import labels
from score_interception import direction
from train_rim import samples,loss


def textured(image,y):
    # Use only background pixels beyond the labeled object. Include
    # textured negatives where the label is hidden or outside the frame.
    x,yc,r,_,visible = y
    a = image[0].numpy()
    if visible:
        inner = 1.25*r+4.
        outer = max(2.2*r,inner+24.)
        i,j = np.ogrid[:256,:256]
        distance = (i-yc)**2+(j-x)**2
        use = (distance>=inner**2)&(distance<outer**2)
        if use.sum()<256:
            return False
    else:
        use = slice(None)
    dy,dx = np.gradient(a)
    return np.mean(np.maximum(abs(dx[use]),abs(dy[use]))>6.)>=.08


def fit(out,checkpoint,folders,steps):
    out.mkdir(parents=True,exist_ok=False)
    torch.set_num_threads(3)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)['rim_state']
    excluded = set(ck.get('val',[]))
    rows = [(s,x.byte(),y) for root in folders for s,x,y in samples(root,full=True)
            if s not in excluded and textured(x,y)]
    seeds,images,targets = zip(*rows)
    x = torch.stack(images)
    y = torch.tensor(np.asarray(targets),dtype=torch.float32)
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    meta = dict(source=body_hash(checkpoint),seeds=sorted(set(seeds)),steps=steps,
                frames=len(rows),positives=int(y[:,4].sum()),device=device,
                folders=[f.name for f in folders])
    print(meta,flush=True)
    if not 0<meta['positives']<len(rows):
        raise ValueError('Need positive and negative views')
    for width in (128,256):
        model = load_detector(ck).requires_grad_(True).train().to(device)
        rng = torch.Generator().manual_seed(1905)
        optimizer = torch.optim.AdamW(model.parameters(),lr=.0005)
        schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,steps)
        begin = perf_counter()
        for step in range(steps):
            ids = torch.randint(len(x),(16,),generator=rng)
            image,target = x[ids].float(),y[ids].clone()
            for axis in (0,1):
                if torch.rand((),generator=rng)<.5:
                    image = image.flip(-1-axis)
                    target[:,axis] = 255-target[:,axis]
            image = (image-128.)*(.8+.4*torch.rand(16,1,1,1,generator=rng))+128
            image = image.to(device)
            if width==128:
                image = F.avg_pool2d(image,2)
            value = loss(model(image),target.to(device))
            optimizer.zero_grad()
            value.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),5.,error_if_nonfinite=True)
            optimizer.step()
            schedule.step()
            if step%100==99:
                print(width,step+1,round(float(value.detach()),3),flush=True)
        torch.save(dict(model=model.cpu().state_dict(),width=width,meta=meta),out/f'rim-{width}.pt')
        print(width,round(perf_counter()-begin,2),'seconds',flush=True)
    (out/'training.json').write_text(json.dumps(meta,indent=2))


def test_pairs(root,excluded):
    spec = json.loads((root/'experiment.json').read_text())
    cfg = Vision(**spec['vision'])
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    if rig.toe:
        raise ValueError('Expected parallel eyes')
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,xyz,radii = events(log)
    touches = first_touches(log)
    truth = labels(root)
    for seed,*_ in spec['tasks']:
        if seed in excluded:
            raise ValueError('Training seed in detector test')
        # Both original arrival trials and newer boundary trials record
        # two arms. Each arm has its own eye poses and pre-contact span.
        for arm in spec.get('order',['DT'])[0]:
            traces = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
            frames = np.load(root/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)
            if len(frames)!=len(traces):
                raise ValueError('Missing eye frames')
            for image,row in zip(frames,traces):
                ack = row['ack']
                if ack in touches:
                    break
                n,yaw,pitch = truth[ack]
                v = xyz[ack]
                distance = np.linalg.norm(v[:3]-v[3:])/100.
                radius = .425 if spec.get('rotating') else radii[ack][0]/100.
                if n>280 or distance<1.:
                    continue
                # Same head-center and pinhole conventions as train_rim.
                ray = direction(np.radians([yaw,pitch]))
                mount = np.array([.12,0.,.02])
                b = mount@ray
                depth = np.sqrt(b*b+distance**2-mount@mount)-b
                rotation = rig.camera(row['pose'],0).numpy().T
                target = []
                for sign in (1.,-1.):
                    x,y,z = rotation@(ray*depth+[0.,sign*rig.baseline/2,0.])
                    if x<=radius:
                        break
                    center = 127.5+rig.focal*np.array([y,-z])/x
                    size = rig.focal*radius/x
                    if np.max(abs(center-127.5))+size>127.5:
                        break
                    target.append([*center,size])
                if len(target)==2:
                    yield rectify(image,cfg),np.array(target)


def performance(rows):
    truth = np.stack([r[0] for r in rows])
    candidates = np.stack([r[1] for r in rows])
    error = np.linalg.norm(candidates[:,:,:2]-truth[:,:,:2],axis=-1)
    hit = (candidates[:,:,3]>=.18)&(error<8.)
    pair = hit.all(1)
    small = truth[:,:,2].mean(1)<16.
    radius = abs(candidates[:,:,2]-truth[:,:,2])
    return dict(pairs=len(pair),localized=int(pair.sum()),small=int(small.sum()),
                localized_small=int(pair[small].sum()),
                radius_within_3px=int((pair&(radius.max(1)<=3.)).sum()),
                median_radius_error_px=float(np.median(radius[pair])) if pair.any() else None)


@torch.inference_mode()
def benchmark(out,checkpoint,roots):
    torch.set_num_threads(1)
    meta = json.loads((out/'training.json').read_text())
    if meta['source']!=body_hash(checkpoint):
        raise ValueError('Source detector does not match training')
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)['rim_state']
    excluded = set(meta['seeds'])|set(ck.get('seeds',[]))
    cases = {}
    for width in (128,256):
        tuned = torch.load(out/f'rim-{width}.pt',map_location='cpu',weights_only=True)
        if tuned['width']!=width or tuned['meta']!=meta:
            raise ValueError('Mismatched resolution or detector')
        cases[f'original_{width}'] = (load_detector(ck),width==256)
        cases[f'textured_{width}'] = (load_detector(tuned),width==256)
    report = {}
    for folder in roots:
        rows = {key:[] for key in cases}
        times = {key:[] for key in cases}
        for i,(pair,target) in enumerate(test_pairs(folder,excluded)):
            order = list(cases)
            for key in order[i%4:]+order[:i%4]:
                model,full = cases[key]
                start = perf_counter()
                output = peaks(model(prepare(pair,full)))[:,0].numpy()
                elapsed = (perf_counter()-start)*1000
                if i>=16:
                    times[key].append(elapsed)
                rows[key].append((target,output))
        results = {key:dict(**performance(data),p95_ms=float(np.percentile(times[key],95)))
                   for key,data in rows.items()}
        print(folder.name,results,flush=True)
        report[folder.name] = results
    (out/'test.json').write_text(json.dumps(report,indent=2,allow_nan=False))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('mode',choices=('fit','test'))
    p.add_argument('out',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    p.add_argument('--steps',type=int,default=300)
    args = p.parse_args()
    if args.mode=='fit':
        fit(args.out,args.checkpoint,args.roots,args.steps)
    else:
        benchmark(args.out,args.checkpoint,args.roots)
