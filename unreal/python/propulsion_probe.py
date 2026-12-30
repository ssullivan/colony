"""Closed-loop actuator trials, scored after the Unreal worker exits."""
import argparse
import json
import numpy as np
from pathlib import Path
import torch

from actuation_study import worker,verify,NORMAL,LIGHT,HEAVY,MILD,THICK
from check_targets import panel
from curriculum import Curriculum
from course_hold import CourseHold,load_course
from pilot import Pilot
from envelope import Envelope
from straight_probe import positions
import projection
import surge


def schedule():
    for c in (NORMAL,LIGHT,HEAVY,MILD,THICK):
        yield 'max',c,None
    for change in ((LIGHT,HEAVY),(HEAVY,LIGHT)):
        yield 'step',*change
    for name in ('brake','coast','reverse','turn','economy','fraction','cruise'):
        for c in (NORMAL,MILD,THICK):
            yield name,c,None


def task(kind,i):
    if kind=='fraction':
        return (1.,False,0.,'cruise',.5)
    if kind in ('economy','cruise'):
        return (.65,False,0.,kind,None)
    if kind=='turn':
        return (1.,i>=20,.9 if i<20 else 0.,'cruise',None)
    if i>=40 and kind in ('brake','coast','reverse'):
        return (-.9 if kind=='reverse' else 0.,kind=='coast',0.,'cruise',None)
    return (1.6,False,0.,'maximum',None)


def run(checkpoint,policy,course,out):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    fin = load_course(course,ck['body'])
    pilot = Pilot(ck['body'])
    net = surge.restore(policy,ck['body'])
    out = out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    data,conditions = [],[]
    with worker(out,projection.resolve(ck)) as env:
        for j,(kind,c,next_c) in enumerate(schedule()):
            for arm in (('old','surge') if j%2==0 else ('surge','old')):
                env.setup(before=c,after=next_c,change=70)
                pilot.reset()
                hold = CourseHold(fin)
                e = Envelope(pilot,net if arm=='surge' else None)
                pilot.envelope = e
                seed = 1417594091+j*320
                env.panel = panel(*Curriculum.task(4,seed))
                obs,_ = env.reset(seed=seed)
                rec = dict(arm=arm,kind=kind,profile=c,change=next_c,start=env.frame_ack,
                           samples=[],hits=0)
                for i in range(150 if next_c else 100):
                    s = obs['sensors']
                    e.observe(s)
                    speed,glide,yaw,objective,fraction = task(kind,i)
                    if fraction is not None and arm=='old':
                        speed = fraction*1.6
                    cmd = pilot.command(s,[speed,0.,0.,yaw],glide=glide,objective=objective,fraction=fraction)
                    env.sway = hold.step(s,yaw)
                    e.sent(cmd[0],env.sway)
                    rec['samples'].append(dict(**e.stats(),tail=float(cmd[0]),glide=glide))
                    obs,_,_,_,info = env.step(cmd)
                    rec['hits'] = info['hits']
                rec['end'] = env.frame_ack
                conditions.extend(env.settings)
                data.append(rec)
                print(j,kind,arm,c[:2],round(e.speed,3),round(e.top,3),flush=True)
    verify(out,conditions)
    coords = positions(out)
    for r in data:
        track = np.stack([coords[k] for k in range(r['start'],r['end']+1,2)])
        samples = r['samples']
        if len(track)!=len(samples)+1 or r['hits']:
            raise ValueError('Discontinuous body exercise or unintended impact')
        if any(x['glide'] and x['tail']!=0 for x in samples):
            raise ValueError('Tail command during glide')
        r.update(xyz=track.tolist(),speed=float(track[-1,0]-track[-21,0]),
                 effort=float(np.mean([x['tail']**2 for x in samples])),
                 predicted=float(np.mean([x['full_mps'] for x in samples[-20:]])))
    (out/'body.json').write_text(json.dumps(data))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for arg in ('checkpoint','policy','course','out'):
        p.add_argument(arg,type=Path)
    run(**vars(p.parse_args()))
