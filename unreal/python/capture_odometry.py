"""Isolated stereo evaluation. Depth is read after the sensor snapshot, offline only."""
import mmap
import time
import numpy as np
from bridge import Colony, SIZE, U32
from school import start, ROOT
from check_targets import panel


def collect(first=913220):
    folder = ROOT/"runs"/f"odometry-{time.time_ns()}"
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
            for j in range(3):
                speed = [70,100,130][i%3]
                env.panel = panel()[:-12]+np.array([4+j,speed,0],dtype="<u4").tobytes()
                seed = first+i*337
                obs,_ = env.reset(seed=seed)
                frames,poses,sensors,acks,depths = [],[],[],[],[]
                for tick in range(25):
                    if tick:
                        env.aim = ((-10 if i%2 else 10) if tick>=10 else 0.,0.)
                        obs,*_,info = env.step([.72,0.,0.,(.28 if i%2 else -.28) if i>=2 else 0.])
                    ack = U32.unpack_from(mem,136)[0]
                    frames.append(obs["eyes"])
                    sensors.append(obs["sensors"])
                    poses.append(env.eye_pose)
                    acks.append(ack)
                    if tick%3==0:
                        data = np.fromfile(source,dtype="<f4")
                        assert data[0]==ack
                        depths.append(data[1:].reshape(256,256))
                np.savez(folder/f"sequence-{i}-{j}.npz",eyes=frames,sensors=sensors,poses=poses,
                         optics=env.optics,acks=acks,depths=depths)
                print(i,j,speed,info["hits"],flush=True)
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
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--first",type=int,default=913220)
    collect(parser.parse_args().first)
