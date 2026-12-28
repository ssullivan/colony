"""Freeze the body and compare matched eye policies on new optical reefs."""
import argparse
from collections import deque
import json
from pathlib import Path
import time
import numpy as np
import torch
from eval_crossing import bench,conditions,controls
from school import ROOT,PANEL
from gaze import restore_gaze
from study import pool


def test(path,count):
    torch.set_num_threads(1)
    net = restore_gaze(dict(gaze=torch.load(path,weights_only=True)))
    folder = ROOT/"runs"/f"gaze-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    with bench(folder) as env:
        for i,(seed,side,speed,code) in enumerate(conditions(count,3128571)):
            height = (40 if (i+i//10)%2 else -40) if side else 0
            fields = list(PANEL.unpack(controls(side,speed,code)))
            fields[-1] = height+60
            env.panel = PANEL.pack(*fields)
            for active in ((True,False) if i%2 else (False,True)):
                obs,_ = env.reset(seed=seed)
                assert env.eye_pose==(0.,0.)
                poses,images = [],[]
                history = deque(maxlen=4)
                for tick in range(52):
                    if active:
                        pose = torch.tensor(env.eye_pose)
                        env.aim = net.aim(pool(obs["eyes"].copy()),pose,tick,history).tolist()
                    obs,*_ = env.step([0.]*4)
                    poses.append(env.eye_pose)
                    images.append(obs["eyes"][0])
                # Only scoring knows the stopped object's bearing.
                yaw = np.arctan2(side*90,163)
                pitch = np.arctan2(height-2,np.hypot(side*90,163))
                a,b = np.radians(poses).T
                cos = np.sin(pitch)*np.sin(b)+np.cos(pitch)*np.cos(b)*np.cos(yaw-a)
                err = np.degrees(np.arccos(cos.clip(-1,1)))
                np.savez(folder/f"{seed}_{side}_{speed}_{int(active)}.npz",
                         images=images,poses=poses,err=err)
                print(json.dumps(dict(seed=seed,side=side,speed=speed,code=code,
                      height=height,active=active,focus=bool(side and max(err[-4:])<17),
                      error=round(float(err[-4:].mean()),2),
                      excursion=round(float(np.linalg.norm(poses,axis=1).max()),2))),flush=True)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("weights",type=Path)
    parser.add_argument("--count",type=int,default=4)
    args = parser.parse_args()
    test(args.weights,args.count)
