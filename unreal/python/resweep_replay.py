"""Reconstruct proposed paths before the launch, using only recorded sensor estimates."""
from types import SimpleNamespace as NS
import numpy as np

from delay_data import reconstruct
from interception import rotate
from moving_contact import CenterMotion
from window_rollout import DT,rollout


def rebuild(seq,event,policy,timing,ticks):
    j = event['tick']
    trace = seq[j]['prediction']
    t = trace['feedback_input']
    path = CenterMotion()
    R = np.eye(3)
    previous = None
    for k,r in enumerate(seq[:j+1]):
        gyro = np.asarray(r['sensors'][5:8],float)
        if previous is not None:
            R = R@rotate(.5*DT*(previous+gyro))
        previous = gyro
        p = r['prediction']
        if 'observation' in p and (p.get('shape_in_frame') or len(path.history)<6):
            path.add(k,p['observation'])
    np.testing.assert_allclose(R[:,0],t['forward'],atol=1.e-12,rtol=0.)
    np.testing.assert_allclose(path.at(j),t['center'],atol=1.e-12,rtol=0.)
    e = reconstruct(seq,j,policy)
    e.fast_launch = 'fast_launch' in event
    e.pilot = NS(adapter=NS(gain=t['turn']/(820/440)))
    e.side,e.side_current,e.limit = t['side'],t['flow'],t['limit']
    odom = NS(tick=j,R=R,x=np.asarray(t['position']))
    opts = event['options']
    aim = NS(path=path,timing=timing,ring=t['ring'],meet=opts[0]['deadline'],lane=t['lane'])
    motion = (np.asarray(t['mark']),np.asarray(t['omega']),t['sigma'],trace['memory_rate_error'])
    # A still-active schedule can contribute an additional, locked proposal.
    cache = {}
    def run(locked):
        return rollout(aim,odom,e,event['radius'],ticks-j+1,motion,event['preview'],locked,cache)
    got = run(None)
    if len(got)<len(opts):
        got = run((opts[-1]['drive'],opts[-1]['delay']))
    for a,b in zip(got,opts,strict=True):
        for key,v in a.items():
            if v!=b[key] and (v is None or b[key] is None or not np.allclose(v,b[key],atol=1.e-10,rtol=0.)):
                raise ValueError(f"Launch reconstruction changed {key} at {j}: {v} vs {b[key]}")
    return cache,e
