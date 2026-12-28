"""Hard-negative camera training and optical localization audit."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from gaze import restore_gaze,X,Y,TAN
from study import pool


def clips(folder):
    paths = folder if isinstance(folder,list) else sorted(folder.glob("*.npz"))
    for path in paths:
        with np.load(path) as d:
            if "valid" in d:
                valid = d["valid"]
                if not valid.any():
                    continue
                yield torch.from_numpy(d["x"][valid]),torch.from_numpy(d["background"][valid])
            else:
                seed,side,_ = path.stem.split("_")
                if int(side):
                    with np.load(folder/f"{seed}_0_0.npz") as ref:
                        yield pool(d["eyes"]),pool(ref["eyes"])


def mask(x,blank,bright=False):
    # A hidden sphere also removes its shadow. For the bright sphere swim
    # diagnostic, use positive changes only. Patterned bench targets vary in tone.
    if bright:
        return (x-blank).amax(1)>.07
    return (x-blank).abs().amax(1)>.07


def fit(model,folders,steps,absolute_swims=False):
    data = []
    for folder in folders:
        pairs = list(clips(folder))
        x,b = [torch.cat(v) for v in zip(*pairs)]
        y = F.max_pool2d(mask(x,b,isinstance(folder,list) and not absolute_swims).float()[:,None],3,1,1)[:,0]
        data.append((x,b,y))
    opt = torch.optim.AdamW(model.parameters(),lr=.00045)
    for step in range(steps):
        x,b,y = data[step%len(data)]
        ids = torch.randint(len(x),(16,))
        a = torch.cat((x[ids],b[ids[:8]]))
        labels = torch.cat((y[ids],torch.zeros_like(y[ids[:8]])))
        if torch.rand(())<.5:
            a,labels = a.flip(-1).flip(1),labels.flip(-1)
        logits = model(a)
        # Mine the most tempting reef pixels in each frame, including blanks.
        loss = F.binary_cross_entropy_with_logits(logits,labels,pos_weight=torch.tensor(6.))
        negative = F.softplus(logits)*(1-labels)
        loss = loss+.015*negative.flatten(1).topk(12).values.mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%100==0:
            print(step,loss.item(),flush=True)


@torch.no_grad()
def assess(model,folder):
    totals = torch.zeros(6,dtype=torch.long)
    errors = []
    for x,b in clips(folder):
        m = mask(x,b,isinstance(folder,list))
        count = m.sum((1,2))
        visible = count>=4
        truth = torch.stack([(m*axis).sum((1,2))/count.clamp_min(1) for axis in (X,Y)],1)
        w = (model(torch.cat((x,b))).sigmoid()-.77).relu()
        mass = w.sum((1,2))
        seen,false = (mass>1.575).chunk(2)
        estimate = torch.stack([(w*axis).sum((1,2))/mass.clamp_min(.01) for axis in (X,Y)],1)[:len(x)]
        error = torch.rad2deg((torch.atan(estimate*TAN)-torch.atan(truth*TAN)).norm(dim=1))
        hit = visible & seen
        errors.extend(error[hit].tolist())
        totals += torch.tensor([visible.sum(),hit.sum(),(hit & (error<8)).sum(),
                                false.sum(),len(b),len(x)])
    print("reserved swims" if isinstance(folder,list) else folder.name,"visible, seen, within 8 deg, blank detections, blank comparisons, frames",
          totals.tolist(),"mean error",np.mean(errors) if errors else None,flush=True)
    return totals.tolist()


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--fit",type=Path,nargs="+")
    p.add_argument("--weights",type=Path,required=True)
    p.add_argument("--test",type=Path,nargs="+",required=True)
    p.add_argument("--swims",type=Path,help="Add the first three paired swims to training and reserve the remainder")
    p.add_argument("--absolute-swims",action="store_true",help="Reproduce variant two training with shadow-contaminated labels")
    p.add_argument("--steps",type=int,default=360)
    args = p.parse_args()
    torch.set_num_threads(2)
    torch.manual_seed(85333)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    candidate = restore_gaze(ck)
    swims = sorted(args.swims.glob("*.npz")) if args.swims else []
    if args.swims and (len(swims)<3 or args.swims.resolve() in {f.resolve() for f in (args.fit or [])+args.test}):
        raise ValueError("Need three training swims in a separate folder")
    if args.fit:
        if set(f.resolve() for f in args.fit)&set(f.resolve() for f in args.test):
            raise ValueError("Training and test folders overlap")
        fit(candidate,args.fit+([swims[:3]]*3 if swims else []),args.steps,args.absolute_swims)
        torch.save(candidate.state_dict(),args.weights)
    else:
        candidate = restore_gaze(dict(gaze=torch.load(args.weights,map_location="cpu",weights_only=True)))
    if len(swims)>3:
        args.test.append(swims[3:])
    for test in args.test:
        for name,model in [("original",restore_gaze(ck)),("candidate",candidate)]:
            print(name,flush=True)
            assess(model,test)
