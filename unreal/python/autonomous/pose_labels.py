"""Generate pose teacher labels on disjoint clearance starts."""
from pathlib import Path
from dataclasses import replace
import argparse
import numpy as np
from .hull_native import Native
from .pose_study import pool,shoot


def label(job):
    family,j,state,eta,tr = job
    rng=np.random.default_rng([733909,family,j])
    tilt=rng.uniform(-np.pi,np.pi)
    axis=np.array([np.cos(tilt),np.sin(tilt)])
    rate=4*np.pi
    tr=replace(tr,axis=axis,rate=rate,phase=rng.uniform(-.17,.17)-eta*rate)
    b=Native()
    poses=pool(b,axis)
    labels=[]
    for k in range(8):
        cost,angle,cmd,params,seconds=shoot(b,state,tr,eta,k,poses)
        labels.append(np.r_[cost,angle,seconds,params])
    flat=np.concatenate([np.ravel(x) for x in state])
    track=np.r_[tr.depth,axis,tr.phase,tr.rate,tr.frequency,tr.coefficients.ravel(),eta]
    return family,flat,track,np.array(labels)


if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    from .hull_report import recordings,search_inputs
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',nargs='+',type=Path)
    parser.add_argument('--exclude',nargs='+',type=Path,required=True)
    args=parser.parse_args()
    out=args.out
    out.mkdir()
    forbidden={e['seed']%(61<<22) for p in args.exclude for e in recordings(p)}
    seen=set()
    jobs=[]
    for p in args.panels:
        for e in recordings(p):
            family=e['seed']%(61<<22)
            if family in seen or family in forbidden:
                raise ValueError('Training overlap')
            seen.add(family)
            i=next(i for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
            inputs,tr=search_inputs(e,i,True,extended=True,min_rate=0)
            if tr is None:continue
            for j in range(3):
                jobs.append((family,j,inputs[0],inputs[-1],tr))
    print(len(jobs),'approaches',flush=True)
    with ProcessPoolExecutor(5) as workers:
        for i,(family,state,track,y) in enumerate(workers.map(label,jobs)):
            np.savez(out/f'{i:04}.npz',family=family,state=state,track=track,y=y)
            if (i+1)%10==0: print(i+1,flush=True)
