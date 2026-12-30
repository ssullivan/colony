"""Open-water system identification with independent randomized command blocks."""
import argparse
import json
import mmap
from pathlib import Path

import numpy as np
import torch
from bridge import Colony,SIZE
from school import start
from check_targets import panel
from pilot import Pilot
from open_water import digest
import projection


def requests(seed,steps=120):
    rng = np.random.default_rng(seed)
    left = 0
    for t in range(steps):
        if not left:
            mode = 0 if t==0 else rng.choice(5,p=[.32,.23,.13,.15,.17])
            left = int(rng.integers(6,23))
            pitch,yaw = rng.uniform(-1,1,2)*[.95,1.25]
            sway = rng.uniform(-1,1) if rng.random()<.45 else 0.
        left -= 1
        yield [1.6,.8,0.,-.9,0.][mode],pitch,yaw,sway,mode==4


def collect(checkpoint,root,count=32):
    torch.set_num_threads(1)
    root = root.resolve()
    root.mkdir(parents=True,exist_ok=False)
    ck = torch.load(checkpoint,weights_only=True,map_location='cpu')
    pilot = Pilot(ck['body'])
    vision = projection.resolve(ck)
    tasks = [(121193+i*5531,'motor',0) for i in range(count)]
    (root/'experiment.json').write_text(json.dumps(dict(source=digest(checkpoint),slot=8,tasks=tasks)))
    mem = mmap.mmap(-1,SIZE,tagname=r'Local\ColonySchoolV2_8')
    if mem[:4]==b'COL1':
        raise RuntimeError('Slot busy')
    worker = start(8,root,swim_crossing=True,vision=vision,
                   extra_flags=['-DirectionalReefs','-EightRoutes','-MultiReef','-OpenWater','-ReefPath=curriculum'])
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        projection.check_worker(8,vision,root/'worker-8.log')
        for seed,_,_ in tasks:
            env.panel = panel(4,0,0)
            obs,info = env.reset(seed=seed)
            pilot.reset()
            rows = []
            for speed,pitch,yaw,sway,glide in requests(seed):
                env.sway = sway
                action = pilot.command(obs['sensors'],[speed,0.,pitch,yaw],glide=glide)
                rows.append(dict(ack=env.frame_ack,sensors=obs['sensors'].tolist(),action=action.tolist(),
                                 speed=speed,command=[pitch,yaw],glide=glide,sway=sway))
                obs,_,_,_,info = env.step(action)
                if info['hits']:
                    break
            (root/f'{seed}-motor.json').write_text(json.dumps(rows))
            print(seed,len(rows),flush=True)
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('root',type=Path)
    collect(**vars(p.parse_args()))
