"""Matched sensor-only swimming clips for training and auditing fixation."""
import argparse
import time
from pathlib import Path
import numpy as np
import torch
from eval_crossing import bench
from check_targets import panel
from school import Fish,ROOT,PANEL
from study import pool


def record(env,body,seed,level,motion,length):
    actions = []
    clips = []
    for blank in (False,True):
        fields = list(PANEL.unpack(panel(level,motion)))
        fields[-3] = 3 if blank else 0
        env.panel = PANEL.pack(*fields)
        obs,_ = env.reset(seed=seed)
        f = Fish(body)
        frames = []
        readings = []
        for i in range(length):
            frames.append(pool(obs["eyes"].copy()).numpy())
            readings.append(obs["sensors"].copy())
            if not blank:
                f.t = i
                # Replay one fixed climb and turn, without the visual selector.
                f.last_route_tick = i
                f.climb = seed%2
                f.turn = (seed//2)%3
                pitch,yaw = f.route(obs,None)[0].tolist()
                actions.append(f.pilot.command(obs["sensors"],[1.6,0.,pitch,yaw]).copy())
            obs,*_ = env.step(actions[i])
        clips.append((np.stack(frames),np.stack(readings)))
    x,s = clips[0]
    background,reference = clips[1]
    # Exclude all frames following the first divergent body measurement.
    valid = np.logical_and.accumulate(np.max(np.abs(s-reference),axis=1)<1e-3)
    return dict(x=x,background=background,s=s,valid=valid)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--first",type=int,default=15862037)
    p.add_argument("--count",type=int,default=6)
    p.add_argument("--length",type=int,default=155)
    args = p.parse_args()
    torch.set_num_threads(1)
    body = torch.load(args.checkpoint,map_location="cpu",weights_only=True)["body"]
    folder = ROOT/"runs"/f"paired-swims-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    with bench(folder) as env:
        for i in range(args.count):
            seed = args.first+i*8377
            d = record(env,body,seed,4,1+i%3,args.length)
            np.savez(folder/f"{seed}.npz",**d)
            mass = (np.abs(d["x"]-d["background"]).max(1)>.07).sum((1,2))
            print(seed,"matched",d["valid"].sum(),"visible",((mass>1)&d["valid"]).sum(),flush=True)
