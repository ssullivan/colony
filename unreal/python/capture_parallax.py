"""Isolated stereo evaluation. Depth is read after the sensor snapshot, offline only."""
import mmap
import time
import numpy as np
from bridge import Colony, SIZE, U32
from school import start, ROOT
from check_targets import panel


def collect():
    folder = ROOT/"runs"/f"parallax-{time.time_ns()}"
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
            for j,(drive,yaw,aim) in enumerate([(0.,0.,20.),(.85,0.,0.),(.85,.48,-28.)]):
                env.panel = panel()
                seed = 873291+i*317
                obs,_ = env.reset(seed=seed)
                sensors = [obs["sensors"]]
                poses = [env.eye_pose]
                for tick in range(1,20):
                    env.aim = (aim if j!=0 or tick>12 else 0.,0.)
                    obs,*_,info = env.step([drive,0.,0.,yaw])
                    sensors.append(obs["sensors"])
                    poses.append(env.eye_pose)
                    if tick==12:
                        previous = obs["eyes"][0].copy()
                data = np.fromfile(source,dtype="<f4")
                assert data[0]==U32.unpack_from(mem,136)[0]
                np.savez_compressed(folder/f"swim-{i}-{j}.npz",eyes=obs["eyes"],previous=previous,
                    sensors=sensors,poses=poses,optics=env.optics,seed=seed,
                    truth=data[1:].reshape(256,256))
                print(i,j,info["hits"],poses[-1],flush=True)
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
