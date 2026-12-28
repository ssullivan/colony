"""Yaw-only closed-loop matched peripheral entries on the optical bench."""
import argparse
import json
import mmap
import time
from pathlib import Path
import numpy as np
import torch
from bridge import Colony,SIZE
from check_targets import panel
from school import ROOT,Fish,start
from motion import restore_motion,orient_route
from world import World,plan,HORIZON


@torch.no_grad()
def trial(env,ck,world,net,seed,side,code):
    env.panel = panel(code=code)
    obs,_ = env.reset(seed=seed)
    f = Fish(ck["body"],True)
    # Hold translation, pitch and roll fixed. Only the yaw motor is free.
    # Script causes the same edge entry as collect_sweeps for both models.
    release = 39 if side==-1 else 41
    history = []
    for t in range(release+1):
        yaw = 1. if t<14 else -.5 if t>=27 else 0.
        obs,*_ = env.step([0,0,0,side*yaw])
        if t>=release-4:
            x,s = f.temporal(obs)
            history.append(x)
    base = torch.zeros(1,HORIZON,2)
    pre = orient_route(net,torch.stack(history[:2]),base.expand(2,-1,-1))
    angles,requests,images = [],[],[]
    # In-place rotation from the starting heading. Magnetometer estimates
    # alignment after each action. No computed angle or release side goes to either net.
    for step in range(36):
        route = orient_route(net,x[None],base,s[None],[f])
        actions,_,_ = plan(world,x[None],s[None],route,f.previous[None],
                           ck["counters"][1],f.drift[None])
        f.previous = actions[0]-route[0,0]
        f.drift += .05*f.previous
        request = float(actions[0,1])
        requests.append(-side*request)
        motor = f.pilot.command(obs["sensors"],[0.,0.,0.,request])
        obs,*_ = env.step([0,0,0,float(motor[3])])
        x,s = f.temporal(obs)
        angles.append(float(torch.atan2(s[9],s[8])))
        images.append(obs["eyes"][0])
    return requests,angles,images,float(pre[:,:,1].abs().max())


def run(path,n,first):
    torch.set_num_threads(1)
    ck = torch.load(path,map_location="cpu",weights_only=True)
    net = restore_motion(ck)
    assert net is not None
    world = World()
    world.restore(ck["world"])
    world.passes = ck["passes"]
    world.eval()
    folder = ROOT/"runs"/f"focus-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,ck["counters"],flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9")
    if mem[:4]==b"COL1":
        raise RuntimeError("Calibration slot busy")
    proc = start(9,folder,True)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        for i in range(n):
            seed = first+i*3319
            for side in (-1,1):
                code = 7 if (i+side//2)%2 else 187
                for enabled in ([True,False] if (i+side//2)%2 else [False,True]):
                    yaw,errors,images,pre = trial(env,ck,world,net if enabled else None,seed,side,code)
                    np.savez(folder/f"{seed}_{side}_{int(enabled)}.npz",
                             yaw=yaw,errors=errors,images=images)
                    centered = np.abs(errors)<.30
                    settled = np.flatnonzero(np.convolve(centered.astype(int),np.ones(4),"valid")==4)
                    print(json.dumps(dict(seed=seed,side=side,code=code,motion=enabled,
                          pre=round(pre,3),yaw=round(float(np.mean(yaw[:5])),3),
                          focus=int(settled[0]+1) if len(settled) else None,
                          final=round(abs(errors[-1]),3))),flush=True)
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--count",type=int,default=4)
    p.add_argument("--first",type=int,default=746001)
    args = p.parse_args()
    run(args.checkpoint,args.count,args.first)
