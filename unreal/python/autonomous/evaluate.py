"""Paired pilots on new swims. Use a separate sealed panel for any release decision."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

import numpy as np
import torch

from .benchmark import timings
from .contracts import Request
from .dynamics import load_heads
from .foresight import Lookahead
from .gaze import load_gaze
from .live import LESSONS, LIMIT, run, schedule
from .policy import bounded
from .sequences import read, requests, score


class DriveIntervention:
    """Repeat the same approach, then brake or coast for eight ticks.

    Each branch has its own real continuation. Only compare pairs whose
    pre-intervention observations and actions actually match.
    """

    def __init__(self, glide, start=60, duration=8):
        self.start, self.duration, self.glide = start, duration, glide
        self.tick = 0

    def __call__(self, row, belief, movement, glide):
        pitch, yaw, speed = bounded(movement).tolist()
        active = self.start <= self.tick < self.start + self.duration
        self.tick += 1
        return Request(pitch, yaw, 0. if active else speed, self.glide if active else bool(glide >= 0)), None


def teacher_panel(root):
    spec = read(root / 'experiment.json')
    if spec['controller'] != 'teacher' or spec['rotation_ticks'] != LIMIT:
        raise ValueError('Expected a 16.75 s teacher comparison')
    by_seed = {r['seed']: r for r in score(root)['trials']}
    tasks, reference = [], {}
    for seed, _, shape, mode, water, after in spec['tasks']:
        if after:
            raise ValueError('This comparison assumes constant water during each swim')
        label = 'moving' if spec.get('rotation_panel') else 'fixed'
        tasks.append(dict(seed=seed, shape=shape, mode=mode, lesson=label, water=water,
                          painted=True, blackout=[0, 0]))
        rows = read(root / f'{seed}-B.json')['diagnostic']
        reference[seed] = dict(applied=requests(rows, 'applied'), hit=bool(by_seed[seed]['marked']),
                               assisted=any(r['escape'] for r in rows))
    return tasks, reference


def paired_interval(differences, blocks, seed=19):
    """Resample independent scenario blocks. Paired variants travel together."""
    grouped = defaultdict(list)
    for block, difference in zip(blocks, differences, strict=True):
        grouped[block].append(difference)
    if len(grouped) < 2:
        return None
    means = np.array([np.mean(values) for values in grouped.values()])
    samples = np.random.default_rng(seed).choice(means, size=(10000, len(means)))
    return np.percentile(samples.mean(1), [2.5, 97.5]).tolist()


def compare(episodes, reference):
    results = {}
    for arm in sorted({e['arm'] for e in episodes}):
        group = [e for e in episodes if e['arm'] == arm]
        wins = spoiled = assisted = 0
        pairs = []
        differences = []
        for e in group:
            baseline = reference[e['seed']]
            hit = bool(e['reward'][-1])
            assisted += int(hit and e['forced'].any())
            difference = int(hit and not e['forced'].any()) - int(baseline['hit'] and not baseline['assisted'])
            differences.append(difference)
            wins += int(difference > 0)
            spoiled += int(difference < 0)
            n = min(len(e['applied']), len(baseline['applied']))
            changed = (e['applied'][:n] != baseline['applied'][:n]).any(-1).nonzero()
            pairs.append(dict(seed=e['seed'], terminal=e['terminal'], baseline_hit=baseline['hit'],
                              first_difference=int(changed[0, 0]) if len(changed) else None,
                              replay=e['source']))
        results[arm] = dict(wins=wins, spoiled=spoiled, ties=len(group) - wins - spoiled,
                            assisted_hits=assisted, pairs=pairs, mean_difference=float(np.mean(differences)),
                            interval=paired_interval(differences, [e['family'] for e in group]),
                            control=timings(torch.cat([e['control_ms'] for e in group])),
                            actor=timings(torch.cat([e['actor_ms'] for e in group])))
    return results


def evaluate(bundle, student, out, teacher=None, others=(), gaze=None, forecast=None, masks=False,
             lessons=('fixed',), repeats=1, first=101, intervention=False, disturb=False,
             steering=None, compare_folding=False):
    torch.manual_seed(first)
    arms = {'direct': (student, lambda *_: {})}
    if compare_folding and (not steering or others or gaze or masks or intervention or forecast):
        raise ValueError('Compare folding with --steering and no other policy variants')
    for name, path in others:
        arms[name] = (Path(path), lambda *_: {})
    if steering:
        from .steering import VisualSteering
        visual = VisualSteering(steering, student)
        arms['visual'] = (student, lambda *_: dict(steering=visual))
        if compare_folding:
            # Alternate reference and optimized inference on the same
            # starting conditions. Both use the exact same learned weights.
            del arms['direct']
            folded = VisualSteering(steering, student, folded=True)
            arms['folded'] = (student, lambda *_: dict(steering=folded))
    if forecast:
        heads, horizon = load_heads(forecast, student)
        arms['lookahead'] = (student, lambda w, net: dict(choose=Lookahead(w, net, heads, horizon)))
    if gaze:
        head = load_gaze(gaze, student)
        arms['gaze'] = (student, lambda *_: dict(gaze=head))
    if masks:
        for mask in ('reset', 'history', 'vision'):
            arms[mask] = (student, lambda *_, m=mask: dict(ablate=m))
    if intervention:
        arms['brake'] = (student, lambda *_: dict(choose=DriveIntervention(False)))
        arms['glide'] = (student, lambda *_: dict(choose=DriveIntervention(True)))
    if teacher:
        if disturb:
            raise ValueError('Keep camera stress tests separate from paired teacher panels')
        tasks, reference = teacher_panel(teacher)
    else:
        tasks = schedule(first, lessons, repeats)
        if disturb:
            for task in tasks:
                task.update(decoy=True, blackout=[55, 18])
    reef = any(t['lesson'] == 'reef' for t in tasks)
    if reef and not all(t['lesson'] == 'reef' for t in tasks):
        raise ValueError('Use a separate worker for reef experiments')
    episodes = run(bundle, out, tasks, arms, reef)
    if not teacher:
        baseline = 'visual' if compare_folding else 'direct'
        reference = {e['seed']: dict(applied=e['applied'], hit=bool(e['reward'][-1]),
                                     assisted=bool(e['forced'].any())) for e in episodes if e['arm'] == baseline}
    report = compare(episodes, reference)
    if intervention:
        for task in tasks:
            pair = {e['arm']: e for e in episodes if e['seed'] == task['seed']}
            a, b = pair['brake'], pair['glide']
            if min(len(a['x']), len(b['x'])) < 68 or not torch.equal(a['x'][:61], b['x'][:61]):
                raise ValueError('Intervention lacks a matched real prefix')
            if not torch.equal(a['applied'][:60], b['applied'][:60]):
                raise ValueError('Action divergence before the intervention')
    (out / 'comparison.json').write_text(json.dumps(report, indent=2))
    for name, result in report.items():
        print(name, 'wins', result['wins'], 'spoiled', result['spoiled'], 'p95', result['control']['p95_ms'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'student', 'out'):
        parser.add_argument(arg, type=Path)
    for arg in ('teacher', 'gaze', 'forecast', 'steering'):
        parser.add_argument('--' + arg, type=Path)
    parser.add_argument('--others', action='append', nargs=2, default=[])
    parser.add_argument('--masks', action='store_true')
    parser.add_argument('--intervention', action='store_true')
    parser.add_argument('--disturb', action='store_true')
    parser.add_argument('--compare-folding', action='store_true')
    parser.add_argument('--lessons', nargs='+', choices=LESSONS, default=['fixed'])
    parser.add_argument('--first', type=int, default=101)
    parser.add_argument('--repeats', type=int, default=1)
    evaluate(**vars(parser.parse_args()))
