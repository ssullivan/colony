"""Isolated stereo evaluation. Depth is read after the sensor snapshot, offline only."""
import mmap
import time
import numpy as np
from bridge import Colony, SIZE, U32
from school import start, ROOT
from check_targets import panel


def collect():
    folder = ROOT/"runs"/f"stereo-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9")
    if mem[:4]==b"COL1":
        raise RuntimeError("Optical worker busy")
    proc = start(9,folder,calibrate=True,stereo=True)
    env = Colony(buffer=mem,timeout=420)
    source = ROOT.parent/"Local/SchoolV2/Saved/StereoBench.bin"
    try:
        env.read()
        for i in range(6):
            env.panel = panel(code=1+i*13 if i%2 else 0)
            obs,_ = env.reset(seed=873291+i*317)
            for j,aim in enumerate([(0,0),(20,-15),(-32,22)]):
                env.aim = aim
                for _ in range(1 if j==0 else 4 if j==1 else 11):
                    obs,*_ = env.step([0.]*4)
                data = np.fromfile(source,dtype="<f4")
                assert data[0]==U32.unpack_from(mem,136)[0] and env.eye_pose==aim
                z = data[1:].reshape(256,256)
                np.savez_compressed(folder/f"pair-{i}-{j}.npz",eyes=obs["eyes"],pose=env.eye_pose,
                                    optics=env.optics,truth=z)
                print(i,j,env.optics,np.percentile(z,[10,50,90]),flush=True)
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
    collect()
