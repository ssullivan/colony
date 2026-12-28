"""Fresh stationary-camera forecast trials at intermediate crossing speeds."""
import time
import argparse
import numpy as np
from eval_crossing import bench,controls
from school import ROOT,PANEL

if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--first",type=int,default=9531371)
    p.add_argument("--height",type=int,default=18,choices=range(1,60))
    args = p.parse_args()
    folder = ROOT/"runs"/f"lead-check-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    with bench(folder) as env:
        for i in range(4):
            seed = args.first+i*8539
            for side,speed in [(0,0),(-1,100),(1,100),(-1,140),(1,140)]:
                code = 7 if (i+int(speed==140)+int(side>0))%2 else 187
                fields = list(PANEL.unpack(controls(side,speed,code)))
                fields[-1] = 60+(args.height if i%2 else -args.height)
                env.panel = PANEL.pack(*fields)
                env.reset(seed=seed)
                frames = []
                for _ in range(48):
                    obs,*_ = env.step([0.]*4)
                    frames.append(obs["eyes"])
                np.savez(folder/f"{seed}_{side}_{speed}.npz",eyes=frames)
            print(seed,flush=True)
