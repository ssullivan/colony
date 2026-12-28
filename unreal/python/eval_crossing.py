"""Independently moving targets and blank trials on a stationary reef."""
import argparse
from contextlib import contextmanager
import json
import mmap
from pathlib import Path
import time
from types import SimpleNamespace
import numpy as np
import torch
from bridge import Colony,SIZE
from school import ROOT,PANEL,start,Fish
from check_targets import panel
from study import pool
from motion import restore_motion,orient_route
from world import World,plan,HORIZON


def controls(side,speed,code):
    fields = list(PANEL.unpack(panel(code=code)))
    fields[-3] = {-1:1,1:2,0:3}[side]
    fields[-2] = speed
    return PANEL.pack(*fields)


@contextmanager
def bench(folder,calibrate=True,crossing=False):
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9")
    if mem[:4]==b"COL1":
        raise RuntimeError("Calibration slot busy")
    proc = start(9,folder,calibrate,crossing)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        yield env
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


def conditions(count,first):
    for i in range(count):
        seed = first+7537*i
        yield seed,0,0,7
        for side in (-1,1):
            for speed in (80,160):
                code = 7 if (i+int(side>0)+int(speed==160))%2 else 187
                yield seed,side,speed,code


def capture(env,folder,args):
    for seed,side,speed,code in conditions(args.count,args.first):
        env.panel = controls(side,speed,code)
        env.reset(seed=seed)
        frames,sensors = [],[]
        for _ in range(48):
            obs,*_ = env.step([0.]*4)
            frames.append(obs["eyes"])
            sensors.append(obs["sensors"])
        np.savez(folder/f"{seed}_{side}_{speed}.npz",eyes=frames,sensors=sensors,code=code)
        print(seed,side,speed,flush=True)


def replay(folder,net):
    for file in sorted(folder.glob("*.npz")):
        seed,side,speed = map(int,file.stem.split("_"))
        with np.load(file) as d,np.load(folder/f"{seed}_0_0.npz") as blank:
            np.testing.assert_allclose(d["sensors"],blank["sensors"],atol=1e-6)
            x = pool(d["eyes"])
            s = torch.from_numpy(d["sensors"])
            diff = (x-pool(blank["eyes"])).abs()>.09
            first = None
            if side:
                first = int((diff.flatten(1).sum(1)>=4).nonzero()[0,0])
                assert first>0 and (diff[first].nonzero()[:,-1].float().mean()-15.5)*side>12
            f = SimpleNamespace(fixation=0,escape=SimpleNamespace(phase=0))
            pair = torch.cat((x,x[(torch.arange(len(x))-4).clamp_min(0)]),1)
            turns = [float(net.turn(a[None],b[None],[f])) for a,b in zip(pair,s)]
            start = next((i for i,y in enumerate(turns) if abs(y)>.15),None)
            ok = start is not None and side!=0 and start>=first and turns[start]*side>0
            print(json.dumps(dict(seed=seed,side=side,speed=speed,code=int(d["code"]),
                first=first,start=start,correct=ok,peak=round(max(map(abs,turns)),3))))


@torch.no_grad()
def swim(env,folder,args,ck,net):
    model = World()
    model.restore(ck["world"])
    model.passes = ck["passes"]
    model.eval()
    route = torch.zeros(1,HORIZON,2)
    for i,(seed,side,speed,code) in enumerate(conditions(args.count,args.first)):
        for enabled in ((False,True) if i%2 else (True,False)):
            env.panel = controls(side,speed,code)
            obs,_ = env.reset(seed=seed)
            f = Fish(ck["body"],True)
            imgs,heading,reflex = [],[],[]
            for _ in range(52):
                x,s = f.temporal(obs)
                base = orient_route(net if enabled else None,x[None],route,s[None],[f])
                actions,_,_ = plan(model,x[None],s[None],base,f.previous[None],
                                   ck["counters"][1],f.drift[None])
                f.previous = actions[0]-base[0,0]
                f.drift += .05*f.previous
                motor = f.pilot.command(obs["sensors"],[0.,0.,0.,float(actions[0,1])])
                obs,*_ = env.step([0,0,0,float(motor[3])])
                imgs.append(obs["eyes"][0])
                heading.append(float(-np.arctan2(obs["sensors"][9],obs["sensors"][8])))
                reflex.append(float(base[0,0,1]))
            # The stopped target is 90 cm to the side and 175 cm ahead.
            # These labels are only used after the rollout.
            errors = np.abs(np.array(heading)-side*np.arctan2(90,175))
            np.savez(folder/f"{seed}_{side}_{speed}_{int(enabled)}.npz",
                     images=imgs,heading=heading,reflex=reflex)
            print(json.dumps(dict(seed=seed,side=side,speed=speed,code=code,enabled=enabled,
                final_deg=round(float(np.degrees(errors[-1])),2),
                focused=bool(side and max(errors[-4:])<.30),
                peak_yaw=round(float(np.max(np.abs(heading))),3),
                peak_reflex=round(float(np.max(np.abs(reflex))),3))),flush=True)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint",type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--replay",type=Path)
    mode.add_argument("--swim",action="store_true")
    mode.add_argument("--both",action="store_true")
    parser.add_argument("--count",type=int,default=4)
    parser.add_argument("--first",type=int,default=1403171)
    args = parser.parse_args()
    torch.set_num_threads(1)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    net = restore_motion(ck)
    if args.replay:
        folder = args.replay
    else:
        folder = ROOT/"runs"/f"crossing-{time.time_ns()}"
        folder.mkdir(parents=True)
        print(folder,flush=True)
        with bench(folder) as env:
            if not args.swim:
                capture(env,folder,args)
            if args.both:
                replay(folder,net)
            if args.swim or args.both:
                trials = folder/"swims"
                trials.mkdir()
                swim(env,trials,args,ck,net)
    if not (args.swim or args.both):
        replay(folder,net)
