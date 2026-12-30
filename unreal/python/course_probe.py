"""Paired Unreal body exercises without the navigation or vision networks."""
import argparse
import json
import math
from pathlib import Path
from time import perf_counter

import numpy as np
import torch
import projection
from check_targets import panel
from curriculum import Curriculum
from course_hold import CourseHold,DT,load_course,body_hash
from pilot import Pilot
from straight_probe import open_course,positions


def exercises():
    for glide in (False,True):
        for speed in (.6,1.,1.6):
            yield speed,0.,glide
        for speed,turn in ((.8,.55),(1.25,1.1),(1.6,1.35)):
            for sign in (-1,1):
                yield speed,turn*sign,glide


def measure(course,track):
    # Fix the requested line before looking at the realized trajectory.
    # All turns last one second. Track the *new* line from turn release.
    a = course['yaw']
    start = course['release']
    x,y = (track[start:,:2]-track[start,:2]).T
    along = math.cos(a)*x+math.sin(a)*y
    cross = math.cos(a)*y-math.sin(a)*x
    return dict(final_cm=100*abs(cross[-1]),peak_cm=100*np.max(abs(cross)),
                rms_cm=100*np.sqrt(np.mean(cross**2)),forward_m=along[-1],
                last_speed_mps=along[-1]-along[-21],
                speed_mae=None if course['glide'] else float(np.mean(abs(
                    np.diff(along[-21:])/DT-course['speed']))),
                line_cm=(100*cross).tolist())


def exercise(env,pilot,net,seed,speed,yaw,glide):
    pilot.reset()
    hold = None if net is None else CourseHold(net)
    env.panel = panel(*Curriculum.task(4,seed))
    obs,_ = env.reset(seed=seed)
    start = env.frame_ack
    release = 20 if yaw or glide else 0
    fins,costs,thrust = [],[],[]
    for i in range(release+80):
        s = obs['sensors']
        turn = yaw if i<release else 0.
        passive = i>=release and glide
        before = perf_counter()
        u = pilot.command(s,[speed,0.,0.,turn],glide=passive)
        env.sway = hold.step(s,turn) if hold else 0.
        costs.append(1000*(perf_counter()-before))
        if passive and u[0]!=0.:
            raise ValueError('Powered glide')
        if turn and env.sway:
            raise ValueError('Fin correction during deliberate turn')
        fins.append(env.sway)
        thrust.append(float(u[0]))
        obs,_,_,_,info = env.step(u)
        if info['hits']:
            raise ValueError('Unexpected contact during course exercise')
    # Level turns only, so the horizontal magnetic field gives final yaw.
    mx,my = obs['sensors'][8:10]
    return dict(start=start,end=env.frame_ack,release=release,speed=speed,
                yaw=yaw,glide=glide,seed=seed,fin=fins,thrust=thrust,
                heading_error_deg=abs(math.degrees(math.atan2(-my,mx)-yaw)),
                motor_ms=costs)


def run(checkpoint,out,course,wide_body=None,wide_course=None):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    vision = projection.resolve(ck)
    paths = dict(current=(ck['body'],None),compact=(ck['body'],course))
    if wide_body or wide_course:
        if not wide_course or not wide_body:
            raise ValueError('Provide both wide checkpoints')
        paths['wide'] = (wide_body,wide_course)
    arms = {k:(Pilot(b),load_course(c,b) if c else None) for k,(b,c) in paths.items()}
    out = out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    (out/'models.json').write_text(json.dumps({k:[body_hash(b),body_hash(c) if c else None]
                                               for k,(b,c) in paths.items()},indent=2))
    results = []
    with open_course(out,vision) as env:
        for j,task in enumerate(exercises()):
            order = list(arms)
            idx = j%len(order)
            for name in order[idx:]+order[:idx]:
                rec = exercise(env,*arms[name],1417594091+j*320,*task)
                results.append(dict(arm=name,**rec))
                print(j,name,task,round(rec['heading_error_deg'],4),flush=True)
    coords = positions(out)
    for r in results:
        track = np.stack([coords[k] for k in range(r['start'],r['end']+1,2)])
        if len(track)!=81+r['release']:
            raise ValueError('Incomplete trial')
        r.update(measure(r,track))
    (out/'courses.json').write_text(json.dumps(results,indent=2))
    for name in arms:
        for turn in (False,True):
            for glide in (False,True):
                group = [r for r in results if r['arm']==name and bool(r['yaw'])==turn and r['glide']==glide]
                print(name,'turn',turn,'glide',glide,len(group),
                      {k:round(float(np.mean([r[k] for r in group])),4)
                       for k in ('final_cm','peak_cm','rms_cm','forward_m','heading_error_deg','speed_mae')
                       if group[0][k] is not None})


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--course',type=Path,required=True)
    p.add_argument('--wide-body',type=Path)
    p.add_argument('--wide-course',type=Path)
    run(**vars(p.parse_args()))
