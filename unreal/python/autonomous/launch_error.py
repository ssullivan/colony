"""Estimate angular error on the original approach from the first 300 ms after launch."""
import argparse
import math
from pathlib import Path

import numpy as np
import torch

from .benchmark import fingerprint


TICKS = 6


def observation(trace):
    if any(trace.get(key) is None or not math.isfinite(trace[key])
           for key in ('window_s','rate','phase_time','side','sigma')):
        return None
    late = math.remainder((trace['phase_time']-trace['window_s'])*trace['rate'],math.tau)
    return [late,trace['rate'],trace['side'],trace['sigma'],trace['phase_time']]


def examples(panels):
    from .replay import recordings
    rows = []
    for panel in panels:
        for e in recordings(panel):
            task = e['task']
            if task['lesson']=='torus':
                continue
            if e['arm'] not in ('stage','reacquire','rim'):
                raise ValueError('Expected uncorrected approaches')
            trace = e['outer']
            first = next((i for i,t in enumerate(trace) if t['mode_sync']=='cross'),None)
            if first is None or e.get('error_deg') is None:
                continue
            segment = trace[first:first+TICKS+1]
            if len(segment)!=TICKS+1 or any(t['mode_sync']!='cross' for t in segment):
                continue
            features = observation(segment[-1])
            if features is not None:
                rows.append((task['seed'],task['spin'][0],task['lesson'],features,e['error_deg']))
    if not rows or len(set(r[:3] for r in rows))!=len(rows):
        raise ValueError('Expected distinct observed contacts')
    return rows


def design(x):
    # Physical scales keep the calibration stable with few independent swims.
    late,rate,side,sigma,eta = x
    return [1.,late/.3,(rate-.6)/.4,(side-.3)/.3,(sigma-.2)/.25,(eta-1.25)/.4]


def fit(rows):
    x = np.array([design(r[3]) for r in rows])
    y = np.radians([r[4] for r in rows])
    return np.linalg.solve(x.T@x+np.diag([0.,3.,3.,3.,3.,3.]),x.T@y)


def load_error(path):
    weights = torch.load(path,map_location='cpu',weights_only=True).numpy()
    if weights.shape!=(6,) or not np.isfinite(weights).all():
        raise ValueError('Invalid launch error calibration')
    def predict(x):
        return float(weights@design(x))
    predict.sha256 = fingerprint(path)
    return predict


def correction(x,predict=None,extended=False):
    """Return the transverse shift in meters and speed advance in seconds."""
    if x is None:
        return 0.,0.
    late,rate = x[:2]
    if not .15<rate<=1.15 or late<=0. or late>1.2:
        return 0.,0.
    if predict is None and late<.16:
        return 0.,0.
    if predict is not None and predict(x)<.41:
        return 0.,0.
    limit = .225 if extended and late>.5 else .18
    return min(limit,.35*late+.04), min(.22,.55*late/rate)


def compare(rows):
    """Withhold whole periods. Only the unmodified contact supplies the label."""
    for period in sorted({r[1] for r in rows}):
        held = [r for r in rows if r[1]==period]
        starts = {r[0]%(61<<22) for r in held}
        train = [r for r in rows if r[1]!=period and r[0]%(61<<22) not in starts]
        if not train:
            raise ValueError('Comparison needs independent periods and starts')
        weights = fit(train)
        x = np.array([design(r[3]) for r in train])
        y = np.radians([r[4] for r in train])
        def kernel(z):
            return np.exp(-np.square(z[:,None,:]-x).sum(axis=-1)/4.)
        alpha = np.linalg.solve(kernel(x)+.25*np.eye(len(x)),y-y.mean())
        for seed,p,shape,obs,angle in held:
            z = np.array(design(obs))
            estimates = dict(mean=y.mean(),linear=weights@z,
                             radial=float((kernel(z[None,:])@alpha)[0]+y.mean()))
            yield dict(period=p,seed=seed,shape=shape,angle_deg=angle,
                       late_deg=math.degrees(obs[0]),train_count=len(train),
                       **{k+'_deg':math.degrees(v) for k,v in estimates.items()})


def run(train,test,out,checkpoint,comparison=None):
    from .outer_audit import write
    torch.set_num_threads(1)
    a,b = examples(train),examples(test)
    for key in (lambda r:r[0]%(61<<22),lambda r:r[1]):
        if set(map(key,a)) & set(map(key,b)):
            raise ValueError('Hold out both periods and starts')
    if out.exists() or checkpoint.exists() or (comparison and comparison.exists()):
        raise FileExistsError('Use fresh output paths')
    paths = [p.resolve() for p in (out,checkpoint,comparison) if p]
    if len(paths)!=len(set(paths)):
        raise ValueError('Outputs must be distinct')
    if comparison:
        write(comparison,list(compare(a+b)))
    checkpoint.parent.mkdir(parents=True,exist_ok=True)
    weights = fit(a)
    torch.save(torch.from_numpy(weights),checkpoint)
    predict = load_error(checkpoint)
    print('Training contacts',len(a),'coefficients',weights)
    rows = []
    for seed,period,shape,x,y in b:
        rows.append(dict(seed=seed,period=period,shape=shape,angle_deg=y,
                         late_deg=math.degrees(x[0]),estimated_deg=math.degrees(predict(x)),
                         fixed_shift_m=correction(x)[0],learned_shift_m=correction(x,predict)[0]))
    write(out,rows)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('--train',type=Path,nargs='+',required=True)
    p.add_argument('--test',type=Path,nargs='+',required=True)
    p.add_argument('--comparison',type=Path,help='Optional leave-one-period-out diagnostic')
    run(**vars(p.parse_args()))
