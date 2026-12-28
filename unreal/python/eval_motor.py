"""Paired trials with a hidden command-channel change and frozen weights."""
import argparse
from collections import deque
import json
import mmap
from pathlib import Path
import time

import numpy as np
import torch

from bridge import Colony, SIZE
from check_targets import panel
from eval_fovea import swim, models
from online_study import Policy
from school import ROOT, start

PROFILES = {"normal": (1.,0), "weak": (.7,0), "strong": (1.4,0),
            "lag50": (1.,1), "lag150": (1.,3), "combined": (1.3,2)}


class Channel:
    """Only this evaluation harness knows the injected gain and latency."""
    def __init__(self, gain, delay):
        self.gain = gain
        self.delay = delay
        self.buffer = deque(np.zeros((delay,2)))
        self.errors = []
        self.estimates = []

    def apply(self, action):
        out = action.copy()
        self.buffer.append(action[2:].copy())
        out[2:] = np.clip(self.buffer.popleft()*self.gain,-1,1)
        return out

    def score(self, pilot, sensors):
        rate = np.asarray(sensors[6:8])*[-1,1]
        self.errors.append(float(np.linalg.norm(rate-pilot.rw[0,1:].numpy())))
        a = pilot.adapter
        self.estimates.append((a.ready,a.gain,a.delay))

    def metrics(self):
        ok = [ready and abs(g-self.gain)<=.05*self.gain and d==self.delay
              for ready,g,d in self.estimates]
        # Estimate at decision i uses i completed 50 ms intervals.
        lock = next((i*50 for i in range(len(ok)-4) if all(ok[i:i+5])),None)
        e = np.array(self.errors)
        return dict(lock_ms=lock,rate_first=float(e[:20].mean()),rate_next=float(e[20:60].mean()),
                    rate_mean=float(e.mean()),correct_ticks=sum(ok))


def run(args):
    torch.set_num_threads(1)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    model = dict(models(ck))["world"]
    policy = Policy(Path(ck["nav"]),False)
    folder = ROOT/"runs"/f"motor-{time.time_ns()}-{args.slot}"
    folder.mkdir(parents=True)
    print(folder,ck["counters"],ck.get("pursuit"),flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{args.slot}")
    if mem[:4]==b"COL1":
        raise RuntimeError("Slot busy")
    proc = start(args.slot,folder)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        for i in range(args.count):
            seed = args.first+i*75653
            stage = (5,9,6,10,7,11)[i%6]
            for name in args.profiles:
                channel = Channel(*PROFILES[name])
                result = swim(env,ck,policy,model,seed,stage=stage,motor=channel)
                tag = f"{name}-{seed}-1"
                (folder/(tag+".json")).write_text(json.dumps(dict(
                    errors=channel.errors,estimates=channel.estimates)))
                print(json.dumps(dict(profile=name,adaptive=True,**channel.metrics(),**result)),flush=True)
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
    p.add_argument("--slot",type=int,choices=range(2,9),required=True)
    p.add_argument("--profiles",nargs="+",choices=PROFILES,default=list(PROFILES))
    p.add_argument("--count",type=int,default=4)
    p.add_argument("--first",type=int,default=93147019)
    run(p.parse_args())
