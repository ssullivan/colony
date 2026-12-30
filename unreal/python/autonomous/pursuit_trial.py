"""Compare learned interception with the original timed fish on identical swims."""
import argparse
import json
from pathlib import Path
import random

import numpy as np
import torch

from propulsion_report import events
from rotation_panel import MOVING, VARIED, WATERS

from .benchmark import ROOT, timings
from .live import run
from .paint import Pace
from .policy import DT
from .pursuit import INTERVAL, Motion, load_pursuit
from .sequences import exclusions, family, read
from .steering import VisualSteering
from .timing import HORIZON_SECONDS, SAMPLES, STRIDE, load_timing


def scenarios(first, repeats=1, local=ROOT / 'Local'):
    """Balance direction, water and period, reserving entire seed families."""
    if repeats < 1:
        raise ValueError('At least one set of swims is required')
    blocked = {family(seed) for seed in exclusions(local, set())}
    rng = random.Random(first)
    tasks = []
    for rep in range(repeats):
        for lesson in ('moving', 'varied', 'fixed'):
            for i in range(4):
                while True:
                    seed = rng.randrange(100000, 2000000000)
                    if lesson == 'varied':
                        # In the worker these two bits choose the rotation
                        # period. Cover all four before repeating any.
                        seed = (seed & ~36) | ((i & 1) << 2) | ((i >> 1) << 5)
                    if family(seed) not in blocked:
                        break
                blocked.add(family(seed))
                axis = (i + rep) % 2
                if lesson == 'fixed':
                    mode = 'spin' + str(i)
                else:
                    mode = (VARIED if lesson == 'varied' else MOVING)[axis]
                tasks.append(dict(seed=seed, mode=mode, shape=0, water=WATERS[(i + rep) % 4],
                                  lesson=lesson, painted=True, blackout=[0, 0]))
    return tasks


def forecast_errors(episode, labels):
    """Score the position forecast when its future observation finally exists.

    Measure only the axis along which the sphere moves. A vertical swim
    would otherwise get credit for predicting that the horizontal
    coordinate stays still. The comparison holds the *estimated* current
    center still, using exactly the same observations in both cases.
    """
    ticks = round(1 / DT)
    horizon = round(1 / INTERVAL)
    axis = 1 if episode['task']['mode'].endswith('H') else 2
    keys = episode['ack'].tolist()
    reference = labels[keys[0]][axis]
    truth = np.array([(labels[k][axis + 3] - reference) / 100 for k in keys[ticks:]])
    motion = episode['motion'][:-ticks].numpy()
    # Predictions are stored up first, then right. A completely empty
    # history leaves steering with the acquisition head and logs zeros.
    known = np.any(motion != 0, axis=(1, 2))
    prediction = motion[:, 2 - axis, horizon]
    still = motion[:, 2 - axis, 0]
    return np.stack((abs(prediction - truth), abs(still - truth)), axis=1)[known]


def hidden_errors(episode, state):
    """While the paint was hidden, how well did the fish predict one second ahead?

    Compare only decisions with a hidden mark, at least four earlier
    measurements still in memory and a full second of subsequent swimming.
    The worker supplies the true mark direction only after the swim.
    """
    ticks = round(1 / DT)
    horizon = round(1 / HORIZON_SECONDS)
    rows = episode['timing'].numpy()
    visible = rows[:, 2]
    # Each decision reads every second camera frame, starting with the
    # current one. Count exactly that history, including any missing rows.
    kernel = np.zeros((SAMPLES - 1) * STRIDE + 1)
    kernel[::STRIDE] = 1
    count = np.convolve(visible, kernel)[:len(rows)]
    hidden = ((visible == 0) & (count >= 4))[:-ticks]
    # Six saved measurements precede the curve. Its first entry is now.
    predicted = rows[:-ticks, 6 + horizon]
    actual = np.array([-state[k][0] for k in episode['ack'][ticks:].tolist()])
    return abs(predicted - actual)[hidden]


def report(out, episodes):
    state, _, labels, _ = events((out / 'worker-8.log').read_text(errors='replace'))
    summary = {}
    for arm in ('timed', 'prior', 'pursuit'):
        group = [e for e in episodes if e['arm'] == arm]
        if not group:
            continue
        row = {}
        for lesson in ('moving', 'varied', 'fixed'):
            swims = [e for e in group if e['task']['lesson'] == lesson]
            row[lesson] = dict(swims=len(swims), hits=sum(e['terminal'] == 'paint' for e in swims),
                               timeouts=sum(e['terminal'] == 'timeout' for e in swims))
        row['overrides'] = sum(int(e['forced'].sum()) for e in group)
        row['control'] = timings(torch.cat([e['control_ms'] for e in group]))
        row['actor'] = timings(torch.cat([e['actor_ms'] for e in group]))
        row['ticks_per_second'] = 1000 / float(torch.cat([e['cycle_ms'] for e in group]).mean())
        if arm in ('prior', 'pursuit'):
            moving = [e for e in group if e['task']['lesson'] != 'fixed']
            errors = np.concatenate([forecast_errors(e, labels) for e in moving])
            if len(errors):
                row['one_second'] = dict(samples=len(errors), predicted_mae_m=float(errors[:, 0].mean()),
                                         still_mae_m=float(errors[:, 1].mean()))
            hidden = np.concatenate([hidden_errors(e, state) for e in moving])
            if len(hidden):
                row['hidden_one_second'] = dict(samples=len(hidden), alignment_mae=float(hidden.mean()))
        summary[arm] = row
        print(arm, row['moving'], row['varied'], row['fixed'], 'p95', row['control']['p95_ms'])
    (out / 'pursuit.json').write_text(json.dumps(summary, indent=2))


def trial(bundle, student, steering, timing, pursuit, out, first=None, repeats=1,
          new_timing=None, repeat_panel=None, compare_timing=False, new_pursuit=None,
          moving_only=False):
    visual = VisualSteering(steering, student)
    original = load_timing(timing, visual)
    candidate = load_timing(new_timing, visual) if new_timing else original
    if compare_timing and (not new_timing or repeat_panel):
        raise ValueError('Compare timing on a fresh panel with two timing checkpoints')
    if original.stabilized and not (repeat_panel or compare_timing):
        raise ValueError('The baseline needs a timing checkpoint trained without stabilization')
    lead = load_pursuit(pursuit, visual)
    candidate_lead = load_pursuit(new_pursuit, visual) if new_pursuit else lead

    def baseline(*_):
        # Both clocks use the same eyes and inertial measurements. Turn
        # weights are also identical unless explicitly testing a new head.
        motion = Motion(lead) if compare_timing else None
        return dict(steering=visual, timing=Pace(original, visual.sight, track=True), motion=motion)

    def improved(*_):
        # Only weights are shared. Each trial starts with no knowledge
        # of any earlier swim, even the paired run on this same target.
        return dict(steering=visual, timing=Pace(candidate, visual.sight, track=True),
                    motion=Motion(candidate_lead))

    if repeat_panel:
        # Re-run only the candidate. The original outcomes stay in
        # their own folder. The new worker must verify every first touch
        # again because a speed change affects all later observations.
        tasks = [task for _, task in read(repeat_panel / 'experiment.json')['tasks']]
        lessons = {t['lesson'] for t in tasks}
        already_moving = moving_only and lessons == {'moving', 'varied'}
        if lessons != {'fixed', 'moving', 'varied'} and not already_moving:
            raise ValueError('Repeat a complete pursuit panel')
        arms = dict(pursuit=(student, improved))
    else:
        tasks = scenarios(first, repeats)
        previous = 'prior' if compare_timing else 'timed'
        arms = {previous: (student, baseline), 'pursuit': (student, improved)}
    if moving_only:
        tasks = [task for task in tasks if task['lesson'] != 'fixed']
    episodes = run(bundle, out, tasks, arms)
    report(out, episodes)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('bundle', 'student', 'steering', 'timing', 'pursuit', 'out'):
        parser.add_argument(key, type=Path)
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument('--first', type=int)
    selection.add_argument('--repeat-panel', type=Path)
    parser.add_argument('--repeats', type=int, default=1)
    parser.add_argument('--new-timing', type=Path)
    parser.add_argument('--compare-timing', action='store_true',
                        help='Use pursuit with both timing models')
    parser.add_argument('--new-pursuit', type=Path, help='Optional candidate steering weights')
    parser.add_argument('--moving-only', action='store_true', help='Skip the fixed-center controls')
    trial(**vars(parser.parse_args()))
