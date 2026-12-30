"""Change the initial paint angle without telling the fish what changed."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import random

import numpy as np
import torch

from propulsion_report import events
from rotation_panel import WATERS

from .benchmark import ROOT, timings
from .live import run
from .paint import Pace
from .policy import DT
from .sequences import exclusions, family
from .steering import VisualSteering
from .timing import HORIZON_SECONDS, SAMPLES, STRIDE, load_timing


def paired_tasks(first, repeats=1, local=ROOT / 'Local'):
    """Each pair is one experiment. Only the initial phase bit changes.

    SpinTarget.h reads five phase bits starting at bit 16. Flipping the
    most significant one places the paint on the opposite side. These
    seeds go to the worker only. They never enter the controller.
    """
    if repeats < 1:
        raise ValueError('At least one set of pairs is required')
    rng = random.Random(first)
    blocked = {family(seed) for seed in exclusions(local, set())}
    tasks = []
    for block in range(4 * repeats):
        while True:
            seed = rng.randrange(100000, 2000000000)
            twins = [seed, seed ^ (1 << 20)]
            siblings = set(map(family, twins))
            if not blocked.intersection(siblings):
                break
        blocked.update(siblings)
        for twin in twins:
            tasks.append(dict(seed=twin, pair=block, mode='spin' + str(block % 4),
                              shape=0, water=WATERS[(block + block // 4) % 4],
                              lesson='fixed', painted=True, blackout=[0, 0]))
    return tasks


def hidden_errors(episode, state, labels, seconds):
    """Score what was predicted *before* the fish saw the later frame."""
    keys = episode['ack'].tolist()
    ticks = round(seconds / DT)
    if len(keys) <= ticks:
        return np.empty((0, 2))
    rows = episode['timing'].numpy()
    observed = rows[:, 2].astype(bool)
    # Match the network's actual input. It sees every other frame, and
    # old sightings fall out of the seven-second window. Counting all
    # detections since reset would credit the fish with evidence it lost.
    span = (SAMPLES - 1) * STRIDE
    padded = np.pad(observed, (span, 0))
    windows = np.lib.stride_tricks.sliding_window_view(padded, span + 1)
    seen = windows[:, ::STRIDE].sum(1)
    hidden = (~observed & (seen >= 4))[:-ticks]
    # The front of the target points toward the fish. Score relative to
    # that line of sight, since the fish can be moving across the target.
    direction = np.array([labels[k][:3] - labels[k][3:] for k in keys[ticks:]])
    direction /= np.linalg.norm(direction, axis=1, keepdims=True)
    normal = np.array([state[k][:3] for k in keys[ticks:]])
    truth = (direction * normal).sum(1)
    predicted = rows[:-ticks, 6 + round(seconds / HORIZON_SECONDS)]
    return np.stack((abs(predicted - truth), abs(truth)), axis=1)[hidden]


def analysis(out, episodes):
    state, _, labels, _ = events((out / 'worker-8.log').read_text(errors='replace'))
    groups = defaultdict(list)
    for e in episodes:
        groups[e['arm']].append(e)
    report = {}
    for name, group in groups.items():
        pairs = defaultdict(list)
        for e in group:
            pairs[e['task']['pair']].append(e)
        shifts = []
        for a, b in pairs.values():
            i, j = int(a['ack'][0]), int(b['ack'][0])
            np.testing.assert_allclose(labels[i][3:], labels[j][3:], atol=.001)
            np.testing.assert_allclose(state[i][:3], -state[j][:3], atol=1e-5)
            if a['terminal'] in ('paint', 'miss') and b['terminal'] in ('paint', 'miss'):
                shifts.append(abs(len(a['x']) - len(b['x'])) * DT)
        group_report = dict(swims=len(group), hits=sum(e['terminal'] == 'paint' for e in group),
                            timeouts=sum(e['terminal'] == 'timeout' for e in group),
                            overrides=sum(int(e['forced'].sum()) for e in group),
                            arrival_shifts_s=shifts,
                            control=timings(torch.cat([e['control_ms'] for e in group])),
                            actor=timings(torch.cat([e['actor_ms'] for e in group])))
        group_report['steps_per_second'] = 1000 / float(torch.cat([e['cycle_ms'] for e in group]).mean())
        if 'detections' in group[0]:
            group_report['detector_passes'] = sum(e['detections'] for e in group)
        if name == 'timed':
            for seconds in (1, 2):
                errors = np.concatenate([hidden_errors(e, state, labels, seconds) for e in group])
                if len(errors):
                    group_report[f'hidden_{seconds}s'] = dict(
                        count=len(errors), mae=float(errors[:, 0].mean()),
                        zero_baseline=float(errors[:, 1].mean()))
        report[name] = group_report
    (out / 'arrival.json').write_text(json.dumps(report, indent=2))
    for name, r in report.items():
        print(name, r['hits'], '/', r['swims'], 'timeouts', r['timeouts'],
              'paired shifts', r['arrival_shifts_s'], 'p95', r['control']['p95_ms'])


def trial(bundle, student, steering, timing, out, first, repeats=1, folded=False, track=False):
    visual = VisualSteering(steering, student, folded=folded)
    net = load_timing(timing, visual)

    def options(mask):
        # This factory runs afresh for every scene and arm. Reusing a
        # history would reveal the earlier swim's rotation to the next.
        return dict(steering=visual, timing=Pace(net, visual.sight, blind=mask, track=track))

    baseline = 'folded' if folded else 'visual'
    arms = {baseline: (student, lambda *_: dict(steering=visual)),
            'masked': (student, lambda *_: options(True)),
            'timed': (student, lambda *_: options(False))}
    episodes = run(bundle, out, paired_tasks(first, repeats), arms)
    analysis(out, episodes)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'student', 'steering', 'timing', 'out'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--first', type=int, required=True)
    parser.add_argument('--repeats', type=int, default=1)
    parser.add_argument('--folded', action='store_true')
    parser.add_argument('--track', action='store_true',
                        help='Reuse the outline while it remains visible, skipping full stereo searches')
    trial(**vars(parser.parse_args()))
