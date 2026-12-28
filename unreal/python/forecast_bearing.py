"""Fit and score target-bearing predictions using matched optical recordings."""
import argparse
from pathlib import Path
import torch
import numpy as np
from gaze import restore_gaze,TAN,X,Y
from study import pool
from object_memory import DT,Lead,LONG,Track,observe_object


def empty_scene_check(folder,gaze):
    reliable = observed = frames = 0
    for path in sorted(folder.glob("*_0_0.npz")):
        previous = reliable
        trace = Track()
        with np.load(path) as d:
            for v in pool(d["eyes"]):
                state = trace.step(observe_object(gaze,v,torch.zeros(2)),torch.zeros(15))
                frames += 1
                reliable += int(state[4]>.15)
                observed += int(state[4]>.15 and state[5]==0)
        print(path.stem,"false track frames",reliable-previous)
    print("blank frames",frames,"false tracks",reliable,"fresh",observed)


def dataset(folder,gaze):
    rows = []
    for path in sorted(folder.glob("*.npz")):
        seed,side,speed = map(int,path.stem.split("_"))
        if not side:
            continue
        with np.load(path) as d,np.load(folder/f"{seed}_0_0.npz") as blank:
            views = pool(d["eyes"])
            background = pool(blank["eyes"])
        # Paired differences are labels, never part of the track observation.
        diff = (views-background).abs().amax(1)>.09
        mass = diff.sum((1,2))
        points = torch.stack([(diff*axis).sum((1,2))/mass.clamp_min(1) for axis in (X,Y)],1)
        truth = torch.atan(points*TAN)
        detections = [observe_object(gaze,v,torch.zeros(2)) for v in views]
        trace = Track()
        for t,measurement in enumerate(detections):
            state = trace.step(measurement,torch.zeros(15))
            if t+LONG>=len(views) or state[4]<.15 or mass[t]<4:
                continue
            goal = truth[t+1:t+1+LONG]
            if (mass[t+1:t+1+LONG]<4).any():
                continue
            rows.append((state,goal,seed,side,speed,t))
    if not rows:
        raise RuntimeError("No tracked samples")
    return torch.stack([r[0] for r in rows]),torch.stack([r[1] for r in rows]),rows


def fit_prior(model,data,steps):
    x,y,_ = data
    opt = torch.optim.AdamW(model.curve.parameters(),lr=.003)
    for _ in range(steps):
        loss = torch.nn.functional.smooth_l1_loss(model(x,LONG),y,beta=.1)
        opt.zero_grad()
        loss.backward()
        opt.step()


@torch.no_grad()
def report(model,data):
    x,y,rows = data
    pred = model(x,LONG)
    groups = sorted(set(r[2:5] for r in rows))
    print("trajectories",len(groups),"frames",len(rows))
    for k in (6,12,24):
        linear = x[:,:2]+k*DT*x[:,2:4]
        # A brief motion extrapolation that decays over four ticks.
        damped = x[:,:2]+DT*sum(.75**i for i in range(k))*x[:,2:4]
        errors = torch.rad2deg(torch.stack([(x[:,:2]-y[:,k-1]).norm(dim=-1),
                                            (linear-y[:,k-1]).norm(dim=-1),
                                            (damped-y[:,k-1]).norm(dim=-1),
                                            (pred[:,k-1]-y[:,k-1]).norm(dim=-1)],1))
        # Weight each trajectory equally even when acquisition times vary.
        means = torch.stack([errors[[i for i,r in enumerate(rows) if r[2:5]==g]].mean(0)
                             for g in groups])
        if k==LONG:
            for seed in sorted({g[0] for g in groups}):
                per_reef = means[[i for i,g in enumerate(groups) if g[0]==seed]]
                print(seed,"final errors",per_reef.mean(0).tolist())
        print(k,"hold, constant velocity, damped, learned",means.mean(0).tolist(),
              "wins vs each", (means[:,3:]<means[:,:3]).sum(0).tolist())


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("recordings",type=Path)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--prior",type=Path,help="Also compare the original curve before online updates")
    mode.add_argument("--train",type=Path,help="Save a fitted prior using training recordings only")
    p.add_argument("--steps",type=int,default=250)
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.manual_seed(843)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    gaze = restore_gaze(ck)
    empty_scene_check(args.recordings,gaze)
    data = dataset(args.recordings,gaze)
    model = Lead()
    if args.train:
        fit_prior(model,data,args.steps)
        torch.save(model.state_dict(),args.train)
    else:
        if args.prior:
            model.load_state_dict(torch.load(args.prior,map_location="cpu",weights_only=True))
            print("Initial predictor")
            report(model,data)
            print("Online predictor")
        model.load_state_dict({k[5:]:v for k,v in ck["world"].items() if k.startswith("lead.")})
    report(model,data)
