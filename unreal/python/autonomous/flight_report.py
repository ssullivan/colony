"""Check matched feedback trials and measure prediction error by time to go."""
import argparse
import json
from pathlib import Path

import torch

from .cube_approach import audit
from .flight import load,samples
from .landing_report import summary
from .outer_audit import write
from .replay import recordings


def compare(a,b):
    if a['task']!=b['task'] or a['arm']!='rim_entry' or b['arm']!='flight':
        raise ValueError('Require matched clearance and feedback swims')
    changes = [(i,t) for i,t in enumerate(b['outer']) if 'flight_point' in t]
    if not changes:
        raise ValueError('Missing feedback')
    end = changes[0][0]+1
    for key in ('sent','applied'):
        torch.testing.assert_close(a[key][:end],b[key][:end],rtol=0,atol=0)
    return changes


def paired(pairs,checkpoint):
    model = load(checkpoint)
    training = set(torch.load(checkpoint,map_location='cpu',weights_only=True)['families'])
    for panels,check in (([p for p,_ in pairs],None),([p for _,p in pairs],model)):
        _,x,y,families = samples(panels,check=check)
        if training.intersection(families):
            raise ValueError('Training family reused')
        print('observations',len(x),'feedback' if check else 'reference')
        predicted = model(x)
        for start in (.2,.5,.8):
            mask = (x[:,0,6]>=start)&(x[:,0,6]<start+.3)
            print(start,int(mask.sum()),'coast and network errors cm',
                  (100*(x[mask,:,5]-y[mask]).abs().mean(0)).tolist(),
                  (100*(predicted[mask]-y[mask]).abs().mean(0)).tolist())
    for base,panel in pairs:
        if len({json.loads((p/'experiment.json').read_text())['worker'] for p in (base,panel)})!=1:
            raise ValueError('Different workers')
        scores = {(r['arm'],r['seed']):r for r in audit([base,panel],hull=True)}
        for a,b in zip(recordings(base),recordings(panel),strict=True):
            updates = compare(a,b)
            old = scores[a['arm'],a['seed']]
            shifts = torch.tensor([t['flight_shift'] for _,t in updates]).norm(dim=1)
            yield dict(base=old['terminal'],base_angle=old['angle_deg'],base_s=old['seconds'],
                       **scores[b['arm'],b['seed']],updates=len(updates),first_tick=updates[0][0],
                       peak_shift_cm=100*float(shifts.max()),mean_shift_cm=100*float(shifts.mean()))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkpoint',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pair',type=Path,nargs=2,action='append',required=True)
    args = parser.parse_args()
    torch.set_num_threads(1)
    rows = list(paired(args.pair,args.checkpoint))
    print(summary(rows))
    write(args.out,rows)
