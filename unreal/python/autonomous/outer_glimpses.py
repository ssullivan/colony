"""Compare initialization and one-second direction forecasts on identical optical inputs."""
import argparse
from pathlib import Path

import numpy as np
from propulsion_report import events
from .general_control import PhaseMemory
from .outer_audit import angle, write
from .outer_memory import AngularTrack, normal_at
from .replay import recordings
from .policy import DT


def compare(root):
    state, _, _, _ = events((root/'worker-8.log').read_text(errors='replace'))
    rows = []
    steps = round(1 / DT)
    for episode in recordings(root):
        if episode['arm'] != 'reference':
            continue
        keys = episode['ack'].tolist()
        for name, model in [('reference', PhaseMemory()), ('short', AngularTrack(long=False))]:
            count = 0
            first = None
            errors = []
            for i, (_, _, normal) in enumerate(episode['general'][:-steps]):
                if normal is not None and normal[0] < -.62:
                    count += 1
                forecast = model.advance(normal)
                if forecast is None or model.confidence < .1:
                    continue
                if first is None:
                    first = count
                errors.append(angle(normal_at(model, 1.), state[keys[i+steps]][:3]))
            rows.append(dict(seed=episode['seed'], mode=episode['task']['mode'], model=name,
                             period=episode['task']['spin'][0], first_samples=first,
                             forecasts=len(errors), available=len(keys)-steps,
                             mae_deg=np.mean(errors) if errors else None))
    write(root/'glimpses.csv', rows)
    for name in ('reference','short'):
        block = [r for r in rows if r['model']==name]
        print(name, 'initialized', sum(bool(r['forecasts']) for r in block), '/', len(block),
              'by four', sum((r['first_samples'] or 5)<=4 for r in block),
              'forecasts', sum(r['forecasts'] for r in block),
              'mean swim error', np.mean([r['mae_deg'] for r in block if r['forecasts']]) if any(r['forecasts'] for r in block) else None)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    compare(parser.parse_args().root)
