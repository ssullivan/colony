"""Compare motor and timing predictions on whole held-out start families."""
import argparse
from pathlib import Path
from time import perf_counter

import numpy as np

from .hull_native import Native
from .outer_audit import write
from .pose_student import predict,unpack
from .pose_study import shoot


def select(costs,order,limit):
    best = None
    for n,k in enumerate(order,1):
        if best is None or costs[k]<costs[best]:
            best = k
        if costs[best]<=limit:
            break
    return best,n


def compare(data,net):
    backend = Native()
    for p in sorted(data.glob('*.npz')):
        with np.load(p) as d:
            family = int(d['family'])
            if family not in net['validation']:
                continue
            state,tr,eta = unpack(d)
            y = d['y']
        for name in ('linear','dense','multi','chronological','reverse'):
            if name=='chronological':
                order = np.arange(8)
            elif name=='reverse':
                order = np.arange(7,-1,-1)
            else:
                costs,params = predict(net,state,tr,eta,name)
                order = costs.argsort()
                for n,steps in [(1,0),(2,9),(4,14)]:
                    start = perf_counter()
                    k,res = min(((k,shoot(backend,state,tr,eta,k,None,initial=params[k],refine=steps))
                                 for k in order[:n]),key=lambda item:item[1][0])
                    elapsed = (perf_counter()-start)*1000
                    yield dict(example=p.stem,family=family,model=name,method='direct' if not steps else 'refine',
                               checks=n,steps=steps,turn=k,angle=res[1],hit=int(res[1]<=180/7),
                               contact_s=res[-1],search_ms=elapsed)
            for method,limit in [('one',np.inf),('early',.85),('all',-np.inf)]:
                k,n = select(y[:,0],order,limit)
                yield dict(example=p.stem,family=family,model=name,method=method,checks=n,
                           steps=21,turn=k,angle=y[k,1],hit=int(y[k,1]<=180/7),
                           contact_s=y[k,2],search_ms=None)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('data',type=Path)
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    with np.load(Path(__file__).with_name('pose40.npz')) as d:
        rows = list(compare(args.data,dict(d)))
    if len(set(row['example'] for row in rows))!=24:
        raise ValueError('Incomplete validation families')
    write(args.out,rows)
