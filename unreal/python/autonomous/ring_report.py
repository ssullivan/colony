"""Score how far the paint moved after the fish stopped seeing it."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from propulsion_report import events
from .benchmark import fingerprint
from .paint import RING_RADIUS
from .policy import DT
from .replay import recordings
from .ring_spin import SpinMemory, load_spin
from .surface_reader import TORUS

# Faster swimmers can shorten natural gaps. Hide the same final stretch
# from each model too, so that a faster finish cannot improve this score.
MASK_SECONDS = (1, 3, 5)


def degrees(a, b):
    # atan2 of cross and dot gives the shorter distance on the circle,
    # including near the wrap from +180 to -180 degrees.
    return float(np.degrees(np.arctan2(abs(a[0] * b[1] - a[1] * b[0]), a @ b)))


@torch.inference_mode()
def measure(episode, model, state, labels):
    """Forecast from the same reader inputs, without changing any saved action."""
    if episode.get('reader_sha256') != model.reader:
        raise ValueError('Forecast and recording require the same reader')
    memory = SpinMemory(model)
    keys = episode['ack'].tolist()
    truth = state[keys[-1]][1:3]
    cutoffs = {len(keys) - 1 - round(s / DT): s for s in MASK_SECONDS}
    masked = {}
    seen = None
    now = None
    for tick, (shape, _, right, up) in enumerate(episode['surface'].tolist()):
        observation = None
        if shape == TORUS and (right or up):
            observation = [right, up]
            seen = tick
            last = np.array(observation)
        curve = memory.step(observation)
        if curve is not None:
            now = curve[0].numpy()
            if tick in cutoffs:
                # Freeze this instant's prediction before reading another
                # frame. The clock advances even if the blackout happened
                # to begin partway through a natural gap.
                seconds = cutoffs[tick]
                future = model.project(memory.rate, curve[0], seconds)[0].numpy()
                if np.linalg.norm(future) > 1.e-6:
                    masked[str(seconds)] = dict(forecast_deg=degrees(future, truth),
                                                held_deg=degrees(last, truth))
    # OPEN_LABEL stores the body followed by the target center in cm.
    # The controller predicts (up, right) in meters relative to launch.
    true_center = (labels[keys[-1]][4:6] - labels[keys[0]][1:3]) / 100
    true_paint = true_center + RING_RADIUS * truth
    aim = episode['motion'][-1, :, 0].numpy()[::-1]
    row = dict(seed=episode['task']['original_seed'], outcome=episode['terminal'], masked=masked,
               used_spin=episode.get('spin_sha256') == model.sha256,
               aim_error_cm=float(100 * np.linalg.norm(true_paint - aim)))
    if seen is None:
        return row
    # Compare against the direction at the final *exposure*. Physical
    # contact can be a few milliseconds later and is scored separately.
    if row['used_spin']:
        np.testing.assert_array_equal(now, episode['orbit'][-1, :2].numpy())
    gap = len(keys) - 1 - seen
    row['gap_s'] = gap * DT
    if gap and np.linalg.norm(now) > 1.e-6:
        row['forecast_deg'] = degrees(now, truth)
        row['held_deg'] = degrees(last, truth)
    return row


def summary(rows):
    hidden = [r for r in rows if 'forecast_deg' in r]
    # The same checkpoint can be evaluated on another controller's
    # recordings. Make it explicit which swims it actually controlled.
    report = dict(swims=len(rows), blind_finishes=len(hidden),
                  swims_using_this_spin=sum(r['used_spin'] for r in rows),
                  hits=sum(r['outcome'] == 'paint' for r in rows),
                  median_aim_cm=float(np.median([r['aim_error_cm'] for r in rows])))
    if hidden:
        for key in ('gap_s', 'forecast_deg', 'held_deg'):
            report['median_' + key] = float(np.median([r[key] for r in hidden]))
        report['within_10'] = sum(r['forecast_deg'] <= 10 for r in hidden)
    report['masked'] = {}
    for key in map(str, MASK_SECONDS):
        trials = [r['masked'][key] for r in rows if key in r['masked']]
        if trials:
            report['masked'][key] = dict(
                swims=len(trials),
                median_forecast_deg=float(np.median([t['forecast_deg'] for t in trials])),
                median_held_deg=float(np.median([t['held_deg'] for t in trials])))
    return report


def audit(panel, spin, out):
    torch.set_num_threads(1)
    episodes = recordings(panel)
    model = load_spin(spin)
    log = (panel / 'worker-8.log').read_text(errors='replace')
    state, _, labels, _ = events(log)
    results = {}
    for name in sorted({e['arm'] for e in episodes}):
        rows = [measure(e, model, state, labels) for e in episodes
                if e['arm'] == name and e['task']['lesson'] == 'torus']
        if rows:
            results[name] = dict(summary=summary(rows), cases=rows)
            print(name, results[name]['summary'])
    if not results:
        raise ValueError('Expected a torus panel with saved surface measurements')
    report = dict(panel=str(panel), spin=fingerprint(spin), arms=results)
    out.write_text(json.dumps(report, indent=2, allow_nan=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('panel', 'spin', 'out'):
        parser.add_argument(arg, type=Path)
    audit(**vars(parser.parse_args()))
