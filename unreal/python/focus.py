"""Train fixation on small visible sphere centers during full reef approaches."""
import argparse
from pathlib import Path
import torch
from torch.nn import functional as F
from recognition import clips,mask,assess
from gaze import restore_gaze,X,Y


def center_labels(changed):
    # A compact patch around the center lets gaze and memory use the same
    # confidence thresholds as before, independent of apparent object size.
    n = changed.sum((1,2))
    x,y = [(changed*axis).sum((1,2))/n.clamp_min(1) for axis in (X,Y)]
    d2 = ((X-x[:,None,None]).square()+(Y-y[:,None,None]).square())*256
    return (d2<=6.25)&(n[:,None,None]>=4)


def objective(logits,target):
    # Compete with a no-target class. Pool scores locally to reward one
    # coherent peak rather than many isolated responses around the reef.
    density = F.avg_pool2d(logits[:,None],3,1,1,count_include_pad=False).flatten(1)
    scores = F.pad(density,(0,1),value=4.)
    active = target.flatten(1).float()
    labels = F.pad(active,(0,1))
    labels[:,-1] = (active.sum(1)==0).float()
    labels = labels/labels.sum(1,keepdim=True)
    location = F.cross_entropy(scores,labels)
    pixels = F.binary_cross_entropy_with_logits(logits,target.float(),pos_weight=logits.new_tensor(35.))
    return pixels+.08*location


def train(model,paths,steps,rehearsal=None):
    x,b = [torch.cat(v) for v in zip(*clips(paths))]
    y = center_labels(mask(x,b,True))
    candidates = torch.where(y.any((1,2)))[0]
    if not len(candidates):
        raise ValueError("No visible targets in training replays")
    batches = [(x,b,y,candidates)]
    if rehearsal:
        for folder in rehearsal:
            u,v = [torch.cat(w) for w in zip(*clips(folder))]
            centers = center_labels(mask(u,v))
            usable = torch.where(centers.any((1,2)))[0]
            if not len(usable):
                raise ValueError(f"No visible rehearsal targets in {folder}")
            batches.append((u,v,centers,usable))
    opt = torch.optim.AdamW(model.parameters(),lr=.0015)
    for step in range(steps):
        group = 1+(step//3)%(len(batches)-1) if rehearsal and step%3==2 else 0
        x,b,y,candidates = batches[group]
        ids = candidates[torch.randint(len(candidates),(12,))]
        a = torch.cat((x[ids],b[torch.randint(len(b),(4,))]))
        target = torch.cat((y[ids],torch.zeros_like(y[:4])))
        if torch.rand(())<.5:
            a,target = a.flip(1).flip(-1),target.flip(-1)
        # Randomly translate images and labels in lockstep.
        shift = torch.randint(-5,6,(len(a),1,1,2))/16
        grid = torch.stack((X,-Y),-1)[None]+shift
        a = F.grid_sample(a,grid,padding_mode="border",align_corners=False)
        target = F.grid_sample(target[:,None].float(),grid,align_corners=False)[:,0]>.5
        loss = objective(model(a),target)
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%100==0:
            print(step,loss.item(),flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("swims",type=Path)
    p.add_argument("weights",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--steps",type=int,default=600)
    p.add_argument("--crossings",type=Path)
    p.add_argument("--rehearse",type=Path,nargs="+")
    args = p.parse_args()
    if args.rehearse and args.crossings and any(f.resolve()==args.crossings.resolve() for f in args.rehearse):
        raise ValueError("Cannot rehearse on test crossings")
    torch.set_num_threads(2)
    torch.manual_seed(1689)
    model = restore_gaze(dict(gaze=torch.load(args.weights,map_location="cpu",weights_only=True)))
    paths = sorted(args.swims.glob("*.npz"))
    if len(paths)<4:
        raise ValueError("Need three training swims and independent evaluation swims")
    train(model,paths[:3],args.steps,args.rehearse)
    torch.save(model.state_dict(),args.output)
    print("Training")
    assess(model,paths[:3])
    print("Development")
    assess(model,paths[3:])
    if args.crossings:
        assess(model,args.crossings)
