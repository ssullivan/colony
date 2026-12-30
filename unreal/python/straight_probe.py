"""Frozen body pilot on a straight course. Optional isolated pectoral feedback."""
import argparse
from contextlib import contextmanager
import json
import mmap
from pathlib import Path
import numpy as np
import torch

from bridge import Colony,SIZE
from check_targets import panel
from curriculum import Curriculum
from pilot import Pilot
from school import start
from strategic import DT
import projection


def straightness(path):
    delta = path[-1]-path[0]
    length = np.linalg.norm(np.diff(path,axis=0),axis=1).sum()
    unit = delta/max(1.e-8,np.linalg.norm(delta))
    cross = np.linalg.norm(np.cross(path-path[0],unit),axis=1)
    return dict(directness=float(np.linalg.norm(delta)/max(length,1.e-8)),
                bend_m=float(cross.max()))


@contextmanager
def open_course(out,vision,slot=8,extra=()):
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}")
    if mem[:4]==b'COL1':
        raise RuntimeError('Slot busy')
    worker = start(slot,out,swim_crossing=True,vision=vision,
                   extra_flags=['-DirectionalReefs','-EightRoutes','-MultiReef','-OpenWater','-ReefPath=crossings',*extra])
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        projection.check_worker(slot,vision,out/f'worker-{slot}.log')
        yield env
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()
    worker.wait(timeout=90)


def positions(out,slot=8):
    coords = {}
    for line in (out/f'worker-{slot}.log').read_text(errors='replace').splitlines():
        if 'OPEN_LABEL ' in line:
            ack,*p = line.split('OPEN_LABEL ')[1].split()
            coords[int(ack)] = np.array(p[:3],float)/100
    return coords


def run(checkpoint,out):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    vision = projection.resolve(ck)
    pilot = Pilot(ck['body'])
    out = out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    results = []
    with open_course(out,vision) as env:
        for j,speed in enumerate((.6,1.,1.6)):
            seed = 1417594091+j*320
            for fins in (False,True):
                pilot.reset()
                env.panel = panel(*Curriculum.task(4,seed))
                obs,_ = env.reset(seed=seed)
                start_ack = env.frame_ack
                sway = []
                position = velocity = yaw = pitch = 0.
                for i in range(80):
                    sensors = obs['sensors']
                    cmd = pilot.command(sensors,[speed,0.,0.,0.])
                    # Level start, zero commanded rotation. Use only lateral
                    # acceleration, integrated from rest for this 4 s probe.
                    velocity += DT*float(sensors[3])
                    position += DT*velocity
                    yaw += DT*float(sensors[7])
                    pitch -= DT*float(sensors[6])
                    env.sway = float(np.clip(-3*velocity-3*position,-.2,.2)) if fins else 0.
                    sway.append(env.sway)
                    obs,_,_,_,info = env.step(cmd)
                    if info['hits']:
                        raise ValueError('Unexpected contact on straight course')
                results.append(dict(speed=speed,fins=fins,seed=seed,start=start_ack,end=env.frame_ack,
                                    yaw_deg=float(np.degrees(yaw)),pitch_deg=float(np.degrees(pitch)),
                                    peak_fin=max(map(abs,sway))))
    coords = positions(out)
    for rec in results:
        track = np.stack([coords[k] for k in range(rec['start'],rec['end']+1,2)])
        if len(track)!=81:
            raise ValueError('Incomplete straight trial')
        displacement = track-track[0]
        rec.update(forward_m=displacement[-1,0],lateral_m=displacement[-1,1],
                   depth_change_m=displacement[-1,2],max_cross_m=float(np.linalg.norm(displacement[:,1:],axis=1).max()),
                   **straightness(track))
        print(rec)
    (out/'straight.json').write_text(json.dumps(results,indent=2))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    run(**vars(p.parse_args()))
