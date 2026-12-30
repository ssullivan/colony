"""Offline contour supervision from textured reef recordings, never live labels."""
import argparse
import copy
import json
from pathlib import Path
import numpy as np
import torch

from boundary import BoundaryNet,VERSION
from course_hold import body_hash
from detector_sampling import textured,test_pairs
from train_rim import samples
from directional_policy import VISION
from dataclasses import asdict


def dataset(rows):
    images,boxes = zip(*rows)
    return torch.stack(images),torch.tensor(np.asarray(boxes),dtype=torch.float32)


def examples(model,data,count,rng):
    images,y = data
    ids = torch.randint(len(images),(count,),generator=rng)
    frames,labels = images[ids].float(),y[ids]
    def random(n):
        return torch.rand(count,n,generator=rng)
    # Reproduce errors in center, scale and brightness from a rough detection.
    center = labels[:,:2]
    radius = labels[:,2:3]
    valid = labels[:,4:5]>0
    guess = center+(random(2)-.5)*(.47*radius+2.)
    scale = radius*(.70+.72*random(1))
    boxes = torch.cat((guess,scale),1)
    background = torch.cat((35.+186.*random(2),8.+40.*random(1)),1)
    boxes = torch.where(valid,boxes,background)
    delta = boxes[:,None,:2]-center[:,None]
    dot = (delta*model.rays).sum(-1)
    # Positive labels are the outer intersection. A torus hole is not an edge target.
    distance = -dot+(dot**2+radius**2-delta.square().sum(-1)).clamp_min(0).sqrt()
    uv = boxes[:,None,:2]+distance[...,None]*model.rays
    visible = valid & (uv>=1.).all(-1) & (uv<=254.).all(-1)
    rho = distance/boxes[:,2:3]
    visible &= (rho>model.rho[0])&(rho<model.rho[-1])
    z = (rho[...,None]-model.rho)/.045
    edge = (-.5*z.square()).softmax(-1)*visible[...,None]
    target = torch.cat((edge,(~visible)[...,None].float()),-1)
    frames = (frames-128.)*(.75+.50*random(1)[:,:,None,None])+118.+20*random(1)[:,:,None,None]
    return frames,boxes,target


def train(out,checkpoint,folders,steps,resume=None,swims=None):
    if out.exists() or steps<1:
        raise ValueError('Choose a fresh output file and positive step count')
    torch.set_num_threads(3)
    torch.manual_seed(2301)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    if ck['vision']!=asdict(VISION):
        raise ValueError('Check optical calibration of the training recordings')
    excluded = set(ck['rim_state'].get('val',[]))
    rows = [(seed,x.byte(),y) for folder in folders for seed,x,y in samples(folder,full=True)
            if textured(x,y) and (not y[4] or 5.<=y[2]<=92.)]
    seeds = set(s for s,_,_ in rows)
    valid = seeds&excluded or set(sorted(seeds)[-2:])
    training = seeds-valid
    if not training or not valid:
        raise ValueError('Need separate textured training and validation reefs')
    fit = [(x,y) for s,x,y in rows if s in training]
    test = [(x,y) for s,x,y in rows if s in valid]
    extra = []
    for root in swims or []:
        spec = json.loads((root/'experiment.json').read_text())
        if (not spec['coral'] or not spec.get('pulse_only') or spec['vision']!=ck['vision']
                or spec['source']!=body_hash(checkpoint)):
            raise ValueError('Expected compatible pulse-only reef recordings')
        for images,boxes in test_pairs(root,valid):
            for image,box in zip(images,boxes):
                y = [*box,0.,1.]
                x = torch.from_numpy(image[None])
                if textured(x,y):
                    extra.append((x,y))
        training.update(task[0] for task in spec['tasks'])
    if swims and not extra:
        raise ValueError('No additional textured swims')
    train_set = dataset(fit+extra)
    val_set = dataset(test)
    model = BoundaryNet()
    optimizer = torch.optim.AdamW(model.parameters(),lr=.003)
    rng = torch.Generator().manual_seed(9201)
    meta = dict(version=VERSION,source=body_hash(checkpoint),vision=ck['vision'],
                training=sorted(training),validation=sorted(valid),updates=steps,
                frames=len(fit)+len(extra),validation_frames=len(test),swim_frames=len(extra),
                roots=[f.name for f in folders+list(swims or [])])
    if resume:
        state = torch.load(resume,map_location='cpu',weights_only=True)
        old = state['meta']
        if (any(old[k]!=meta[k] for k in ('version','source','vision','validation'))
                or not set(old['training']).issubset(training)):
            raise ValueError('Incompatible training split or parent model')
        model.load_state_dict(state['model'])
        optimizer.load_state_dict(state['optimizer'])
        rng.set_state(state['rng'])
        optimizer.param_groups[0]['lr'] = .0009
        meta.update(parent=body_hash(resume),previous_updates=old['selected_update'])
    print('split',meta,flush=True)
    validation_rng = torch.Generator().manual_seed(3901)
    batches = [examples(model,val_set,32,validation_rng) for _ in range(8)]
    @torch.no_grad()
    def evaluate():
        losses,correct,visible,reject,bg = [],0,0,0,0
        for image,boxes,target in batches:
            logits = model(image,boxes)
            losses.append(float(-(target*logits.log_softmax(-1)).sum(-1).mean()))
            k,j = logits.argmax(-1),target.argmax(-1)
            mask = j<len(model.rho)
            visible += int(mask.sum())
            correct += int((mask & (k<len(model.rho)) & ((k-j).abs()<=2)).sum())
            bg += int((~mask).sum())
            reject += int(((~mask)&(k==len(model.rho))).sum())
        return dict(loss=float(np.mean(losses)),near_edge=correct/max(1,visible),rejected=reject/max(1,bg))
    meta['initial'] = evaluate()
    best = None
    for i in range(steps+1):
        if i%50==0 or i==steps:
            stats = evaluate() if i else meta['initial']
            print(i,stats,flush=True)
            if best is None or stats['loss']<best['meta']['best']['loss']:
                chosen = dict(meta,best=stats,selected_update=i+meta.get('previous_updates',0))
                best = copy.deepcopy(dict(model=model.state_dict(),optimizer=optimizer.state_dict(),
                                          rng=rng.get_state(),meta=chosen))
        if i<steps:
            image,boxes,target = examples(model,train_set,24,rng)
            loss = -(target*model(image,boxes).log_softmax(-1)).sum(-1).mean()
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),3.,error_if_nonfinite=True)
            optimizer.step()
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(best,out)
    out.with_suffix('.json').write_text(json.dumps(best['meta'],indent=2,allow_nan=False))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('folders',type=Path,nargs='+')
    p.add_argument('--steps',type=int,default=600)
    p.add_argument('--resume',type=Path)
    p.add_argument('--swims',nargs='+',type=Path)
    train(**vars(p.parse_args()))
