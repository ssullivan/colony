"""Stationary body, live eye actuators. Scoring rays stay in the UE log."""
import argparse
import json
from pathlib import Path
import time
import numpy as np
import torch

from attention import Scheduler
from bridge import U32
from eval_crossing import bench,controls
from gaze import restore_gaze
from school import Fish,ROOT,PANEL


@torch.no_grad()
def run(args):
    torch.set_num_threads(1)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    folder = ROOT/"runs"/f"coral-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,ck["counters"],flush=True)
    gaze = restore_gaze(ck)
    with bench(folder,crossing=True) as env:
        for i in range(args.count):
            seed = args.first+7963*i
            for side in (-1,1):
                speed = args.speeds[(i+int(side>0))%len(args.speeds)]
                height = (1 if i%2 else -1)*args.height
                for mode in args.modes:
                    f = Fish(ck["body"],True,ck["horizon"])
                    scheduler = Scheduler(ck["scheduler"])
                    if mode!="original":
                        from crossing_memory import CrossingMemory
                        memory = CrossingMemory()
                    fields = list(PANEL.unpack(controls(side,speed,0)))
                    fields[-1] = 60+height
                    env.panel = PANEL.pack(*fields)
                    obs,_ = env.reset(seed=seed)
                    rows,frames = [],[]
                    for tick in range(16+int(490*20/speed)):
                        _,s,_,_ = f.look(obs,env,gaze,scheduler)
                        pose = np.array(env.eye_pose)
                        point = torch.rad2deg(s[19:21]).numpy() if s[23]>.15 else None
                        visible = point is not None and s[24]==0
                        if mode!="original":
                            point,visible = memory.step(obs["eyes"],pose,obs["sensors"])
                            if point is not None:
                                env.aim = np.clip(point,[-32,-22],[32,22]).tolist()
                        rows.append(dict(ack=U32.unpack_from(env.mem,136)[0],pose=pose.tolist(),
                            point=None if point is None else point.tolist(),seen=bool(visible),aim=list(env.aim)))
                        frames.append(obs["eyes"][0].copy())
                        obs,*_ = env.step([0.]*4)
                        f.attention.outcome(scheduler,torch.tensor(env.eye_pose))
                        f.elapsed += 1
                    name = f"{seed}_{side}_{speed}_{mode}"
                    (folder/f"{name}.json").write_text(json.dumps(rows))
                    np.save(folder/f"{name}.npy",frames)
                    print(name,flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--first",type=int,default=201714331)
    p.add_argument("--count",type=int,default=1)
    p.add_argument("--speeds",type=int,nargs="+",default=[120,170])
    p.add_argument("--height",type=int,default=12)
    p.add_argument("--modes",nargs="+",choices=["original","memory"],default=["original"])
    run(p.parse_args())
