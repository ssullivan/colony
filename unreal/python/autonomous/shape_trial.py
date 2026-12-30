"""Swim the same crossing paths against a torus and a genuinely spiky sphere."""
import argparse
import json
from pathlib import Path

import torch

from propulsion_report import events
from rotation_panel import MOVING, VARIED
from spiky import CODE as SPIKY

from .benchmark import timings
from .live import run
from .paint import Pace
from .policy import DT
from .pursuit import Motion, load_pursuit
from .sequences import read
from .steering import VisualSteering
from .timing import load_timing


def shape_tasks(tasks):
    """Keep the water, center path and starting phase of the sphere cases.

    A torus rotates around its hole. Its paint is a sector of the tube.
    A spiky sphere keeps the tilted great-circle sweep of the original
    painted cap. The swimmer receives neither a shape code nor a path.
    """
    result = []
    for _, task in tasks:
        mode = task['mode']
        if mode not in (*MOVING[:2], *VARIED[:2]):
            continue
        if task['shape'] != 0:
            raise ValueError('Start with unmodified moving sphere cases')
        modes = MOVING if mode in MOVING else VARIED
        seed = task['seed']
        # High bits distinguish saved camera files and force an Unreal
        # reset. The shift preserves every motion bit and the tilt modulo 61.
        offset = 61 << 22
        sibling = seed + offset if seed + offset < 2**31 else seed - offset
        ring = dict(task, lesson='torus', shape=193, mode=modes[modes.index(mode) + 2],
                    seed=sibling, original_seed=seed)
        sphere = dict(task, lesson='spiky', shape=SPIKY, original_seed=seed)
        pair = [ring, sphere] if len(result) % 4 == 0 else [sphere, ring]
        result.extend(pair)
    if not result or len(set(t['seed'] for t in result)) != len(result):
        raise ValueError('Need moving spheres with distinct recording keys')
    return result


def angular_errors(episodes, state):
    """Measure each signed direction against the same exposure in the closed log.

    Merely accepting more observations could reward a detector that fires
    on shadows. Count accurate readings too. A unit direction within ten
    degrees of the mark center leaves room for steering error at contact.
    """
    all_errors = []
    for episode in episodes:
        directions = episode['surface'][:, 1:].double()
        seen = directions.any(1)
        truth = torch.tensor([state[key][:3].tolist() for key in episode['ack'].tolist()],
                             dtype=torch.float64)
        cosine = torch.nn.functional.cosine_similarity(directions[seen], truth[seen])
        all_errors.append(cosine.clamp(-1., 1.).acos().rad2deg())
    errors = torch.cat(all_errors)
    return dict(within_10=int((errors <= 10.).sum()), over_30=int((errors > 30.).sum()),
                median_deg=float(errors.quantile(.5)) if len(errors) else None)


def select_tasks(panel, first, torus_only):
    """Generate fresh paths or repeat a panel without changing its motion bits."""
    if (panel is None) == (first is None):
        raise ValueError('Supply an existing panel or --first to generate a new one')
    if panel is None:
        from .pursuit_trial import scenarios
        source = [(t['seed'], t) for t in scenarios(first)]
    else:
        source = read(panel / 'experiment.json')['tasks']
        # A previous torus panel already contains the offset recording
        # keys. Applying the sphere-to-torus conversion twice changes them.
        if torus_only and source and all(t.get('lesson') == 'torus' and t['shape'] == 193 for _, t in source):
            return [t for _, t in source]
    tasks = shape_tasks(source)
    if torus_only:
        return [t for t in tasks if t['lesson'] == 'torus']
    return tasks


def summary(out, episodes):
    state = None
    if 'surface' in episodes[0]:
        state, *_ = events((out / 'worker-8.log').read_text(errors='replace'))
    report = {}
    # A paired trial uses a single mesh. Pooling the two controllers
    # would hide which one actually reached the painted sector.
    paired = any(e.get('arm') == 'prior' for e in episodes)
    groups = {}
    for episode in episodes:
        key = episode['arm'] if paired else episode['task']['lesson']
        groups.setdefault(key, []).append(episode)
    for name, group in groups.items():
        # A hit can happen by chance. Count how often the controller
        # actually received a paint observation before reaching the mesh.
        glimpses = [int(e['surface'][:, 1:].any(1).sum()) if 'surface' in e
                    else int(e['timing'][:, 2].sum()) for e in group]
        row = dict(swims=len(group), hits=sum(e['terminal'] == 'paint' for e in group),
                   paint_samples=sum(glimpses), swims_without_paint=sum(n == 0 for n in glimpses),
                   contacts=sum(e['terminal'] in ('miss', 'paint') for e in group),
                   timeouts=sum(e['terminal'] == 'timeout' for e in group),
                   overrides=sum(int(e['forced'].sum()) for e in group),
                   control=timings(torch.cat([e['control_ms'] for e in group])),
                   ticks_per_second=1000 / float(torch.cat([e['cycle_ms'] for e in group]).mean()))
        if state is not None:
            row['directions'] = angular_errors(group, state)
        report[name] = row
        print(name, row['hits'], 'painted out of', row['swims'], 'contacts', row['contacts'])
    (out / 'shapes.json').write_text(json.dumps(report, indent=2))


def trial(bundle, student, steering, timing, pursuit, panel, out, reader=None,
          spin=None, torus_only=False, first=None, ring_drive=False, paired=None, hide_after=None):
    tasks = select_tasks(panel, first, torus_only)
    if paired and not (torus_only and spin):
        raise ValueError('Paired comparisons require --torus-only and --spin')
    if paired == 'same-speed' and not ring_drive:
        raise ValueError('Use --ring-drive for a comparison with the same World speed policy')
    paint_frames = None
    if hide_after is not None:
        if not (torus_only and reader and DT <= hide_after < float('inf')):
            raise ValueError('A cutoff needs --torus-only, --reader and at least one visible frame')
        paint_frames = round(hide_after / DT)
    if ring_drive and not spin:
        raise ValueError('The ring drive compares speed choices with learned rotation enabled')
    visual = VisualSteering(steering, student)
    clock = load_timing(timing, visual)
    lead = load_pursuit(pursuit, visual)
    reader_net = None
    if reader:
        from .surface_reader import load_reader
        reader_net = load_reader(reader, visual)
    spin_net = None
    if spin:
        if reader_net is None:
            raise ValueError('Rotation needs the signed paint directions from a surface reader')
        from .ring_spin import load_spin
        spin_net = load_spin(spin, reader_net)

    def options(*_):
        pace = Pace(clock, visual.sight, track=True, reader=reader_net, ring_drive=ring_drive,
                    paint_frames=paint_frames)
        return dict(steering=visual, timing=pace, motion=Motion(lead, spin=spin_net))

    def prior(*_):
        pace = Pace(clock, visual.sight, track=True, reader=reader_net, ring_drive=paired == 'same-speed',
                    paint_frames=paint_frames)
        return dict(steering=visual, timing=pace, motion=Motion(lead))

    arms = dict(prior=(student, prior)) if paired else {}
    arms['pursuit'] = (student, options)
    episodes = run(bundle, out, tasks, arms)
    summary(out, episodes)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'student', 'steering', 'timing', 'pursuit'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('panel', type=Path, nargs='?')
    parser.add_argument('out', type=Path)
    parser.add_argument('--paired', choices=['original', 'same-speed'], nargs='?', const='original',
                        help='Compare against the earlier pursuit model with original or shared speed policy')
    parser.add_argument('--hide-after', type=float, help='Withhold paint directions after this many seconds')
    parser.add_argument('--reader', type=Path)
    parser.add_argument('--spin', type=Path, help='Learned signed rotation checkpoint')
    parser.add_argument('--torus-only', action='store_true')
    parser.add_argument('--ring-drive', action='store_true', help='Use the World actor speed on rings')
    parser.add_argument('--first', type=int, help='Reserve fresh families instead of repeating the panel')
    trial(**vars(parser.parse_args()))
