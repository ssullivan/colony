"""Seed the gaze scheduler with short paired eye-motor trials from saved recordings."""
import argparse
from collections import deque
from pathlib import Path
import numpy as np
import torch
from attention import Attention,Scheduler,WINDOW
from gaze import restore_gaze,X,Y,TAN
from study import pool


@torch.no_grad()
def practice(checkpoint,folder,output,entries=None,entries_only=False):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    gaze = restore_gaze(ck)
    learner = Scheduler(ck.get("scheduler"))
    before = learner.counts.clone()
    for file in ([] if entries_only else sorted(folder.glob("*_1.npz"))):
        with np.load(file) as d:
            poses = torch.tensor(d["poses"],dtype=torch.float32)
            # These recordings retained only the left eye. Use the same
            # channel twice in practice and real stereo during navigation.
            frames = pool(d["images"])[:,None].expand(-1,2,-1,-1)
        history = deque(maxlen=4)
        for t in range(len(frames)-WINDOW):
            pose = poses[t]
            old = history[0] if history else frames[t]
            demand = gaze.aim(frames[t],pose,t,history)
            if demand.norm()<4:
                continue
            # Train on acquisitions and sustained looks, with both options
            # starting from the same observed pose. No replay of body rewards.
            if pose.norm()>5 and t%5:
                continue
            age = 0
            for prev in poses[:t].flip(0):
                if prev.norm()<7:
                    break
                age += 1
            for action in (0,1):
                f = Attention()
                f.age = f.away = age
                f.action = int(age>0)
                f.decide(learner,frames[t],old,pose,torch.zeros(15),demand)
                f.action = action
                # Real tracking endpoint vs calibrated center command at
                # five degrees of travel per axis per tick.
                end = poses[t+WINDOW] if action else pose-pose.clamp(-5*WINDOW,5*WINDOW)
                f.outcome(learner,end,end=True,train=True)
    if entries:
        for file in sorted(entries.glob("*.npz")):
            seed,side,_ = file.stem.split("_")
            if int(side)==0:
                continue
            with np.load(file) as d,np.load(entries/f"{seed}_0_0.npz") as blank:
                images = pool(d["eyes"])
                sensors = torch.from_numpy(d["sensors"])
                masks = (images-pool(blank["eyes"])).abs().amax(1)>.09
            history = deque(maxlen=4)
            for t in range(len(images)-WINDOW):
                old = history[0] if history else images[t]
                pose = torch.zeros(2)
                demand = gaze.aim(images[t],pose,t,history)
                mask = masks[t+WINDOW].float()
                if demand.norm()<3 or mask.sum()<4:
                    continue
                # The future blank-pair difference supplies an offline label
                # only. Decision inputs use the single current camera history.
                ray = torch.stack([(mask*axis).sum()/mask.sum() for axis in (X,Y)])
                goal = torch.rad2deg(torch.atan(ray*TAN))
                for action in (0,1):
                    f = Attention()
                    f.decide(learner,images[t],old,pose,sensors[t],demand)
                    f.action = action
                    f.goal = goal
                    end = demand.clamp(-5*WINDOW,5*WINDOW) if action else pose
                    f.outcome(learner,end,end=True,train=True)
    ck["scheduler"] = learner.state()
    print("updates before",before.tolist(),"after",learner.counts.tolist())
    torch.save(ck,output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    for arg in ("checkpoint","folder","output"):
        p.add_argument(arg,type=Path)
    p.add_argument("--entries-only",action="store_true")
    p.add_argument("--entries",type=Path)
    practice(**vars(p.parse_args()))
