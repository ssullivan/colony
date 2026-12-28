"""Stereo approach pairs. Only the visible target's appearance is changed."""
import argparse
from pathlib import Path
import time
import numpy as np
import torch
from check_targets import panel
from eval_crossing import bench
from school import Fish,ROOT
from retina import pack


def capture(env,body,seed,motion,code,length):
    # Exact motor replay prevents action feedback from changing the two views.
    actions = []
    clips = []
    for appearance in (0,code):
        env.panel = panel(level=4,motion=motion,code=appearance)
        obs,_ = env.reset(seed=seed)
        f = Fish(body)
        frames,readings = [],[]
        for i in range(length):
            frames.append(pack(torch.tensor(obs["eyes"])).half().numpy())
            readings.append(obs["sensors"].copy())
            if not appearance:
                f.t = f.last_route_tick = i
                f.climb,f.turn = seed%2,(seed//2)%3
                request = [1.6,0.,*f.route(obs,None)[0].tolist()]
                actions.append(f.pilot.command(obs["sensors"],request).copy())
            obs,*_ = env.step(actions[i])
        clips.append((np.stack(frames),np.stack(readings)))
    a,b = clips
    matched = np.logical_and.accumulate(np.max(np.abs(a[1]-b[1]),axis=1)<1e-3)
    return dict(sphere=a[0][matched],pattern=b[0][matched],sensors=a[1][matched],code=code)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--first",type=int,default=71300621)
    p.add_argument("--count",type=int,default=16)
    p.add_argument("--length",type=int,default=155)
    args = p.parse_args()
    torch.set_num_threads(1)
    body = torch.load(args.checkpoint,map_location="cpu",weights_only=True)["body"]
    folder = ROOT/"runs"/f"detail-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    # Avoid stationary calibration placement on slot 9.
    with bench(folder,calibrate=False) as env:
        for i in range(args.count):
            seed = args.first+i*8377
            code = 1+(i*83+29)%192
            d = capture(env,body,seed,i%3+1,code,args.length)
            if len(d["sphere"])<args.length//2:
                raise RuntimeError(f"Replay diverged on {seed}")
            path = folder/f"{seed}.npz"
            with path.with_suffix(".tmp").open("wb") as stream:
                np.savez(stream,**d)
            path.with_suffix(".tmp").replace(path)
            print(seed,code,len(d["sphere"]),flush=True)
