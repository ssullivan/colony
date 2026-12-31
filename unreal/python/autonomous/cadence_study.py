"""Compare transverse forecasts on identical observations from recorded cube swims."""
import argparse
from pathlib import Path
from unittest.mock import patch

import numpy as np

from .cube_outline import Outline, harmonic
from .hull_audit import events, recordings, worker_log, write
from .interception import verify


def training_periods(panels):
    """Recover movement periods from the stereo training split only, to 0.1 s."""
    from .surface_calibration import WEIGHTS
    with np.load(WEIGHTS) as weights:
        training = set(weights['families'])
    periods = {}
    for panel in panels:
        _,_,labels,_ = events(worker_log(panel))
        for e in recordings(panel):
            if e['task']['lesson']!='cube':
                continue
            family = e['seed']%(61<<22)
            if family not in training or family in periods:
                raise ValueError('Expected unique calibration training families')
            center = np.stack([labels[int(k)][4:6] for k in e['ack']])/100.
            rate,_,_ = harmonic(np.arange(len(center))*.05,center,refine=True)
            periods[family] = round(2*np.pi/rate,1)
    if set(periods)!=training:
        raise ValueError('Incomplete calibration split')
    return sorted(set(periods.values()))


def compare(panel):
    # Observe both fits at the first dark exposure. Only the original fit
    # drives the replay, which must reproduce every motor command.
    estimate = Outline.estimate
    pairs = []

    def observe(outline,*args,**kwargs):
        original = estimate(outline,*args,**kwargs)
        if outline.tick==78:
            prior = estimate(outline,*args,**kwargs,cadence=True)
            if original is None or prior is None:
                raise ValueError('Missing early motion fit')
            pairs.append((original,prior))
        return original

    with patch.object(Outline,'estimate',observe):
        verify(panel,'surface_stride',shapes=['cube'])
    swims = [e for e in recordings(panel) if e['task']['lesson']=='cube' and e['arm']=='surface_stride']
    _,_,labels,_ = events(worker_log(panel))
    for e,(original,prior) in zip(swims,pairs,strict=True):
        start = 78
        end = len(e['sent'])-1
        fit = e['outer'][start]['hull_plan']
        if end<=start or not fit.get('advance_s') or not np.isclose(fit['depth_m'],original.depth):
            raise ValueError('Expected an early plan at the first dark exposure')
        # Simulator coordinates are used exclusively for scoring.
        here = labels[int(e['ack'][start])][1:3]
        center = labels[int(e['ack'][end])][4:6]
        seconds = (end-start)*.05

        def error(track):
            predicted = track.predict(np.array([seconds]))[0][0,1:]
            return round(float(np.linalg.norm(predicted-(center-here)/100.)*1000),3)

        yield dict(seed=e['seed'],forecast_seconds=round(seconds,2),free_rad_s=original.frequency,
                   prior_rad_s=prior.frequency,free_mm=error(original),prior_mm=error(prior))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    args = parser.parse_args()
    rows = [row for panel in args.panels for row in compare(panel)]
    if not rows or len({row['seed'] for row in rows})!=len(rows):
        raise ValueError('Expected distinct recorded starts')
    for key in ('free_mm','prior_mm'):
        values = [row[key] for row in rows]
        print(key,'mean',np.mean(values),'max',max(values))
    write(args.out,rows)
