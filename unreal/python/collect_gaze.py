"""Capture supervised gaze examples with matched camera paths and blank reefs."""
import time
import numpy as np
from eval_crossing import bench,controls
from school import ROOT


def collect():
    folder = ROOT/"runs"/f"looks-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    with bench(folder) as env:
        for i in range(6):
            seed = 3501011+i*5117
            for side,code in ((0,0),(-1,0),(1,0),(1,7 if i%2 else 187)):
                env.panel = controls(side,120,code)
                env.reset(seed=seed)
                raw = []
                for t in range(52):
                    env.aim = (27*np.sin(.18*t+i),17*np.cos(.23*t-i))
                    obs,*_ = env.step([0.]*4)
                    raw.append(obs["eyes"])
                np.savez(folder/f"{seed}_{side}_{code}.npz",eyes=raw)
            print(seed,flush=True)


if __name__=="__main__":
    collect()
