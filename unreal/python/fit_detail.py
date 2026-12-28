"""Matched practice for the fixation map, with or without retinal detail."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from gaze import restore_gaze,X,Y,TAN
from retina import coarse,subtile
from focus import objective,center_labels


def read_pair(path):
    with np.load(path) as data:
        packed = torch.cat([torch.from_numpy(data[key]) for key in ("sphere","pattern")]).float()
    views = coarse(packed)
    detail = subtile(packed)
    a,b = views.chunk(2)
    # Image differences are labels only. Isolate the strongest contiguous
    # patch to reduce the influence of separate shadows on the sea floor.
    change = (a-b).abs().amax(1)>.07
    support = F.avg_pool2d(change[:,None].float(),5,1,2)[:,0]
    loc = support.flatten(1).argmax(1)
    xx = X-X.flatten()[loc,None,None]
    yy = Y-Y.flatten()[loc,None,None]
    local = change & ((xx.square()+yy.square())<=(7/16)**2)
    center = center_labels(local)
    # Compare both views to the same optical reference. Low support is
    # ambiguous, rather than proof that nothing was in view.
    empty = (change.sum((1,2))==0)
    return views,detail,center.repeat(2,1,1),empty.repeat(2)


def mirror(views,detail,labels):
    # Mirror each retina, reverse the two eyes and swap left/right quadrants.
    order = [6,5,8,7,9,1,0,3,2,4]
    return views.flip((1,-1)),detail[:,order].flip(-1),labels.flip(-1)


def train(models,paths,steps):
    x,d,y,empty = [torch.cat(t) for t in zip(*(read_pair(p) for p in paths))]
    positive = torch.where(y.any((1,2)))[0]
    negative = torch.where(empty)[0]
    if not len(positive) or not len(negative):
        raise ValueError("Training requires paired detections and unchanged frames")
    print("Training frames with and without optical evidence",len(positive),len(negative),flush=True)
    opts = [torch.optim.AdamW(m.parameters(),lr=.00065) for m in models]
    gen = torch.Generator().manual_seed(94519)
    for step in range(steps):
        ids = torch.cat([choices[torch.randint(len(choices),(n,),generator=gen)]
                         for choices,n in [(positive,12),(negative,6)]])
        a,b,c = x[ids],d[ids],y[ids]
        if torch.rand((),generator=gen)<.5:
            a,b,c = mirror(a,b,c)
        losses = []
        for m,opt in zip(models,opts):
            # Use dense logits for fitting. Inference keeps the local peak.
            logits = m.net[-1](m.features(a,b))[:,0]
            loss = objective(logits,c)
            opt.zero_grad()
            loss.backward()
            opt.step()
            losses.append(round(loss.item(),5))
        if step%100==0:
            print(step,losses,flush=True)


@torch.no_grad()
def measure(model,data):
    x,d,y,empty = data
    weights = (model(x,d).sigmoid()-.77).relu()
    mass = weights.sum((1,2))
    seen = mass>1.575
    visible = y.any((1,2))

    def angle(w):
        xy = torch.stack([(w*grid).sum((1,2))/w.sum((1,2)).clamp_min(.01) for grid in (X,Y)],1)
        return torch.atan(xy*TAN)
    err = torch.rad2deg((angle(weights)-angle(y)).norm(dim=-1))
    return torch.stack([torch.stack([z.sum() for z in arm]) for arm in zip(*[
        value.chunk(2) for value in (visible,visible&seen,visible&seen&(err<8),empty,empty&seen)])])


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("folder",type=Path)
    p.add_argument("--steps",type=int,default=600)
    p.add_argument("--training",type=int,default=12)
    p.add_argument("--score",action="store_true")
    args = p.parse_args()
    torch.set_num_threads(2)
    torch.manual_seed(907)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    paths = sorted(args.folder.glob("*.npz"))
    if len(paths)<args.training or not ck.get("gaze"):
        raise ValueError("Missing recordings or trained gaze")
    outputs = [args.folder/f"gaze-{name}.pt" for name in ("coarse","detail")]
    if args.score:
        if len(paths)<=args.training:
            raise ValueError("Missing reserved recordings")
        models = [restore_gaze(dict(gaze=torch.load(f,map_location="cpu",weights_only=True))) for f in outputs]
    else:
        models = [restore_gaze(ck) for _ in outputs]
        if hasattr(models[0],"fine"):
            raise ValueError("Start both arms from the same coarse model")
        models[1].enable_detail()
        train(models,paths[:args.training],args.steps)
        for m,out in zip(models,outputs):
            torch.save(m.state_dict(),out)
    if args.score:
        totals = torch.zeros(3,2,5,dtype=torch.long)
        models = [restore_gaze(ck)]+models
        for path in paths[args.training:]:
            data = read_pair(path)
            scores = torch.stack([measure(m,data) for m in models])
            print(path.stem,scores.tolist(),flush=True)
            totals += scores
        print("Each row: evidence, detected, within 8 deg, unchanged, responses on unchanged")
        for name,scores in zip(("original","coarse","detail"),totals):
            print(name,"sphere, pattern",scores.tolist(),flush=True)
