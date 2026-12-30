"""Matched-history checks of angular acceleration and future target centers."""
from collections import Counter,defaultdict,deque
import json
import csv
import numpy as np

from strategic import DT,INTERVAL,orbit
from speed_change import predict,angular_labels
from train_physical_intercept import episode


def family(speed,accel):
    change = np.sign(speed)*accel
    return 1 if change>.04 else -1 if change<-.04 else 0


def missed_approach(truth):
    # Offline geometry for missed encounters. Decompose the separation at
    # closest body-center approach without treating it as a contact label.
    body,target = truth[:,0],truth[:,1]
    gap = body-target
    distance = np.linalg.norm(gap,axis=1)
    i = int(distance.argmin())
    relative = body[i,1:]-[0.,4.5]
    radius = target[i,1:]-[0.,4.5]
    tangent = np.gradient(target[:,1:],axis=0)[i]
    along = gap[i,1:]@tangent/max(1.e-6,np.linalg.norm(tangent))
    return dict(tick=i,seconds=i*DT,distance_m=distance[i],forward_m=gap[i,0],
                inward_m=np.linalg.norm(radius)-np.linalg.norm(relative),
                lateral_m=np.linalg.norm(gap[i,1:]),along_m=along)


def steady_aim(rows,truth):
    from straight_probe import straightness
    # Non-overlapping half-second approaches. Select on the stability
    # of the logged goal, never on how straight the fish actually swam.
    for i in range(0,len(rows)-9,10):
        block = rows[i:i+10]
        if any('goal' not in d['prediction'] or d['escape'] for d in block):
            continue
        aim = np.array([d['prediction']['goal'] for d in block])
        change = float(np.linalg.norm(aim-aim[0],axis=1).max())
        target = aim[0]-block[0]['viewpoint']['body']
        path = truth[i:i+11,0]
        delta = path[-1]-path[0]
        if change>.15 or np.linalg.norm(target)<1. or np.linalg.norm(delta)<.15:
            continue
        angle = np.arctan2(np.linalg.norm(np.cross(target,delta)),target@delta)
        yield dict(start=i,aim_change_m=change,heading_error_deg=np.degrees(angle),**straightness(path))


def compare(root,spec,table,events,log,model):
    # Feed exactly the same baseline camera histories to both predictors.
    # Do not condition on whether the planner accepted a crossing.
    errors = defaultdict(lambda:defaultdict(list))
    availability = defaultdict(Counter)
    groups = defaultdict(dict)
    snapshots,misses,straight = [],[],[]
    for case,(seed,path,shape) in enumerate(spec['tasks']):
        rows,truth,touch,_ = episode(root,seed,shape,'retarget',table,events,log)
        for arm in ('retarget','motion'):
            trace,observed,hit = ((rows,truth,touch) if arm=='retarget' else
                                  episode(root,seed,shape,arm,table,events,log)[:3])
            straight.extend(dict(case=case+1,arm=arm,path=path,**s) for s in steady_aim(trace[:hit],observed))
            if hit is None:
                misses.append(dict(case=case+1,arm=arm,path=path,shape=shape,**missed_approach(observed)))
        target = truth[:,1]
        omega,alpha = angular_labels(target)
        expected = 1 if path=='fast_accelerate' else -1 if path=='fast_decelerate' else 0
        if family(omega[0],alpha)!=expected:
            raise ValueError('Incorrect speed change')
        # Recover reset phase by integrating one step back from the first
        # sample. Shape and base angular speed must match within each pair.
        z = target[0,1]+1j*(target[0,2]-4.5)
        origin = z*np.exp(-1j*(omega[0]*DT-.5*alpha*DT*DT))
        groups[case//4][path] = (origin,omega[0]-alpha*DT,alpha,shape)
        end = touch or len(rows)
        obs = deque(maxlen=120)
        for i,row in enumerate(rows[:end]):
            p = row['prediction']
            if 'observation' in p:
                if obs and i-obs[-1][0]>24:
                    obs.clear()
                obs.append((i,np.asarray(p['observation'])))
            while obs and obs[0][0]<i-120:
                obs.popleft()
            if i%INTERVAL or len(obs)<12:
                continue
            old,new = orbit(obs,i),predict(model,obs,i)
            stats = availability[path]
            stats['sampled'] += 1
            stats['old'] += int(old is not None)
            stats['new'] += int(new is not None)
            if old is None or new is None:
                continue
            stats['both'] += 1
            offset = truth[i,0]-row['viewpoint']['body']
            want = family(omega[i],alpha)
            def score(fit):
                points,_,w,a,_ = fit
                out = dict(omega=abs(w-omega[i]),alpha=abs(a-alpha),
                           correct=int(family(w,a)==want))
                for t in (1,2.5,4,6,9):
                    j = round(t/DT)
                    if i+j<=end:
                        out[str(t)] = float(np.linalg.norm(points[j-1]+offset-target[i+j]))
                return out
            before,after = score(old),score(new)
            if i+50<=end:
                snapshots.append(dict(case=case+1,tick=i,
                    observed=[point.tolist() for tick,point in obs if i-tick<=12],
                    offset=offset.tolist(),actual=target[i:i+51:5].tolist(),
                    current=(old[0][4:50:5]+offset).tolist(),
                    learned=(new[0][4:50:5]+offset).tolist(),
                    rates=[float(v) for v in (omega[i],alpha,old[2],old[3],new[2],new[3])]))
            for k in before:
                errors[path][k].append([before[k],after[k]])
                errors['all'][k].append([before[k],after[k]])
    for group in groups.values():
        start,w,_,_ = group['fast_loop']
        x,v,a,shape = group['fast_accelerate']
        y,u,b,other = group['fast_decelerate']
        if (max(abs(x-start),abs(y-start))>.001 or shape!=other or
                abs((v+u)/2-w)>.001 or abs(a+b)>.001):
            raise ValueError('Unmatched speed ramps')
    result = {name:{k:[len(v),*np.mean(v,axis=0).tolist()] for k,v in metrics.items()}
              for name,metrics in errors.items()}
    (root/'motion.json').write_text(json.dumps(dict(available=availability,paired=result),indent=2))
    for name,records in [('steady_aim',straight),('misses',misses)]:
        if records:
            with (root/f'{name}.csv').open('w',newline='') as f:
                writer = csv.DictWriter(f,fieldnames=list(records[0]))
                writer.writeheader()
                writer.writerows(records)
    (root/'forecasts.json').write_text(json.dumps(snapshots))
    print('Common histories [count, current, learned]',result)
