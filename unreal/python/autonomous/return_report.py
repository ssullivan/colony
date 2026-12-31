"""Measure actual transverse motion in the final five exposures of each swim."""
import argparse
from pathlib import Path

import numpy as np

from propulsion_report import events
from .cube_approach import audit
from .landing import axes
from .outer_audit import clocks,worker_log,write
from .replay import recordings


def transverse(track,seconds,edge):
    """Cross-axis offset, relative speed, and peak offset in the final 200 ms."""
    track = np.asarray(track)
    if track.shape!=(5,6) or not np.allclose(np.diff(seconds),.05,atol=.00001):
        raise ValueError('Expected five consecutive stereo exposures')
    distance = (track[:,1:3]-track[:,4:6])@edge
    return dict(start_cm=distance[0],across_cm=distance[-1],peak_cm=max(distance),
                closer_cm=abs(distance[0])-abs(distance[-1]),
                cross_mps=(distance[-1]-distance[0])/(100*(seconds[-1]-seconds[0])))


def report(pairs):
    seen = set()
    for base,trial in pairs:
        scores = {(r['arm'],r['seed']):r for r in audit([base,trial],hull=True)}
        for panel,arm in ((base,'rim_entry'),(trial,'return_arc')):
            log = worker_log(panel)
            labels = events(log)[2]
            frames = clocks(log)[0]
            for e in recordings(panel):
                if e['arm']!=arm or (arm,e['seed']) in seen:
                    raise ValueError('Unexpected or repeated approach')
                seen.add((arm,e['seed']))
                row = scores[arm,e['seed']]
                # The physical edge direction is used only for scoring.
                angle = np.radians(row['tilt_deg'])
                tangent = row['spin_sign']*np.array([-np.cos(angle),np.sin(angle)])
                edge = axes(tangent)[1,::-1]
                ids = e['ack'][-5:].tolist()
                row.update(transverse([labels[k] for k in ids],[frames[k][0] for k in ids],edge))
                yield row


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pair',type=Path,nargs=2,action='append',required=True)
    args = parser.parse_args()
    rows = list(report(args.pair))
    write(args.out,rows)
    for arm in ('rim_entry','return_arc'):
        subset = [r for r in rows if r['arm']==arm]
        print(arm,len(subset),sum(r['terminal']=='paint' for r in subset),
              sum(r['cross_mps']<0 for r in subset),np.mean([r['cross_mps'] for r in subset]))
