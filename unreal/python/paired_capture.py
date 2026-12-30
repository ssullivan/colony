"""Capture paired left-eye exposures and target-free controls on offline slot 9."""
import argparse
from dataclasses import asdict
import json
import mmap
from pathlib import Path
import re
import time
import numpy as np
from bridge import Colony, SIZE
from check_targets import panel
from projection import Vision, check_worker
from school import PANEL, start

WARP = Vision('warped','uniform',1024,.25,3.)
FOCAL = 128/np.tan(np.deg2rad(42.5))


def design():
    rng = np.random.default_rng(9384)
    rows = []
    for reef in range(48):
        for j in rng.permutation(32):
            small,outer,partial = (bool(j & b) for b in (1,2,4))
            r = rng.uniform(3.2,6.) if small else rng.uniform(8.,16.)
            d = rng.uniform(225,570) if small else rng.uniform(190,400)
            angle = rng.uniform(0,2*np.pi)
            v = np.array([np.cos(angle),np.sin(angle)])
            v *= (rng.uniform(81,103) if outer else rng.uniform(0,57))/max(abs(v))
            rows.append(dict(index=len(rows),reef=502700+reef,
                split='train' if reef<32 else 'val' if reef<38 else 'test',
                small=small,outer=outer,partial=partial,x=v[0]+127.5,y=v[1]+127.5,
                depth=d,radius=r,roll=int(rng.integers(0,61)),
                offset=int(rng.integers(30,171)) if partial else 0))
    return rows


def command(row,hidden):
    scale = row['depth']/FOCAL
    return PANEL.pack(1,row['index'],1,1,row['roll'],0,0,
        (row['x']-127.5)*scale,(127.5-row['y'])*scale,row['depth'],
        1,0,0,0,0,0,0,0,0,round(100*row['radius']*scale),row['offset'],int(hidden))


def capture(root,rows,cfg):
    out = (root/cfg.mode).resolve()
    out.mkdir(parents=True,exist_ok=False)
    frames = np.lib.format.open_memmap(out/'eyes.npy',mode='w+',dtype='uint8',
                                       shape=(len(rows),2,256,256))
    with mmap.mmap(-1,SIZE,tagname=r'Local\ColonySchoolV2_9') as mem:
        if mem[:4]==b'COL1':
            raise RuntimeError('Slot 9 busy')
        proc = start(9,out,vision=cfg,extra_flags=['-PairedRecognition'])
        env = Colony(buffer=mem,timeout=180)
        try:
            limit = time.monotonic()+300
            while not any(mem[4:8]):
                if proc.poll() is not None or time.monotonic()>limit:
                    raise RuntimeError('Inspect worker log')
                time.sleep(.1)
            check_worker(9,cfg,out/'worker-9.log')
            begin = time.monotonic()
            for i,row in enumerate(rows):
                for hidden in (0,1):
                    env.panel = command(row,hidden)
                    obs,_ = env.reset(seed=row['reef'])
                    frames[i,hidden] = obs['eyes'][0]
                if i%128==0:
                    print(cfg.mode,i,round(time.monotonic()-begin,1),flush=True)
            frames.flush()
        finally:
            if env.last:
                env.panel=panel(stage=2)
                env.exchange([0.]*4)
                proc.wait(timeout=60)
    text = (out/'worker-9.log').read_text(errors='replace')
    counts = [(int(i),int(n)) for i,n in re.findall(r'PAIR_SCORE (\d+) 0 (\d+)',text)]
    if [i for i,n in counts]!=list(range(len(rows))):
        raise ValueError('Missing exposure labels')
    blocked = np.array([n for _,n in counts])
    np.save(out/'blocked.npy',blocked)
    (out/'vision.json').write_text(json.dumps(asdict(cfg)))
    return blocked


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('--limit',type=int)
    args=p.parse_args()
    rows = design()[:args.limit]
    args.root.mkdir(parents=True,exist_ok=False)
    (args.root/'rows.json').write_text(json.dumps(rows))
    regular = capture(args.root,rows,Vision())
    warped = capture(args.root,rows,WARP)
    np.testing.assert_array_equal(regular,warped)
    print('Paired',len(rows))
