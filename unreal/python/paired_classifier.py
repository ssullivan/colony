"""Reef-only continuation. Optimize the classifier and descriptor on equivalent crops."""
from copy import deepcopy
from pathlib import Path
import argparse
import json
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F

from identity_study import ShapeEncoder, load
from train_recognition import augment, CLASSES
from paired_detector import SEEDS


def data(root):
    rows=json.loads((root/'rows.json').read_text())
    paths=[root/mode for mode in ('uniform','warped')]
    if not all((p/'complete').exists() for p in paths):
        raise ValueError('Incomplete specimen capture')
    x=torch.tensor(np.stack([np.load(p/'crops.npy') for p in paths])).float()[:,:,None]
    if x.shape!=(2,len(rows),1,64,64):
        raise ValueError('Wrong crop layout')
    # The same camera and background are repeated across all kinds per trial.
    # A foreground reef can entirely hide the specimen. Drop the whole group
    # if two distinct labels produce effectively indistinguishable images.
    keep=np.ones(len(rows),bool)
    groups={}
    for j,row in enumerate(rows):
        key=tuple(row[k] for k in ('identity','small','outer','partial'))
        groups.setdefault(key,[]).append(j)
    for indices in groups.values():
        a,b=np.triu_indices(len(indices),1)
        ims=x[:,indices].flatten(2).numpy()
        if np.any((abs(ims[:,a]-ims[:,b])>5).sum(-1)<20):
            keep[indices]=False
    print("Removed near-duplicate specimen groups",int((~keep).sum()),"crops per camera",flush=True)
    x=x[:,keep]
    rows=[r for i,r in enumerate(rows) if keep[i]]
    x=(x-x.mean((-1,-2),keepdim=True))/x.std((-1,-2),keepdim=True).clamp_min(5)
    labels={k:torch.tensor([r[k] for r in rows]) for k in ['kind','small','outer','partial','identity']}
    for k in ['train','val','test']:
        labels[k]=torch.tensor([r['split']==k for r in rows])
    return x,labels


class Paired(nn.Module):
    def __init__(self,base,paired):
        super().__init__()
        self.net=deepcopy(base)
        self.stem=deepcopy(self.net.features[:3]) if paired else None

    def forward(self,x):
        if self.stem is None:
            return self.net(x)
        a,b=x.chunk(2)
        z=torch.cat([self.net.features[:3](a),self.stem(b)])
        h=self.net.features[3:-1](z)
        return self.net.head(self.net.features[-1](h)), F.normalize(self.net.shape(h))

    def package(self,threshold,seed,epoch):
        regular=deepcopy(self.net.state_dict())
        warp=deepcopy(self.net)
        if self.stem is not None:
            warp.features[:3].load_state_dict(self.stem.state_dict())
        return dict(state=regular,warped_state=warp.state_dict(),classes=CLASSES,
                    threshold=threshold[0],warped_threshold=threshold[1],epoch=epoch,
                    paired=self.stem is not None,seed=seed,crop='projected_box')


@torch.inference_mode()
def score(model,x,y,split,threshold=None):
    model.eval()
    mask=y[split]
    views=x[:,mask]
    pred=[]
    for batch in views.split(48,dim=1):
        logits,_=model(batch.flatten(0,1))
        pred.append(logits.softmax(-1).reshape(2,-1,len(CLASSES)))
    probs=torch.cat(pred,1)
    kind=y['kind'][mask]
    known=kind<len(CLASSES)
    stats={}
    cutoffs=[]
    for i,name in enumerate(('uniform','warped')):
        p,cls=probs[i].max(1)
        cutoff=(max(.8,float(p[known].quantile(.10,interpolation='lower')))
                if threshold is None else threshold[i])
        cutoffs.append(cutoff)
        ok=cls==kind
        keep=p>=cutoff
        counts=torch.bincount(kind[known]*5+cls[known],minlength=25).reshape(5,5)
        report=dict(top1=float(ok[known].float().mean()),
            correct_accepted=float((ok&keep)[known].float().mean()),
            unknown_accepted=float(keep[~known].float().mean()),threshold=cutoff,
            n=int(known.sum()),unknown=int((~known).sum()),confusion=counts.tolist())
        for k in ('small','outer','partial'):
            report[k]=float(ok[known&y[k][mask]].float().mean())
        stats[name]=report
    return stats,cutoffs


def fit(base,x,y,seed,paired):
    model=Paired(base,paired)
    torch.manual_seed(seed)
    ids=torch.where(y['train'])[0]
    opt=torch.optim.AdamW(model.parameters(),lr=.00032)
    best=-1.
    for epoch in range(1,13):
        model.train()
        for index in ids[torch.randperm(len(ids))].split(32):
            k=y['kind'][index]
            known=k<5
            logits,z=model(augment(x[:,index].flatten(0,1)))
            label=k.repeat(2)
            positive=known.repeat(2)
            loss=F.cross_entropy(logits[positive],label[positive],label_smoothing=.025)
            if (~positive).any():
                loss-=.3*logits[~positive].log_softmax(1).mean()
            if paired:
                a,b=z.chunk(2)
                sim=a@b.T/.13
                # Multiple views of one instance are not negatives.
                ids_here=100*k+y['identity'][index]
                matches=ids_here[:,None]==ids_here[None,:]
                target=matches.float()/matches.sum(1,keepdim=True)
                loss+=.065*(F.cross_entropy(sim,target)+F.cross_entropy(sim.T,target))
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        metrics,cutoffs=score(model,x,y,'val')
        quality=float(np.mean([a['top1']+.3*a['correct_accepted']-.25*a['unknown_accepted']
                               for a in metrics.values()]))
        if quality>best:
            best=quality
            chosen=model.package(cutoffs,seed,epoch)
            chosen['quality']=quality
    return chosen


def restore(state):
    base=ShapeEncoder()
    base.load_state_dict(state['state'])
    model=Paired(base,state['paired'])
    if model.stem is not None:
        base.load_state_dict(state['warped_state'])
        model.stem.load_state_dict(base.features[:3].state_dict())
    return model.eval()


def run(args):
    torch.set_num_threads(4)
    args.out.mkdir(parents=True,exist_ok=False)
    x,y=data(args.root)
    net,prior=load(args.base)
    if not isinstance(net,ShapeEncoder) or prior['classes']!=CLASSES:
        raise ValueError('Expected current identity-v4 checkpoint')
    states={}
    for arm in ('mixed','paired'):
        for seed in SEEDS:
            key=f'{arm}-{seed}'
            state=fit(net,x,y,seed,arm=='paired')
            torch.save(state,args.out/(key+'.pt'))
            states[key]=state
            print(key,state['epoch'],round(state['quality'],3),flush=True)
    selected=max((k for k in states if k.startswith('paired')),key=lambda k:states[k]['quality'])
    torch.save(states[selected],args.out/'paired.pt')
    old=Paired(net,False)
    stats={'current':score(old,x,y,'test',[max(.80,prior['threshold'])]*2)[0]}
    _,cal=score(old,x,y,'val')
    stats['current_recalibrated']=score(old,x,y,'test',cal)[0]
    for k,state in states.items():
        stats[k]=score(restore(state),x,y,'test',[state['threshold'],state['warped_threshold']])[0]
    (args.out/'report.json').write_text(json.dumps(dict(selected=selected,metrics=stats),indent=2))
    print('Validation-selected paired checkpoint',selected,flush=True)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('root',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--base',type=Path,default=Path('python/runs/identity-v4/best.pt'))
    run(ap.parse_args())
