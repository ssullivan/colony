"""Collect paired stereo sweeps from the isolated Unreal optical bench."""
import mmap
import time
import numpy as np
from bridge import Colony,SIZE
from school import ROOT,start
from check_targets import panel


def collect():
    folder = ROOT/"runs"/f"sweeps-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9")
    if mem[:4]==b"COL1":
        raise RuntimeError("Calibration slot busy")
    proc = start(9,folder,True)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        for i in range(8):
            seed = 317020+i*19867
            for side in (-1,1):
                for code in (7,187):
                    env.panel = panel(code=code)
                    obs,_ = env.reset(seed=seed)
                    eyes,sensors = [],[]
                    for t in range(65):
                        yaw = 1. if t<14 else -.5 if 27<=t<55 else 0.
                        obs,*_ = env.step([0,0,0,side*yaw])
                        if t>=25:
                            eyes.append(obs["eyes"])
                            sensors.append(obs["sensors"])
                    np.savez(folder/f"{seed}_{side}_{code}.npz",eyes=eyes,sensors=sensors)
                    print(seed,side,code,flush=True)
    finally:
        if env.last:
            env.panel=panel(stage=2)
            env.timeout=3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


if __name__=="__main__":
    collect()
