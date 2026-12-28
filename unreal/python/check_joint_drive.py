"""Scripted maneuver capability check in Unreal. No training or task scores."""
import argparse
import mmap
from pathlib import Path
import time

import numpy as np
import torch

from actuator_map import ActuatorMap
from bridge import Colony,SIZE
from check_targets import panel
from eval_fovea import models
from gaze import restore_gaze
from school import Fish,ROOT,start
from world import plan


@torch.no_grad()
def maneuver(env,ck):
    model = dict(models(ck))["world"]
    gaze = restore_gaze(ck)
    fish = Fish(ck["body"],True,model.horizon)
    layout = np.array([[1,0,0,1],[1,0,0,-1],[0,1,1,0],[0,-1,1,0]])
    probes = .25*np.vstack((np.eye(4),-np.eye(4)))
    calibration = ActuatorMap(probes,probes@layout)
    env.panel = panel()
    obs,_ = env.reset(seed=7473301)
    for mode,ticks in [(0,18),(2,16),(3,36)]:
        depth = float(obs["sensors"][0])
        simultaneous = 0
        for _ in range(ticks):
            x,s,_,_ = fish.look(obs,env,gaze)
            route = torch.tensor([.32,.42] if mode else [0.,0.]).repeat(model.horizon,1)
            chosen,_,_ = plan(model,x[None],s[None],route[None],fish.previous[None],
                              ck["counters"][1],fish.drift[None],speed=torch.tensor([fish.speed]),
                              explore=torch.tensor([mode]))
            fish.previous = chosen[0,:2]-route[0]
            fish.drift += .05*fish.previous
            pitch,yaw,fish.speed = chosen[0].tolist()
            command = fish.pilot.command(obs["sensors"],[fish.speed,0.,pitch,yaw],route)
            motors = calibration.allocate(command)
            obs,_,_,_,info = env.step((motors@layout).astype(np.float32))
            fish.elapsed += 1
            sensors = obs["sensors"]
            simultaneous += int(sensors[11]<-.1 and min(abs(sensors[6]),abs(sensors[7]))>.05)
        velocity = float(fish.pilot.velocity[0])
        delta = float(sensors[0])-depth
        print("request",fish.speed,"estimated m/s",velocity,"depth change",delta,
              "negative thrust with both rotations",simultaneous,"contacts",info["hits"],flush=True)
        if mode==0:
            assert velocity>.4
        if mode==2:
            assert abs(velocity)<.35 and simultaneous>0
        if mode==3:
            assert simultaneous>8 and velocity<-.3 and abs(delta)>.05


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    args = p.parse_args()
    torch.set_num_threads(1)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    folder = ROOT/"runs"/f"maneuver-{time.time_ns()}"
    folder.mkdir(parents=True)
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_8")
    if mem[:4]==b"COL1":
        raise RuntimeError("Slot busy")
    proc = start(8,folder)
    env = Colony(buffer=mem,timeout=420)
    try:
        maneuver(env,ck)
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()
