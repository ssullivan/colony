"""Offline scoring only. Reconcile physical substeps with the last exposure."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import numpy as np
from propulsion_report import events
from .replay import recordings
from .policy import DT
from .intercept_diagnostics import angle
from .adaptation import facing
from .train_adapter import observations


def clocks(text):
    times,contacts={},{}
    key=None
    for line in text.splitlines():
        if 'PATCH_FRAME ' in line:
            k,*values=line.split('PATCH_FRAME ')[1].split()
            key=int(k)
            times[key]=np.asarray(values,float)
        elif 'PATCH_POSE ' in line:
            contacts.setdefault(key,float(line.split('PATCH_POSE ')[1].split()[0]))
    return times,contacts


def camera_ray(frame,pos):
    v=pos[3:]-pos[:3]
    q=frame[1:4]
    return v+2*np.cross(q,np.cross(q,v)-frame[4]*v)-[12,0,0]


def gaze_possible(frame,pos,mark,focal):
    """Optimistic offline bound. Can six degrees per axis fit a facing disk?"""
    v=pos[3:]-pos[:3]
    ray=camera_ray(frame,pos)
    d=np.linalg.norm(ray)
    if d<=42.5 or -mark@v/np.linalg.norm(v)<.83:
        return False
    offset=max(0.,np.arctan2(np.max(abs(ray[1:])),ray[0])-np.deg2rad(6))
    return bool(offset+np.arcsin(42.5/d)<=np.arctan2(128,focal))


def reason(frame,pos,mark,focal,eyes):
    # Camera at the stereo midpoint. Use a conservative crop test.
    v=pos[3:]-pos[:3]
    ray=camera_ray(frame,pos)
    d=np.linalg.norm(ray)
    if ray[0]<=0 or np.max(abs(ray[1:]))*focal>128*ray[0]:
        return 'offscreen'
    if d<43 or np.max(abs(ray[1:]))*focal/ray[0]+42.5*focal/np.sqrt(d*d-42.5**2)>128:
        return 'clipped'
    if -mark@v/np.linalg.norm(v)<.83:
        return 'rotation_or_oblique'
    if min(np.ptp(image) for image in eyes)<4:
        return 'low_contrast'
    return 'potential_detector_miss'


def write(path,rows):
    with path.open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)))
        writer.writeheader()
        writer.writerows(rows)


def worker_log(root):
    slot=json.loads((root/'experiment.json').read_text()).get('slot',8)
    return (root/f'worker-{slot}.log').read_text(errors='replace')


def audit(root,out):
    out.mkdir(exist_ok=False)
    text=worker_log(root)
    state,touches,labels,_=events(text)
    frames,contacts=clocks(text)
    focal=128/np.tan(np.deg2rad(json.loads((root/'experiment.json').read_text())['vision']['fov']/2))
    count=Counter()
    rows=[]
    delays=[]
    historical=(root/'contact.csv')
    prior={}
    if historical.exists():
        with historical.open() as f:
            prior={(int(r['seed']),r['mode'],r['arm']):r for r in csv.DictReader(f)}
    for e in recordings(root):
        task=e['task']
        if prior and (e['arm']!='combined' or task['lesson']!='moving' or task['group']!='extrapolation'):
            continue
        arm=e['arm']
        keys=e['ack'].tolist()
        last=keys[-1]
        touch=touches.get(last)
        lag=contacts[last]-frames[last][0] if touch is not None else None
        if lag is not None:
            delays.append(lag)
        valid=[facing(sample,fwd) is not None for _,sample,fwd in observations(e)]
        fast=task['spin'][0]<2
        if prior:
            old=prior[e['seed'],task['mode'],arm]
            if fast:
                outcome=e['terminal']
                if outcome=='miss':
                    outcome='early' if float(old['early_s'])>0 else 'late'
                count['fast_'+outcome]+=1
            else:
                group='none' if not any(valid) else 'expired' if float(old['final_gap_s'])>=8 else 'recent'
                count[group+'_'+e['terminal']]+=1
        eyes=np.load(e['source'],mmap_mode='r')
        age=None
        for i,k in enumerate(keys):
            age=0 if valid[i] else None if age is None else age+1
            masked='outer' in e and e['outer'][i]['masked']
            cause='mask' if masked else 'seen' if valid[i] else reason(frames[k],labels[k],state[k][:3],focal,eyes[i])
            row=dict(seed=e['seed'],mode=task['mode'],arm=arm,period=task['spin'][0],tick=i,
                     never=not any(valid),mask_s=task.get('mask_s',0),
                     gaze_possible=cause in ('offscreen','clipped') and gaze_possible(frames[k],labels[k],state[k][:3],focal),
                     exposure_s=frames[k][0],age_s=age*DT if age is not None else None,visibility=cause,
                     requested_speed=float(e['proposed'][i,2]),applied_speed=float(e['applied'][i,2]),
                     thrust=float(e['sent'][i,0]),motor=float(e['sensors'][i,11]),
                     acceleration=float(e['sensors'][i,2]),pitch=float(e['sight'][i,0]),yaw=float(e['sight'][i,1]),
                     cpu_ms=float(e['control_ms'][i]),final_substep_ms=lag*1000 if lag is not None else None)
            if 'outer' in e:
                row.update(e['outer'][i])
            if touch is not None:
                remain=contacts[last]-frames[k][0]
                if len(keys)-1-i in (3,6,10,20):
                    row['actual_remaining_s']=remain
                    if row.get('eta') is not None:
                        row['arrival_bias_ms']=1000*(remain-row['eta'])
                    if row.get('mark') is not None:
                        row['mark_deg']=angle(np.asarray(row['mark']),touch[4:])
                    if row.get('normal') is not None:
                        row['normal_deg']=angle(np.asarray(row['normal']),touch[1:4])
            rows.append(row)
    summary=dict(counts=count,substep_ms=np.round(np.percentile(delays,[0,50,100])*1000,3).tolist() if delays else [],
                 missing=Counter(r['visibility'] for r in rows))
    write(out/'timeline.csv',rows)
    (out/'audit.json').write_text(json.dumps(summary,indent=2))
    print(summary)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    audit(**vars(p.parse_args()))
