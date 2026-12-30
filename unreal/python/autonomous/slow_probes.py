"""One-second probe response and error of the predeclared travel envelope."""
import argparse
from pathlib import Path
import numpy as np
from propulsion_report import events
from .outer_audit import write
from .replay import recordings
from .policy import DT


def measure(root):
    _,_,labels,_=events((root/'worker-8.log').read_text(errors='replace'))
    rows=[]
    for e in recordings(root):
        if e['arm'] not in ('brake','surge'):
            continue
        trace=e['outer']
        i=next((i for i,z in enumerate(trace) if z['probe'] is not None),None)
        if i is None or i+20>=len(trace):
            raise ValueError('Probe interval incomplete')
        z=trace[i]
        lag=.18+DT*z['delay_ticks']
        def distance(v):
            return v+(z['coast']-v)*lag*(-np.expm1(-1/lag))
        target=1.45 if e['arm']=='surge' else .25
        a,b=(labels[int(e['ack'][k])] for k in (i,i+20))
        observed=(b[0]-a[0])*.01
        rows.append(dict(seed=e['seed'],mode=e['task']['mode'],arm=e['arm'],start_s=i*DT,
                         forecast_m=distance(target),observed_m=observed,error_m=distance(target)-observed,
                         inside=distance(.12)<=observed<=distance(1.45)))
    write(root/'probes.csv',rows)
    for a in ('brake','surge'):
        block=[r for r in rows if r['arm']==a]
        print(a,len(block),'bias m',np.mean([r['error_m'] for r in block]),
              'MAE m',np.mean([abs(r['error_m']) for r in block]),'inside',sum(r['inside'] for r in block))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    measure(parser.parse_args().root)
