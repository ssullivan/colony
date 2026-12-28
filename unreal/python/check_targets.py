"""Optical checks from stereo images on an isolated, non-learning worker."""
from pathlib import Path
import mmap
import time
import numpy as np
import torch
from school import PANEL,start,ROOT
from bridge import SIZE,Colony
from world import center_surround


def panel(level=0,motion=0,code=0,stage=1):
    return PANEL.pack(stage,0,1,1,0,0,0,0.,0.,0.,1,0,0,level,0,0,0,motion,code,0,0,0)


def checks(env,folder):
    def reset(seed,level,motion=0,code=0):
        env.panel = panel(level,motion,code)
        obs,info = env.reset(seed=seed)
        return obs["eyes"],info["distance"]
    # Only existing evaluation data and pixels are collected.
    for level in range(5):
        ranges = [reset(20000+i,level)[1] for i in range(8)]
        print("static",level,min(ranges),max(ranges),flush=True)
        assert min(ranges)>6 and max(ranges)<8.2
    print("stationary sphere complete",flush=True)
    for seed in (20000,20003):
        trials = []
        for motion in (0,3):
            reset(seed,4,motion)
            frames,ranges = [],[]
            for _ in range(150):
                obs,_,_,_,info = env.step([0.]*4)
                frames.append(obs["eyes"][:,75:181,60:196].copy())
                ranges.append(info["distance"])
            trials.append((np.stack(frames),np.array(ranges)))
        diff = np.abs(trials[0][0].astype(float)-trials[1][0])
        delta = trials[1][1]-trials[0][1]
        print("motion",seed,"range delta extrema",delta.min(),delta.max(),
              "changed pixels",int((diff>15).sum()),flush=True)
        assert delta.min()<0<delta.max() and np.ptp(delta)>.002
        assert (diff>15).sum()>100
    print("oscillating sphere complete",flush=True)
    # Capture all forms at a standard close range. No navigation during this test.
    raw = []
    for code in range(1,193):
        image,_ = reset(20000,0,0,code)
        raw.append(image[0].copy())
        if code%48==0:
            print("patterns",code,flush=True)
    images = np.stack(raw)
    np.save(folder/"patterns.npy",images)
    x = torch.tensor(images).float().reshape(192,32,8,32,8).mean((2,4))/255
    patch = x[:,11:21,11:21].reshape(16,12,100)
    diff = (patch[:,1:]-patch[:,:-1]).abs().mean(-1)
    signal = center_surround(x[:,None])
    print("adjacent pattern differences",diff.min().item(),diff.mean().item(),
          "contrast rms",signal.square().mean().sqrt().item(),flush=True)
    assert diff.min()>.005


if __name__=="__main__":
    torch.set_num_threads(1)
    folder = ROOT/"runs"/f"optical-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9")
    if mem[:4]==b"COL1":
        raise RuntimeError("Calibration worker already in use")
    proc = start(9,folder,True)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        if mem[80:84]!=b"SCH2":
            raise RuntimeError("Incorrect calibration worker")
        checks(env,folder)
    finally:
        if env.last is not None:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()
