"""Verify physical swim-throughs in Unreal. Labels stay in the offline worker log."""
import argparse
import mmap
from pathlib import Path
import re
import time
import numpy as np
import torch

from bridge import Colony, SIZE
from check_targets import panel
from school import ROOT, start
from projection import Vision, check_worker

NAMES = ('up','dive','left','right','up-left','up-right','dive-left','dive-right')


def verify(folder,seeds,classes=4):
    lines = next(folder.glob('worker-*.log')).read_text(errors='replace')
    matches = re.findall(r'REEF_ROUTES (\d+) (\d+) (\d+) (\d+)',lines)
    reports = {int(s):tuple(map(int,(i,mask,straight))) for s,i,mask,straight in matches}
    for seed in seeds:
        direction = seed%classes
        expected = (direction,1<<direction,0)
        if reports.get(seed)!=expected:
            raise ValueError(f'Invalid corridor {seed}, expected {expected}, got {reports.get(seed)}')
    print('Verified collision sweeps', {name:sum(s%classes==i for s in seeds) for i,name in enumerate(NAMES[:classes])})


def layouts(folder):
    log = next(folder.glob('worker-*.log')).read_text(errors='replace')
    return {int(seed):(int(mask),float(x)/100,float(half)/100,int(code))
            for seed,mask,x,half,code in re.findall(
                r'MULTI_LAYOUT (\d+) (\d+) ([.\d]+) ([.\d]+) (\d+)',log)}


def verify_multi(folder,seeds):
    expected = layouts(folder)
    log = next(folder.glob('worker-*.log')).read_text(errors='replace')
    checked = set()
    for s,_,mask,straight in re.findall(r'REEF_ROUTES (\d+) (\d+) (\d+) (\d+)',log):
        seed = int(s)
        if seed not in seeds:
            continue
        if int(mask)!=expected[seed][0] or int(mask).bit_count() not in (2,3) or int(straight):
            raise ValueError(f'Unexpected passage sweep on {s}: {mask}, {straight}, {expected[seed]}')
        checked.add(seed)
    if checked!=set(seeds):
        raise ValueError('Missing verified multi-opening layouts')
    print('Verified multi-opening layouts',len(checked))
    return expected


def capture(slot,first,count,eight_routes=False,multi_reef=False):
    torch.set_num_threads(1)
    cfg = Vision('warped','matched',1024,.25,3.)
    folder = ROOT/'runs'/f'directions-{time.time_ns()}'
    folder.mkdir(parents=True)
    print(folder,flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=rf'Local\ColonySchoolV2_{slot}')
    if mem[:4]==b'COL1':
        raise RuntimeError('Slot busy')
    flags = ['-DirectionalReefs']+(['-EightRoutes'] if eight_routes else [])
    if multi_reef:
        flags = ['-DirectionalReefs','-EightRoutes','-MultiReef']
    proc = start(slot,folder,swim_crossing=True,vision=cfg,extra_flags=flags)
    env = Colony(buffer=mem,timeout=420)
    seeds = list(range(first, first+count))
    try:
        env.read()
        check_worker(slot,cfg,folder/f'worker-{slot}.log')
        env.panel = panel(4,0,0)
        for seed in seeds:
            if multi_reef:
                env.panel = panel(4,0,193 if seed%2 else 0)
            obs,_ = env.reset(seed=seed)
            np.save(folder/f'{seed}.npy',obs['eyes'])
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()
    proc.wait(timeout=90)
    if multi_reef:
        verify_multi(folder,seeds)
    else:
        verify(folder,seeds,8 if eight_routes else 4)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--slot',type=int,choices=(7,8),default=8)
    p.add_argument('--first',type=int,default=1248000000)
    p.add_argument('--count',type=int,default=32)
    p.add_argument('--eight-routes',action='store_true')
    p.add_argument('--multi-reef',action='store_true')
    capture(**vars(p.parse_args()))
