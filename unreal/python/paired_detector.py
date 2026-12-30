"""Recognition only. No policy, motor controller or simulator in the optimizer."""
import argparse
from dataclasses import asdict
from pathlib import Path
import json
import time
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from projection import Vision, rectilinear_uv_to_retinal_uv, retinal_uv_to_rectilinear_uv

WARP = Vision("warped","uniform",1024,.25,3.)
SEEDS = (337,451,682)


def block(a,b,s=1,k=3):
    return nn.Sequential(nn.Conv2d(a,b,k,s,k//2,bias=False),nn.BatchNorm2d(b),nn.SiLU())


class Detector(nn.Module):
    """One input at inference. D/E specialize the first convolution by optics."""
    def __init__(self,arm):
        super().__init__()
        self.arm = arm
        self.stem = block(1,8,2,5)
        self.shared = nn.Sequential(block(8,16,2),block(16,16),block(16,24),block(24,24))
        self.out = nn.Conv2d(24,1,1)
        if arm in 'DE':
            from copy import deepcopy
            self.warp = deepcopy(self.stem)

    def forward(self,x,view):
        if self.arm in 'DE' and view=='both':
            a,b=x.chunk(2)
            y=torch.cat([self.stem(a),self.warp(b)])
        elif self.arm in 'DE' and view=='warped':
            y=self.warp(x)
        else:
            y=self.stem(x)
        z=self.shared(y)
        return self.out(z)[:,0],z


def load_data(root):
    rows=json.loads((root/'rows.json').read_text())
    views = [root/m for m in ('uniform','warped')]
    a,b=[np.load(f/'blocked.npy') for f in views]
    np.testing.assert_array_equal(a,b)
    assert len(a)==len(rows)
    # Same selection for both projections. Up to 75% occlusion.
    ids=np.flatnonzero(a<=96)
    pairs=np.stack([np.load(f/'eyes.npy',mmap_mode='r')[ids] for f in views])
    pos=np.array([[r['x'],r['y']] for r in rows])[ids]
    uv=(pos+.5)/256
    centers=torch.tensor(np.stack([uv,rectilinear_uv_to_retinal_uv(uv,WARP)])*2-1,dtype=torch.float32)
    # Full field, fixed half-resolution prefilter for all arms.
    x=torch.from_numpy(pairs).flatten(0,2)
    images=torch.cat([F.avg_pool2d(chunk[:,None].float(),2) for chunk in x.split(128)])
    images=((images-150)/40).reshape(2,len(ids),2,1,128,128)
    labels={key:np.array([rows[i][key] for i in ids]) for key in ('small','outer','split','reef')}
    labels['partial']=a[ids]>=32
    labels['clear']=a[ids]==0
    labels['index']=ids
    return images,centers,labels


def grid(n):
    x=(torch.arange(n)+.5)*2/n-1
    return torch.stack(torch.meshgrid(x,x,indexing='xy'),-1)


GRID=grid(128)
# First output cell centered on the first prefiltered input pixel.
CELLS=grid(32)-3/128


def lens(x,centers,k):
    # Inverse sampling grid, with labels moved by the numerical inverse.
    src=GRID[None]*(1+k[:,None,None,None]*GRID.square().mean(-1)[None,:,:,None])
    z=centers.clone()
    for _ in range(8):
        z=centers/(1+k[:,None]*z.square().mean(1,keepdim=True))
    return F.grid_sample(x,src,align_corners=False,padding_mode='border'),z


def loss_fn(logits,z,centers,present,paired):
    distance=(CELLS[None]-centers[:,None,None]).square().sum(-1)
    nearest=distance.flatten(1).argmin(1)
    scores=logits.flatten(1)
    pos=scores.gather(1,nearest[:,None]).flatten()
    ignore=(distance.flatten(1)<(.085**2))&present[:,None]
    neg=scores.masked_fill(ignore,-50)
    # Dense focal supervision first. Hardest-only mining collapses to a
    # spatially constant response before a detector has learned its positives.
    foreground=F.softplus(-pos[present])*torch.sigmoid(-pos[present]).square()
    background=F.softplus(neg)*torch.sigmoid(neg).square()
    counterfactual=F.softplus(pos[~present])*torch.sigmoid(pos[~present]).square()
    loss=foreground.mean()+6*background.mean()+.5*counterfactual.mean()
    if paired:
        # Corresponding retinal locations, including target-free counterfactuals.
        at=z.flatten(2)[torch.arange(len(z)),:,nearest]
        a,b=F.normalize(at,dim=1).chunk(2)
        contrast=a@b.T/.15
        labels=torch.arange(len(a))
        loss=loss+.09*(F.cross_entropy(contrast,labels)+F.cross_entropy(contrast.T,labels))
    return loss


def train(data,arm,seed,steps):
    torch.manual_seed(seed)
    model=Detector(arm).to(memory_format=torch.channels_last)
    rng=torch.Generator().manual_seed(seed+1)
    opt=torch.optim.AdamW(model.parameters(),lr=.0025)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.0003)
    x,centers,labels=data
    ids=torch.tensor(np.flatnonzero(labels['split']=='train'))
    for _ in range(steps):
        # 8 scenes with and without target, twice. Same unique scenes in all arms.
        batch=ids[torch.randperm(len(ids),generator=rng)[:8]].repeat_interleave(2).repeat(2)
        hidden=torch.arange(32)%2
        view=torch.arange(32)//16
        if arm in 'AB':
            view.fill_(int(arm=='B'))
        img=x[view,batch,hidden]
        xy=centers[view,batch]
        flip=(torch.randint(2,(16,1),generator=rng)*2-1).repeat(2,1)
        img=torch.where((flip<0)[:,:,None,None],img.flip(-1),img)
        xy[:,0]*=flip[:,0]
        k=torch.rand(32,generator=rng)*.28-.11
        if arm=='E':
            img,xy=lens(img,xy,k)
        gain,shift=torch.rand((2,32,1,1,1),generator=rng)
        img=img*(.83+.34*gain)+.6*shift-.3
        score,z=model(img.contiguous(memory_format=torch.channels_last),'both')
        loss=loss_fn(score,z,xy,hidden==0,arm in 'DE')
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        schedule.step()
    return model.eval()


def locations(logits,warped):
    score,idx=logits.flatten(1).max(1)
    uv=(CELLS.flatten(0,1)[idx].numpy()+1)/2
    if warped:
        uv=retinal_uv_to_rectilinear_uv(uv,WARP)
    return score.numpy(),uv


def rays(uv):
    r=np.column_stack([np.ones(len(uv)),(2*uv-1)*np.tan(np.deg2rad(42.5))])
    return r/np.linalg.norm(r,axis=1,keepdims=True)


@torch.inference_mode()
def evaluate(model,data):
    x,centers,labels=data
    keep=labels['split']!='train'
    val=labels['split'][keep]=='val'
    truth=rays((centers[0,keep].numpy()+1)/2)
    metrics={}
    predictions={}
    for v,mode in enumerate(('uniform','warped')):
        raw=x[v,keep].flatten(0,1)
        scores=torch.cat([model(chunk.contiguous(memory_format=torch.channels_last),mode)[0]
                          for chunk in raw.split(64)])
        conf,uv=locations(scores[::2],v)
        background=scores[1::2].flatten(1).amax(1).numpy()
        angle=np.degrees(np.arccos(np.clip((rays(uv)*truth).sum(1),-1,1)))
        # Set one threshold per camera from target-absent validation frames.
        threshold=float(np.quantile(background[val],.95,method='higher'))
        correct=(angle<=4)&(conf>threshold)
        stats=dict(threshold=threshold,validation=float(correct[val].mean()),
                   false_alarm=float((background[~val]>threshold).mean()))
        for k in ('all','small','outer','partial','clear','hard'):
            use=~val
            if k=='hard':
                use=use&labels['small'][keep]&labels['outer'][keep]&labels['partial'][keep]
            elif k!='all':
                use=use&labels[k][keep]
            stats[k]=dict(n=int(use.sum()),recall=float(correct[use].mean()),
                          localization=float((angle[use]<=4).mean()))
        metrics[mode]=stats
        predictions[mode]=np.column_stack([labels['index'][keep],conf,background,angle,correct,uv])
    return metrics,predictions


def run(args):
    torch.set_num_threads(args.threads)
    args.out.mkdir(parents=True,exist_ok=True)
    data=load_data(args.root)
    reports={}
    for arm in args.arms:
        for seed in args.seeds:
            key=f'{arm}-{seed}'
            path=args.out/(key+'.pt')
            if path.exists():
                state=torch.load(path,weights_only=True)
                if state['steps']!=args.steps:
                    raise ValueError('Use another output directory for a new budget')
                reports[key]=state['metrics']
                continue
            t=time.monotonic()
            model=train(data,arm,seed,args.steps)
            metrics,pred=evaluate(model,data)
            reports[key]=metrics
            torch.save(dict(state=model.state_dict(),arm=arm,seed=seed,steps=args.steps,
                            metrics=metrics,warp=asdict(WARP),source=str(args.root)),path)
            np.savez(path.with_suffix('.npz'),**pred)
            print(key,round(time.monotonic()-t,1),
                  [round(m['all']['recall'],3) for m in metrics.values()],flush=True)
    (args.out/'metrics.json').write_text(json.dumps(reports,indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--steps',type=int,default=360)
    p.add_argument('--threads',type=int,default=4)
    p.add_argument('--seeds',type=int,nargs='+',default=list(SEEDS))
    p.add_argument('--arms',default='ABCDE')
    run(p.parse_args())
