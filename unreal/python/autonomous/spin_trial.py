"""Opt-in paired tests of adaptation to unfamiliar target rotation."""
import argparse
from pathlib import Path
import random

from rotation_panel import MOVING, OBLIQUE, WATERS
from .benchmark import ROOT
from .live import run
from .paint import Pace
from .pursuit import Motion, load_pursuit
from .sequences import exclusions, family, read
from .steering import VisualSteering
from .timing import load_timing

RUNS = ROOT / 'python/runs'
WORLD = RUNS / 'phase2-1/world.pt'
STUDENT = RUNS / 'phase2-1/corrected.pt'
TURN = RUNS / 'visual-turn-1/steering.pt'
CLOCK = RUNS / 'intercept-clock-2/timing.pt'
LEAD = RUNS / 'pursuit-3/pursuit.pt'
GROUPS = dict(familiar=[3, 6], interpolation=[4.8, 5.6, 6.4, 7.2],
              unfamiliar=[2, 4, 10], change=[(6, 4), (4, 6)], transfer=[2.5, 8.5])


def panel(first, split, repeats, lessons, groups, local=ROOT / 'Local'):
    if repeats < 1 or ('transfer' in groups and split != 'final'):
        raise ValueError('Positive repeats required. Transfer speeds are final only.')
    blocked = {family(s) for s in exclusions(local, set())}
    rng = random.Random(first)
    tasks = []
    for lesson in lessons:
        for group in groups:
            for period in GROUPS[group]:
                a, b = period if isinstance(period, tuple) else (period, period)
                offset = rng.randrange(32)
                tilt_offset = rng.randrange(8)
                for i in range(repeats):
                    for _ in range(50000):
                        seed = rng.randrange(100000, 2000000000)
                        phase = (offset + 4 * (i % 8) + i // 8) % 32
                        seed = (seed & ~((31 << 16) | 2)) | (phase << 16) | (((i+offset) % 2) << 1)
                        if ((seed >> 6) % 61) * 8 // 61 != (i*3 + tilt_offset) % 8:
                            continue
                        # Partition by family even for runs outside Local.
                        if family(seed) % 3 == ('train', 'dev', 'final').index(split) and family(seed) not in blocked:
                            break
                    else:
                        raise ValueError('Could not allocate another independent scenario family')
                    blocked.add(family(seed))
                    tasks.append(dict(seed=seed, mode=OBLIQUE if lesson == 'fixed' else MOVING[(i//2+offset)%2],
                                      shape=0, water=WATERS[(i+i//4+offset)%4], lesson=lesson, painted=True,
                                      blackout=[0, 0], split=split, group=group, spin=[a, b, 2.5]))
    return tasks


def trial(out, first, split, repeats, lessons, groups, arms, adapter, repeat_panel=None):
    if set(arms) & {'saved', 'both'} and not adapter:
        raise ValueError('Saved arms require --adapter')
    visual = VisualSteering(TURN, STUDENT)
    clock = load_timing(CLOCK, visual)
    lead = load_pursuit(LEAD, visual)
    if repeat_panel:
        tasks = [t for _,t in read(repeat_panel/'experiment.json')['tasks']]
        if any(t.get('split') != split or 'spin' not in t for t in tasks):
            raise ValueError('Cannot relabel a prior panel')
    else:
        tasks = panel(first, split, repeats, lessons, groups)

    def factory(name):
        def options(*_):
            pace = Pace(clock, visual.sight, track=True)
            if name != 'frozen':
                from .adaptation import Correction
                pace.correction = Correction(clock, name in ('online', 'both'),
                                             adapter if name in ('saved', 'both') else None)
            return dict(steering=visual, timing=pace, motion=Motion(lead))
        return STUDENT, options

    run(WORLD, out, tasks, {name: factory(name) for name in arms})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--first', type=int)
    source.add_argument('--repeat-panel', type=Path)
    parser.add_argument('--split', choices=['train', 'dev', 'final'], required=True)
    parser.add_argument('--repeats', type=int, default=8)
    parser.add_argument('--lessons', nargs='+', choices=['fixed', 'moving'], default=['fixed', 'moving'])
    parser.add_argument('--groups', nargs='+', choices=list(GROUPS), default=list(GROUPS)[:-1])
    parser.add_argument('--arms', nargs='+', choices=['frozen', 'online', 'saved', 'both'], default=['frozen'])
    parser.add_argument('--adapter', type=Path)
    trial(**vars(parser.parse_args()))
