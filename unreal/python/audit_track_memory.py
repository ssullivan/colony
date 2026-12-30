"""Offline comparison of memory methods on identical, real stereo dropouts."""
import argparse
import json
from pathlib import Path
import numpy as np
from track_memory import load,MAX_GAP
from train_physical_intercept import read_trial,episode
from open_water import digest


class Kalman:
    """Independent 3D position, velocity and acceleration with shared covariance."""
    def __init__(self,jerk=6.,noise=.12,retention=1.):
        dt = .05
        self.F = np.array([[1.,dt,.5*dt**2],[0.,1.,dt],[0.,0.,retention]])
        self.Q = jerk**2*np.array([[dt**5/20,dt**4/8,dt**3/6],
                                   [dt**4/8,dt**3/3,dt**2/2],
                                   [dt**3/6,dt**2/2,dt]])
        self.R = noise**2
        self.reset()

    def reset(self):
        self.x = None
        self.P = np.diag([self.R,1.,2.])

    def step(self,measurement):
        if self.x is None:
            if measurement is None:
                return None
            self.x = np.zeros((3,3))
            self.x[0] = measurement
        else:
            self.x = self.F@self.x
            self.P = self.F@self.P@self.F.T+self.Q
            if measurement is not None:
                gain = self.P[:,0]/(self.P[0,0]+self.R)
                self.x += np.outer(gain,measurement-self.x[0])
                self.P -= np.outer(gain,self.P[0])
        return self.x[0].copy()


def gaps(rows,truth,mem,kf,tuned,forecasts=None):
    mem.reset()
    kf.reset()
    tuned.reset()
    for i,row in enumerate(rows):
        p = dict(row['prediction'])
        measurement = p.get('observation')
        mem.update(p)
        if mem.count==0:
            kf.reset()
            tuned.reset()
            continue
        loc = kf.step(measurement)
        damped = tuned.step(measurement)
        if measurement is not None:
            last = np.array(measurement)
        # Compare raw future estimates against the logged planner on the
        # same sensor stream. Only score horizons before or at first touch.
        if forecasts is not None and mem.count>=6 and 'target_knots' in p:
            for h in (10,20,40):
                if i+h>len(rows):
                    continue
                actual = truth[i+h,1]-truth[i,0]+row['viewpoint']['body']
                predicted = np.stack([p['target_knots'][h//5-1],
                                      (np.linalg.matrix_power(tuned.F,h)@tuned.x)[0],
                                      mem.est[h//5]])
                forecasts.append((h,np.linalg.norm(predicted-actual,axis=1)))
        if mem.count<6 or not 5<=mem.gap<=MAX_GAP:
            continue
        actual = truth[i,1]-truth[i,0]+row['viewpoint']['body']
        velocity = np.array(p['position'])+np.array(p['velocity'])*p['age']
        errors = np.linalg.norm(np.stack([last,velocity,loc,damped,mem.est[0]])-actual,axis=1)
        yield mem.gap,errors


def calibrate(root,seeds):
    # Fixed grid on training episodes only. Validation and test trajectories
    # do not influence the process noise or acceleration persistence.
    spec,table,events,log = read_trial(root)
    configs = [dict(jerk=q,retention=a) for q in (.25,1.,3.,6.,12.) for a in (.0,.8,.95,1.)]
    filters = [Kalman(**c) for c in configs]
    losses = []
    for seed,_,shape in spec['tasks']:
        if seed not in seeds:
            continue
        rows,truth,tick,_ = episode(root,seed,shape,'joint',table,events,log)
        for k in filters:
            k.reset()
        count = age = 0
        for i,row in enumerate(rows[:tick]):
            z = row['prediction'].get('observation')
            if z is None and age>=MAX_GAP:
                for k in filters:
                    k.reset()
                count = age = 0
                continue
            age = age+1 if z is None else 0
            count += int(z is not None)
            points = [k.step(z) for k in filters]
            if count>=6 and age>=5:
                actual = truth[i,1]-truth[i,0]+row['viewpoint']['body']
                losses.append(np.linalg.norm(points-actual,axis=1))
    if not losses:
        raise ValueError('No training gaps')
    return configs[int(np.mean(losses,axis=0).argmin())]


def benchmark(root,network,training):
    spec,truth,events,log = read_trial(root)
    mem,info = load(network)
    if spec.get('memory')!=digest(network):
        raise ValueError('Memory weights mismatch')
    config = calibrate(training,set(info["seeds"])-set(info["validation"]))
    stats,forecasts = [],[]
    for seed,path,shape in spec['tasks']:
        if seed in info['seeds']:
            raise ValueError('Calibration seed in test data')
        rows,track,tick,_ = episode(root,seed,shape,'D',truth,events,log)
        future = []
        for gap,errs in gaps(rows[:tick],track,mem,Kalman(),Kalman(**config),future):
            stats.append((seed,path,shape,gap,errs))
        forecasts.extend((seed,path,shape,h,e) for h,e in future)
    groups = dict(all=stats,short=[r for r in stats if r[3]<10],
                  long=[r for r in stats if r[3]>=10],
                  loops=[r for r in stats if r[1]=='loop' and not r[2]],
                  accelerating=[r for r in stats if r[1]=='accelerate'])
    out = dict(calibration=config)
    for key,group in groups.items():
        if not group:
            continue
        values = np.array([r[-1] for r in group])
        out[key] = dict(frames=len(group),swims=len({r[0] for r in group}),
                        mean_m=dict(zip(('held','velocity','kalman','tuned','memory'),values.mean(0).tolist())))
    out['future'] = {}
    for key,subset in [('all',forecasts),('loops',[r for r in forecasts if r[1]=='loop' and not r[2]]),
                       ('accelerating',[r for r in forecasts if r[1]=='accelerate'])]:
        out['future'][key] = {}
        for h in (10,20,40):
            errors = [e for *_,step,e in subset if step==h]
            if errors:
                out['future'][key][h*.05] = dict(frames=len(errors),mean_m=dict(zip(
                    ('D','tuned','memory'),np.mean(errors,axis=0).tolist())))
    (root/'gap_errors.json').write_text(json.dumps(out,indent=2))
    print(out)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('network',type=Path)
    p.add_argument('training',type=Path)
    benchmark(**vars(p.parse_args()))
