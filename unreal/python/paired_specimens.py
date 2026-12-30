"""Capture matched Unreal specimen crops for the independent reef classifier."""
import argparse
import json
import mmap
from pathlib import Path
import time
import numpy as np
from PIL import Image
from bridge import Colony, SIZE
from check_targets import panel
from paired_capture import WARP, FOCAL
from projection import Vision, check_worker
from paired_roi import projected_box
from school import PANEL, start


def design():
    rows = []
    for split,ids in [('train',range(10,20)),('val',range(26,29)),('test',range(34,40))]:
        for i in ids:
            rng = np.random.default_rng(28004+i)
            kinds = list(range(5))+([5,8,9] if split=='test' else [6,7])
            for j in range(8):
                small,outer,partial = [bool(j&b) for b in (1,2,4)]
                d = rng.uniform(359,427) if small else rng.uniform(199,246)
                angle = rng.uniform(0,2*np.pi)
                pos = np.array([np.cos(angle),np.sin(angle)])
                pos *= (rng.uniform(73,82) if outer else rng.uniform(0,38))/max(abs(pos))
                # Condition, background, distance and exposure are shared by every class.
                spec = dict(split=split,identity=i,seed=820001+i,depth=d,x=127.5+pos[0],y=127.5+pos[1],
                    small=small,outer=outer,partial=partial,roll=int(rng.integers(0,61)),
                    offset=int(rng.integers(275,725)) if partial else 0,exposure=int(rng.integers(79,124)))
                for k in rng.permutation(kinds):
                    rows.append(dict(spec,kind=int(k),yaw=rng.uniform(0,360),pitch=rng.uniform(-55,55)))
    return rows


def box(row,cfg):
    # Use a physical window around the object center, never a segmentation mask.
    xy = np.array([row['x'],row['y']])
    side = 145*FOCAL/row['depth']
    return projected_box(xy,side,cfg)


def command(row):
    factor = 10*row['depth']/FOCAL
    return PANEL.pack(1,row['kind']*1000+row['identity'],1,1,row['roll'],0,0,
        row['pitch'],row['yaw'],row['depth'],1,0,0,0,
        round(5000+factor*(row['x']-127.5)),round(5000-factor*(row['y']-127.5)),
        row['exposure'],0,0,0,row['offset'],0)


def capture(root,rows,cfg):
    out = (root/cfg.mode).resolve()
    out.mkdir(parents=True,exist_ok=False)
    crops = np.lib.format.open_memmap(out/'crops.npy',mode='w+',dtype='uint8',shape=(len(rows),64,64))
    with mmap.mmap(-1,SIZE,tagname=r'Local\ColonySchoolV2_9') as mem:
        if mem[:4]==b'COL1':
            raise RuntimeError('Slot 9 busy')
        proc=start(9,out,vision=cfg,main_project=True,extra_flags=['-PairSpecimens'])
        env=Colony(buffer=mem,timeout=300)
        try:
            env.read()
            check_worker(9,cfg)
            t=time.monotonic()
            for i,row in enumerate(rows):
                env.panel=command(row)
                obs,_=env.reset(seed=row['seed'])
                a,b,s=box(row,cfg)
                crop=obs['eyes'][0,b:b+s,a:a+s]
                crops[i]=np.asarray(Image.fromarray(crop).resize((64,64)))
                if i%128==0:
                    print(cfg.mode,i,round(time.monotonic()-t,1),flush=True)
            crops.flush()
        finally:
            if env.last:
                env.panel=panel(stage=2)
                env.exchange([0.]*4)
                proc.wait(timeout=60)
    (out/'complete').touch()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    root=parser.parse_args().root
    rows=design()
    root.mkdir(parents=True,exist_ok=False)
    (root/'rows.json').write_text(json.dumps(rows))
    for cfg in (Vision(),WARP):
        capture(root,rows,cfg)
