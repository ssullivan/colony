"""Synthetic smooth changes for the phase filter, separate from live swims."""
import argparse
import math
from pathlib import Path
import numpy as np
from .outer_audit import write,angle
from .outer_memory import AngularTrack,normal_at
from .slow_memory import DriftTrack
from .outer_split import MASKS
from .policy import DT


def ramp(before,after,n):
    # Integrate the angular rate at each step midpoint over a four-second ramp.
    seconds=(np.arange(n)-.5)*DT
    fraction=np.clip((seconds-5)/4,0.,1.)
    rate=math.tau*((1-fraction)/before+fraction/after)
    theta=-.43+np.r_[0.,np.cumsum(rate[1:])*DT]
    return np.stack((-np.cos(theta),np.sin(theta),np.zeros(n)),axis=1)


def evaluate(path):
    rows=[]
    for final in (6.,10.,12.5,15.):
        truth=ramp(12.5,final,round(40/DT))
        noise=np.random.default_rng(211).normal(0,.005,truth.shape)
        seen=truth+noise
        seen/=np.linalg.norm(seen,axis=1)[:,None]
        for seconds in MASKS:
            end=16+round(seconds/DT)
            for name,m in [('adaptive',AngularTrack()),('drift',DriftTrack())]:
                recovery=error_at_return=None
                errors=[]
                for i in range(len(truth)-20):
                    obs=seen[i] if seen[i,0]<-.83 and not 16<=i<end else None
                    if i>=end and obs is not None and error_at_return is None:
                        error_at_return=angle(normal_at(m,DT),truth[i])
                        first=i
                    prediction=m.advance(obs)
                    if 16<=i<end:
                        errors.append(abs(float(prediction[0])+truth[i,0]) if prediction is not None else 1.)
                    if error_at_return is not None and m.confidence>.5 and angle(normal_at(m,1),truth[i+20])<25.71:
                        recovery=(i-first)*DT
                        break
                rows.append(dict(final_s=final,mask_s=seconds,model=name,alignment_mae=np.mean(errors),
                                 pre_sighting_deg=error_at_return,recovery_s=recovery))
    write(path,rows)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('path',type=Path)
    evaluate(p.parse_args().path)
