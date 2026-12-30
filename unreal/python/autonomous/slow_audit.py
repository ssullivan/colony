"""Offline first opportunity diagnostics. Labels never enter the controller."""
import argparse
import csv
from pathlib import Path
import math
import numpy as np
from propulsion_report import events
from .outer_audit import write,clocks,worker_log
from .replay import recordings
from .policy import DT
from .slow_bounds import interval
from .paint import NOSE,RADIUS


def straight_probes(frame,positions,marks,lag,velocity):
    """Hold the observed heading, sweep the nose against the recorded moving center.

    This is a sufficient example only for the simplified kinematics. The
    recorded path ends at terminal contact, so later opportunities are censored.
    """
    q=frame[1:4]
    f=np.array([1.,0.,0.])
    f+=2*np.cross(q,np.cross(q,f)+frame[4]*f)
    ts=np.arange(len(positions))*DT
    command=np.linspace(.12,1.45,25)[:,None]
    distance=command*ts+(max(.02,velocity)-command)*lag*(-np.expm1(-ts/lag))
    offset=positions[0,:3]+(NOSE+distance[:,:,None])*f-positions[None,:,3:]
    radius=np.linalg.norm(offset,axis=2)
    touch=radius<=RADIUS
    j=np.argmax(touch,axis=1)
    i=np.arange(len(j))
    normal=offset[i,j]/np.maximum(.001,radius[i,j,None])
    hit=touch.any(axis=1)&((normal*marks[j]).sum(axis=1)>=math.cos(math.pi/7))
    return int(touch.any(axis=1).sum()),int(hit.sum()),float(ts[j[hit]].min()) if hit.any() else None


def audit(root,out,arm='adaptive'):
    out.mkdir(exist_ok=False)
    log=worker_log(root)
    state,patch,labels,_=events(log)
    frames,touches=clocks(log)
    with (root/'swims.csv').open() as stream:
        scores={(int(r['seed']),r['mode'],int(r['mask'])):r for r in csv.DictReader(stream) if r['arm']==arm}
    rows=[]
    timeline=[]
    for e in recordings(root):
        task=e['task']
        if e['arm']!=arm or task['group']!='slow' or task['lesson']!='moving':
            continue
        ident=dict(seed=e['seed'],mode=task['mode'],mask=task['mask_s'])
        score=scores[tuple(ident.values())]
        keys=e['ack'].tolist()
        trace=e['outer']
        deadline=task.get('limit_ticks',335)*DT
        marks=np.stack([state[k][:3] for k in keys])
        pos=np.stack([labels[k] for k in keys])*.01
        ranges=np.linalg.norm(pos[:,3:]-pos[:,:3],axis=1)
        axis=np.cross(marks[0],marks[1])
        axis/=np.linalg.norm(axis)
        rate=math.tau/task['spin'][0]
        sight=next((i for i,g in enumerate(e['general']) if g[2] is not None and g[2][0]<-.62),None)
        fit=next((i for i,z in enumerate(trace) if z['confidence']>.5 and z['rate']),None)
        wait=next((i for i,z in enumerate(trace) if z['wait']>0),None)
        last=max((i for i,z in enumerate(trace) if z['outline']),default=-1)
        first=None
        lost=None
        missed=None
        probes=(None,None,None)
        for i,(k,z) in enumerate(zip(keys,trace)):
            gap=float(e['timing'][i,3])
            normal=np.asarray(z['normal'])
            mark=marks[i]
            scale=np.linalg.norm(np.cross(axis,normal))
            delta=math.atan2(axis@np.cross(mark,normal),mark@normal)/rate
            width=math.acos(min(1.,math.cos(math.pi/7)/max(scale,1e-6)))/rate
            if delta+width<0:
                delta+=math.tau/rate
            lag=.18+DT*z['delay_ticks']
            lo,hi=interval(gap,z['closing'],lag,.12,deadline-i*DT)
            feasible=width>0 and max(lo,delta-width)<=min(hi,delta+width)
            later=delta+math.tau/rate
            following=width>0 and max(lo,later-width)<=min(hi,later+width)
            if i==sight:
                first=(feasible,following,delta+width,lo)
                probes=straight_probes(frames[k],pos[i:],marks[i:],lag,z['closing'])
            if first and first[0] and lost is None and (not feasible or delta-width>first[2]+.5):
                lost=i*DT
            if fit is not None and i>=fit and missed is None and feasible and z['window_s'] is not None and abs(z['window_s']-delta)>math.pi/rate:
                missed=i*DT
            predicted=z.get('selected_s') if z.get('selected_s') is not None else z['window_s']
            timeline.append(dict(**ident,tick=i,gap=gap,range_m=ranges[i],lateral_m=(pos[i,4:]-pos[i,1:3]).tolist(),
                                 target_velocity=((pos[i,3:]-pos[max(0,i-1),3:])/DT).tolist(),
                                 chosen=predicted,center_error_s=None if predicted is None else math.remainder(predicted-delta,math.tau/rate),
                                 closing=z['closing'],queued=z['queued'],motor=float(e['sensors'][i,11]),
                                 eta=z['eta'],earliest=lo,latest=hi,window=z['window_s'],sigma=z['sigma'],
                                 true_center_s=delta,true_half_s=width,current=feasible,next_turn=following,
                                 deadline_margin=deadline-i*DT-lo,outline=z['outline']))
        result=e['terminal']
        err=float(score['window_error_ms'] or 0)
        reason='hit' if result=='paint' else 'unresolved'
        if result=='timeout' and ranges[-1]>ranges.min()+.1:
            reason='receding pass'
        elif result=='miss':
            if int(score['unreachable']):
                reason='unreachable normal'
            elif first and first[3]>first[2]:
                reason='late at acquisition'
            elif missed is not None:
                reason='window disagreement'
            elif err and abs(float(score['bias_ms'] or 0))>abs(err):
                reason='arrival error possible'
            elif trace[-1]['mark'] and np.dot(trace[-1]['mark'],marks[-1])<math.cos(math.pi/7):
                reason='phase error possible'
        def seconds(t):
            return None if t is None else round(t*DT,3)
        contact=patch.get(keys[-1])
        alignment=None
        if contact is not None:
            alignment=float(contact[1:4]@contact[4:]/(np.linalg.norm(contact[1:4])*np.linalg.norm(contact[4:])))
        rows.append(dict(**ident,result=result,diagnosis=reason,first_s=seconds(sight),fit_s=seconds(fit),
                         straight_contacts=probes[0],straight_hits=probes[1],straight_first_s=probes[2],
                         actual_alignment=alignment,
                         wait_s=seconds(wait),current=first[0] if first else None,next_turn=first[1] if first else None,
                         closes_s=first[2] if first else None,earliest_s=first[3] if first else None,
                         lost_s=lost if result!='paint' else None,disagree_s=missed,last_outline_s=seconds(last) if last>=0 else None,
                         closest_s=seconds(ranges.argmin()),closest_m=ranges.min(),final_m=ranges[-1],
                         terminal_s=touches.get(keys[-1],frames[keys[-1]][0]+DT)-frames[keys[0]][0],error_ms=score['window_error_ms']))
    write(out/'opportunities.csv',rows)
    write(out/'windows.csv',timeline)
    from collections import Counter
    print(Counter(r['result'] for r in rows),Counter(r['diagnosis'] for r in rows))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--arm',default='adaptive')
    audit(**vars(p.parse_args()))
