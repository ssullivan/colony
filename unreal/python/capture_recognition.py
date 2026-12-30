"""Slot 9 only. Write stereo G8 exposures and visible left masks separately."""
import argparse
import mmap
from pathlib import Path
import numpy as np
from bridge import Colony,SIZE,U32
from school import start,PANEL,ROOT

from recognition_design import NAMES, structures, poses


def panel(kind,identity,yaw,pitch,distance,lateral,height,exposure,stage=1):
    return PANEL.pack(stage,kind*1000+identity,1,1,0,0,0,pitch,yaw,distance,
                      1,0,0,0,100+lateral,100+height,exposure,0,0,0,0,0)


def capture(folder,preview=False,expanded=False):
    folder.mkdir(parents=True,exist_ok=True)
    mask_path = ROOT.parent/"Local/SchoolV2/Saved/RecognitionMask.bin"
    with mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9") as mem:
        if mem[:4]==b"COL1":
            raise RuntimeError("Slot 9 in use")
        proc = start(9,folder.resolve(),calibrate=True,stereo=True,recognition=True)
        env = Colony(buffer=mem,timeout=420)
        try:
            env.read()
            pilot = ((i,k,"preview" if preview else "train" if i<3 else "val" if i==3 else "test")
                     for i in ([0] if preview else range(5))
                     for k in range(5 if i<3 and not preview else 6))
            for identity,kind,split in (structures() if expanded else pilot):
                name = NAMES[kind]
                dest = folder/f"object-{kind}-{identity}.npz"
                if dest.exists():
                    continue
                rng = np.random.default_rng(61391+kind*125+identity)
                frames,masks,meta = [],[],[]
                angles = ((b,d,p,y) for b,d in enumerate([155] if preview else [155,240])
                          for p in ([0] if preview else [-30,0,30])
                          for y in range(0,360,90 if preview else 30))
                for band,distance,pitch,yaw in (poses(split) if expanded else angles):
                    seed = 641500+identity*113+band
                    span = 36 if expanded else 22
                    y,z = rng.integers(-span,span+1,2)
                    exp = int(rng.integers(72,130) if expanded else rng.integers(82,119))
                    env.panel = panel(kind,identity,yaw,pitch,distance,y,z,exp)
                    obs,_ = env.reset(seed=seed)
                    raw = mask_path.read_bytes()
                    if len(raw)!=65540 or U32.unpack_from(raw)[0]!=U32.unpack_from(mem,136)[0]:
                        raise ValueError("Unsynchronized mask")
                    mask = np.frombuffer(raw,dtype=np.uint8,offset=4).reshape(256,256)
                    frames.append(obs["eyes"])
                    masks.append(mask)
                    meta.append([seed,yaw,pitch,distance,y,z,exp,int(mask.sum())])
                np.savez(dest,eyes=frames,visible=np.packbits(masks,axis=-1),
                         meta=meta,optics=env.optics,identity=identity,kind=kind,
                         split=split)
                print(name,identity,len(frames),"visible pixels",np.percentile(np.array(meta)[:,-1],[0,50,100]),flush=True)
        finally:
            if env.last:
                env.panel = panel(0,0,0,0,155,0,0,100,stage=2)
                env.timeout = 10
                env.exchange([0.]*4)
            proc.wait(timeout=40)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--expanded",action="store_true")
    mode.add_argument("--preview",action="store_true")
    capture(**vars(parser.parse_args()))
