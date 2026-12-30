"""Collect stabilized paint glimpses at rest for identical-input mask trials."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from actuation_study import worker, verify
from check_targets import panel
from course_hold import InertialTrack
from projection import Vision
from propulsion_report import events
from rotation_panel import WATERS, check_motion
from .live import load_bundle
from .paint import Pace
from .policy import DT
from .spin_trial import CLOCK, TURN, STUDENT, WORLD, VisualSteering, load_timing
from .outer_split import MOTION,load
from .general_control import General


@torch.inference_mode()
def capture(manifest,digest,out,slow_suite=False):
    torch.set_num_threads(1)
    out=out.resolve()
    out.mkdir(exist_ok=False)
    spec=load(manifest,digest)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    slow=[t for t in spec['panels']['dev'] if t['group']=='slow' and t['lesson']=='fixed']
    task=min(slow,key=lambda t:(t['seed']>>16)%32)
    tasks=[dict(task,water=WATERS[0],spin=spin) for spin in
           (task['spin'],[task['spin'][0],6.,5.])]
    if slow_suite:
        tasks=[dict(task,water=WATERS[0],spin=[a,b,5.]) for a,b in
               [(12.5,12.5),(12.5,6.),(12.5,15.),(12.5,10.)]]
    (out/'experiment.json').write_text(json.dumps(dict(tasks=[[t['seed'],t] for t in tasks],manifest=digest)))
    records=[]
    settings=[]
    with worker(out,Vision(**load_bundle(WORLD)['vision'])) as env:
        for t in tasks:
            env.setup(t['mode'],t['water'],spin=t['spin'])
            env.panel=panel(4,0,0)
            obs,_=env.reset(seed=t['seed'])
            pace=Pace(clock,visual.sight,track=True)
            pace.correction=General(clock,'combined',MOTION)
            track=InertialTrack()
            keys,seen=[],[]
            for _ in range(round(32/DT)):
                track.update(obs['sensors'])
                pace.observe(obs['eyes'].copy(),torch.tensor(env.eye_pose),0.,rotation=track.R)
                keys.append(env.frame_ack)
                seen.append(pace.normal if pace.normal is not None else np.full(3,np.nan))
                obs,_,_,_,info=env.step(np.zeros(4,dtype=np.float32))
                if info['hits']:
                    raise RuntimeError('Contact during observation')
            settings.extend(env.settings)
            records.append((keys,np.stack(seen)))
            print(t['spin'],np.isfinite(records[-1][1][:,0]).sum(),flush=True)
    state,_,labels,_=events(verify(out,settings))
    for i,(t,(keys,seen)) in enumerate(zip(tasks,records)):
        truth=np.stack([state[k][:3] for k in keys])
        check_motion(t['seed'],t['mode'],0,np.stack([labels[k][3:] for k in keys]),truth,t['spin'])
        np.savez(out/f'watch{i}.npz',seen=seen,truth=truth)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest',type=Path)
    p.add_argument('digest')
    p.add_argument('out',type=Path)
    p.add_argument('--slow-suite',action='store_true')
    capture(**vars(p.parse_args()))
