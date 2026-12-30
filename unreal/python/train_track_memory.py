"""Train motion memory on complete, seed-separated sensor histories."""
import argparse
import copy
import json
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from track_memory import MotionMemory,ORIGIN,MAX_GAP,observation
from train_physical_intercept import read_trial,episode


def dataset(roots):
    groups = [[],[]]
    held,seeds = set(),set()
    source = None
    for root in roots:
        spec,table,events,log = read_trial(root)
        if source is not None and source!=spec['source']:
            raise ValueError('Incompatible base fish')
        source = spec['source']
        arms = 'ABCD' if spec.get('dynamics') else ('joint',)
        if spec.get('memory'):
            arms = ('D','memory') if spec.get('gap_only') else ('current','D','memory')
        if spec.get('timing'):
            arms = ('baseline','timing')
        if spec.get('replan'):
            arms = ('timing','replan')
        for i,(seed,path,shape) in enumerate(spec['tasks']):
            if seed in seeds:
                raise ValueError('Repeated seed')
            seeds.add(seed)
            validation = i in (1,2,5,6,9,21)
            if validation:
                held.add(seed)
            for arm in arms:
                rows,truth,tick,_ = episode(root,seed,shape,arm,table,events,log)
                end = tick or len(rows)
                obs = np.stack([observation(r['prediction']) for r in rows])
                body = np.array([r['viewpoint']['body'] for r in rows])
                idx = np.arange(len(rows))[:,None]+np.arange(0,51,5)
                target = truth[idx.clip(max=end),1]+(body-truth[:-1,0]-ORIGIN)[:,None]
                groups[int(validation)].append((obs,target,idx<=end))
    def pack(items):
        return [torch.tensor(np.stack(x),dtype=torch.float32) for x in zip(*items)]
    return *map(pack,groups),dict(source=source,seeds=sorted(seeds),validation=sorted(held))


def valid(seq):
    tick = torch.arange(seq.size(1))
    mask = seq[:,:,4]
    gap = tick-(mask*tick).cummax(1).values
    return (mask.cumsum(1)>=6)&(gap<=MAX_GAP),gap


def fit(out,roots,epochs=85,resume=None):
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(129)
    torch.set_num_threads(2)
    train,val,meta = dataset(roots)
    model = MotionMemory()
    if resume:
        from hashlib import sha256
        parent = torch.load(resume,map_location='cpu',weights_only=True)
        old = parent['meta']
        previous = set(old['seeds'])
        if (old['source']!=meta['source'] or not previous.issubset(meta['seeds'])
                or previous.intersection(meta['validation'])!=set(old['validation'])):
            raise ValueError('Incompatible source or validation split')
        model.load_state_dict(parent['weights'])
        meta.update(parent=sha256(resume.read_bytes()).hexdigest(),gap_only=True)
    opt = torch.optim.AdamW(model.parameters(),lr=.0005 if resume else .004)
    best = float('inf')
    for e in range(epochs):
        for ids in torch.randperm(len(train[0])).split(18):
            x,y,mask = [v[ids] for v in train]
            signs = torch.randint(2,(len(ids),1,3))*2.-1
            signs[:,:,0] = 1.
            x[:,:,:3] *= signs
            y *= signs.unsqueeze(2)
            # Random short blind intervals and independent missed frames.
            start = torch.randint(15,193,(len(ids),2,1))
            d = torch.arange(x.size(1))-start
            blind = ((d>=0)&(d<torch.randint(1,22,start.shape))).any(1)
            x[blind|(torch.rand_like(x[:,:,0])<.05)] = 0.
            ok,gap = valid(x)
            weights = mask*ok[:,:,None]*(1.+(gap[:,:,None]>=5))
            if resume:
                weights *= (gap>0)[:,:,None]
            pred,err,_ = model(x)
            dist = (pred-y).norm(dim=-1)
            reg = F.smooth_l1_loss(pred,y,beta=.1,reduction='none').sum(-1)
            uncertainty = (err-dist[:,:,0].detach()).square()
            loss = (weights*(reg+.2*uncertainty[:,:,None])).sum()/weights.sum()
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
        with torch.no_grad():
            x,y,mask = val
            ok,gap = valid(x)
            pred,_,_ = model(x)
            dist = (pred-y).norm(dim=-1)
            eligible = ok & (gap>0) if resume else ok
            score = (dist[(mask>0)&eligible[:,:,None]].mean()
                     +dist[:,:,0][ok&(gap>=5)&(mask[:,:,0]>0)].mean())
            if score<best:
                best,best_weights,epoch = float(score),copy.deepcopy(model.state_dict()),e+1
        if e%10==9:
            print(e+1,best,flush=True)
    model.load_state_dict(best_weights)
    with torch.no_grad():
        pred,_,_ = model(x)
        err = (pred-y).norm(dim=-1)
        missing = ok&(gap>=5)&(mask[:,:,0]>0)
        last = (x[:,:,4]*torch.arange(x.size(1))).cummax(1).values.long()
        frozen = torch.gather(x[:,:,:3],1,last[:,:,None].expand(-1,-1,3))
        meta.update(epoch=epoch,train=len(train[0]),val=len(val[0]),gaps=int(missing.sum()),
                    held_m=float((frozen-y[:,:,0]).norm(dim=-1)[missing].mean()),
                    memory_m=float(err[:,:,0][missing].mean()))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=best_weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(meta)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('roots',nargs='+',type=Path)
    p.add_argument('--resume',type=Path)
    p.add_argument('--epochs',type=int,default=85)
    fit(**vars(p.parse_args()))
