"""Compare four forecasts on the exact same frozen-camera histories."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

import numpy as np
from propulsion_report import events
from .adaptation import BINS, DELAYS, SECONDS, Correction
from .benchmark import fingerprint
from .replay import recordings
from .spin_trial import CLOCK, STUDENT, TURN
from .steering import VisualSteering
from .timing import load_timing
from .train_adapter import observations


def compare(root, adapter):
    clock = load_timing(CLOCK, VisualSteering(TURN, STUDENT))
    state = events((root/'worker-8.log').read_text(errors='replace'))[0]
    scores = defaultdict(list)
    for e in recordings(root):
        if e['arm'] != 'frozen':
            continue
        if e['timing_sha256'] != clock.sha256:
            raise ValueError('Wrong frozen timing model')
        truth = np.array([-state[k][0] for k in e['ack'].tolist()])
        rows = list(observations(e))
        for name in ('frozen', 'online', 'saved', 'both'):
            correction = Correction(clock, name in ('online','both'), adapter if name in ('saved','both') else None)
            curves = np.stack([correction.step(*r) for r in rows])
            if name == 'frozen':
                np.testing.assert_array_equal(curves, e['timing'][:,6:].numpy())
            errors = [abs(curves[:-delay,k] - truth[delay:]).mean() for delay,k in zip(DELAYS,BINS)]
            scores[e['task']['group']+'/'+name].append(errors)
    if not scores:
        raise ValueError('Include the frozen controller in this panel')
    summary = {k: dict(n=len(v), mae=np.mean(v, axis=0).tolist()) for k,v in scores.items()}
    data = dict(adapter=fingerprint(adapter), horizons=SECONDS, groups=summary)
    with (root/('forecast-'+data['adapter'][:12]+'.json')).open('w') as f:
        json.dump(data, f, indent=2, allow_nan=False)
    for k,v in summary.items():
        print(k, np.round(v['mae'], 3))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('adapter', type=Path)
    compare(**vars(parser.parse_args()))
