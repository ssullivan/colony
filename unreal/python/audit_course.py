"""Course holding during matched attempts at physical interception."""
from pathlib import Path
import argparse
import json
import numpy as np

from audit_motion import missed_approach
from report_track_memory import audit_course
from train_physical_intercept import read_trial,episode


def audit(root):
    spec,table,events,log = read_trial(root)
    if spec.get('learn_speed') or not spec.get('course') or not spec['retarget'] or spec.get('speed_change'):
        raise ValueError('Expected a paired course experiment')
    cases = []
    for seed,path,shape in spec['tasks']:
        for arm in ('retarget','course'):
            rows,truth,tick,_ = episode(root,seed,shape,arm,table,events,log)
            audit_course(rows,arm)
            # Stop before first impact. The pose at i is the last pose
            # available to the controller when command i was issued.
            end = tick-1 if tick else len(rows)
            right = np.asarray([r['viewpoint']['right'] for r in rows[:end]]).reshape(-1,3)
            velocity = np.diff(truth[:end+1,0],axis=0)/.05
            side = abs((velocity*right).sum(1))
            holding = np.array([not r['escape'] and r['sidestep'] is None and
                                abs(r['command'][1])<=.2 for r in rows[:end]],bool)
            coast = np.array([r['glide'] for r in rows[:end]],bool)
            full = [d for d in rows[:end] if not d['glide'] and d['speed']>=1.59]
            c = dict(seed=seed,path=path,arm=arm,tick=tick,active=int(holding.sum()),
                     cruise=len(full),max_thrust=sum(d['action'][0]>=.999 for d in full),
                     samples=end,gliding=int(coast.sum()),glide_active=int((holding&coast).sum()),
                     slip_cmps=float(100*side[holding].mean()) if holding.any() else None)
            if arm=='course':
                fins = np.array([r['course']['fin'] for r in rows[:end]])
                if any(abs(r['course']['fin'])>.851 and r['course']['mode']=='hold'
                       for r in rows):
                    raise ValueError('Course policy exceeded fin limit')
                c.update(working=int((holding & (abs(fins)>.001)).sum()),
                         gliding_work=int((holding & coast & (abs(fins)>.001)).sum()),
                         clipped=int((holding & (abs(fins)>.84)).sum()))
            if tick is None:
                c['miss'] = missed_approach(truth)
            cases.append(c)
    (root/'course.json').write_text(json.dumps(cases,indent=2))
    for arm in ('retarget','course'):
        group = [c for c in cases if c['arm']==arm]
        print(arm,{k:sum(c.get(k,0) for c in group)
                   for k in ('samples','active','gliding','glide_active','working','gliding_work','clipped',
                             'cruise','max_thrust')})
        slip = [c['slip_cmps'] for c in group if c['slip_cmps'] is not None]
        print('Median per-swim absolute slip (cm/s)',np.median(slip))
        for name in ('fast_accelerate','loop','fast_loop'):
            misses = [c['miss'] for c in group if c['path']==name and c.get('miss')]
            if misses:
                print(name,'misses',len(misses),'inside',sum(m['inward_m']>0 for m in misses),
                      'median inward m',np.median([m['inward_m'] for m in misses]))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    audit(**vars(p.parse_args()))
