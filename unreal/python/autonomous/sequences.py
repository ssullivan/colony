"""Build a compact training cache from complete, independently scored teacher swims.

Run from the python directory with python -m autonomous.sequences OUT RUN ...
The original images and the worker's scoring evidence stay in each RUN.
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import random

import numpy as np
import torch

from .benchmark import ROOT, fingerprint
from .policy import DT, INPUTS, inputs
from propulsion_report import score
from rotation_panel import BLOCK_MASK


def read(path):
    return json.loads(path.read_text())


def family(seed):
    # The moving panel changes high bits to pair sphere and torus cases.
    # Fixed spin uses five extra bits to pick its four variants. Merge both
    # kinds conservatively so no sibling can leak into a different split.
    return seed & BLOCK_MASK & ~(31 << 6)


def exclusions(local, sources):
    """Include scheduled but never swum validation blocks as well as past tests."""
    blocked = set()
    for path in local.glob('*/experiment.json'):
        if path.parent.resolve() in sources:
            continue
        spec = read(path)
        if 'replay_from' in spec:
            continue
        for task in spec.get('tasks', []):
            if isinstance(task, list) and task and isinstance(task[0], int):
                blocked.add(task[0] & BLOCK_MASK)
        for key in ('rotation_timing', 'steering_model'):
            blocked.update(seed & BLOCK_MASK for seed in (spec.get(key) or {}).get('training_seeds', []))
    for prefix in ('decision', 'window', 'advantage', 'delay', 'resweep', 'fast-launch'):
        for path in local.glob(prefix + '-*.json'):
            # Reports and schedules share a naming convention. Only a
            # versioned schedule has a dictionary of named parts.
            data = read(path)
            if not isinstance(data, dict) or not isinstance(data.get('parts'), dict):
                continue
            blocked.update(data.get('excluded', []))
            for tasks in data['parts'].values():
                blocked.update(task[0] & BLOCK_MASK for task in tasks)
    return blocked


def partition(seeds, blocked, split_seed):
    if len(set(seeds)) != len(seeds):
        raise ValueError('Duplicate swim seed. Include each teacher episode once.')
    if set(map(family, seeds)) & set(map(family, blocked)):
        raise ValueError('A previous or reserved scenario overlaps these recordings')
    groups = sorted({family(seed) for seed in seeds})
    if len(groups) < 3:
        raise ValueError('Need at least three independent families for train, development and test')
    random.Random(split_seed).shuffle(groups)
    # Lock these assignments before opening the recorded actions or scores.
    # Development selects the checkpoint. Test is reserved for the final report.
    n_test = max(1, round(len(groups) * .2))
    n_dev = max(1, round(len(groups) * .15))
    names = ['test'] * n_test + ['dev'] * n_dev + ['train'] * (len(groups) - n_test - n_dev)
    labels = dict(zip(groups, names))
    return {seed: labels[family(seed)] for seed in seeds}


def audit_run(root):
    spec = read(root / 'experiment.json')
    if (spec.get('controller') != 'teacher' or spec.get('experience') != 1
            or 'replay_from' in spec or spec.get('order') != ['B'] or not spec.get('stop_at_impact')):
        raise ValueError(f'{root} needs a live --controller teacher --experience run. '
                         'Legacy traces lack the frozen encoding, route preview and final sensor response.')
    manifest = read(root / 'manifest.json')
    if (manifest['schema'] != 1 or manifest['experiment_sha256'] != fingerprint(root / 'experiment.json')
            or manifest['arms']['B']['sha256'] != spec['hybrid_world']):
        raise ValueError('Controller or world fingerprint differs from the live experiment')
    return spec


def requests(rows, key):
    fields = ('pitch_rad_s', 'yaw_rad_s', 'speed_mps', 'glide')
    return torch.tensor([[r['decision'][key][name] for name in fields] for r in rows], dtype=torch.float32)


def history(applied, sent):
    # At tick zero nothing has been sent. At tick i, draw only from i-1.
    # Shifting inside each episode prevents unrelated swims sharing a tail command.
    commands = torch.cat((applied, sent), -1)
    return torch.cat((torch.zeros_like(commands[:1]), commands[:-1]))


def episode(root, trial, limit):
    path = root / f"{trial['seed']}-{trial['arm']}.json"
    record = read(path)
    rows = record['diagnostic']
    n = len(rows)
    expected = round(trial['first_s'] / DT) if trial['touched'] else limit
    if record['seed'] != trial['seed'] or not n or n != expected:
        raise ValueError(f'{path} does not end at first contact or timeout')
    eyes = np.load(path.with_suffix('.npy'), mmap_mode='r')
    if eyes.shape != (n, 2, 256, 256) or eyes.dtype != np.uint8:
        raise ValueError(f'Missing stereo exposure in {path}')

    with np.load(path.with_suffix('.lesson.npz')) as lesson:
        ack = torch.tensor([r['ack'] for r in rows] + [int(lesson['final_ack'])])
        seconds = torch.from_numpy(lesson['seconds'])
        if (len(seconds) != n+1 or not torch.all(ack.diff() == 2)
                or not torch.all((seconds.diff() - DT).abs() < 1e-5)):
            raise ValueError(f'Misaligned exposure clock in {path}')
        sensors = torch.tensor([r['sensors'] for r in rows] + [lesson['final_sensors'].tolist()])
        poses = torch.from_numpy(lesson['poses'])
        if not torch.equal(poses[:, :2], torch.tensor([r['pose'] for r in rows])):
            raise ValueError('Measured eye poses do not match the encoder inputs')
        if lesson['final_eyes'].shape != eyes.shape[1:]:
            raise ValueError('Missing terminal stereo pair')
        preview = torch.from_numpy(lesson['preview'])
        has_preview = torch.from_numpy(lesson['has_preview'])
        encoded = torch.from_numpy(lesson['encoded'])
        final_pose = torch.from_numpy(lesson['final_pose'])

    intended = requests(rows, 'before_escape')
    applied = requests(rows, 'applied')
    sent = torch.tensor([r['action'] + [r['fin']] for r in rows])
    escape = torch.tensor([r['decision']['escape_phase'] for r in rows])
    if not torch.equal(escape != 0, torch.tensor([r['escape'] for r in rows])):
        raise ValueError('Inconsistent emergency override')
    if not torch.equal(applied[escape == 0], intended[escape == 0]):
        raise ValueError('Unexplained teacher override')

    # The time budget is known at reset. Never use n here. It encodes how
    # soon the future contact happens, information a live fish cannot have.
    remaining = (limit - torch.arange(n, dtype=torch.float32))[:, None] * DT
    x = inputs(encoded, sensors[:-1], poses, remaining, history(applied, sent))
    if not all(torch.isfinite(t).all() for t in (x, intended, applied, sent, sensors, preview)):
        raise ValueError('Non-finite observation or command')
    # Only the independently verified first physical contact can earn a
    # reward. With no intermediate reward or discount, each state's return
    # is the final result, even if the correct strategy was a long wait.
    reward = torch.zeros(n)
    reward[-1] = trial['marked']
    reason = 'timeout' if not trial['touched'] else 'paint' if trial['marked'] else 'miss'
    return dict(seed=trial['seed'], family=family(trial['seed']), source=str(path),
                path=trial['path'], shape=trial['shape'],
                x=x, target=intended, imitate=escape == 0, reward=reward, terminal=reason,
                tick=torch.arange(n), ack=ack, seconds=seconds, sensors=sensors, poses=poses,
                final_pose=final_pose, actuator_after=sensors[1:, 11:15], sent=sent, applied=applied,
                escape_phase=escape, preview=preview, has_preview=has_preview,
                visible=torch.tensor(['patch_normal' in r['prediction'] for r in rows]))


def build(roots, out, split_seed=42, local=ROOT / 'Local'):
    roots = [p.resolve() for p in roots]
    specs = [audit_run(root) for root in roots]
    spec = specs[0]
    if any(s['hybrid_world'] != spec['hybrid_world'] or s['vision'] != spec['vision'] for s in specs):
        raise ValueError('Do not mix frozen worlds or optics in a training cache')
    blocked = exclusions(local, set(roots))
    labels = partition([t[0] for s in specs for t in s['tasks']], blocked, split_seed)
    splits = defaultdict(list)
    index = []
    for root, run in zip(roots, specs):
        # Re-score from the worker log. No manually edited success column
        # or observed distance can substitute for a painted contact.
        for trial in score(root)['trials']:
            data = episode(root, trial, run['rotation_ticks'])
            part = labels[data['seed']]
            splits[part].append(data)
            index.append(dict(seed=data['seed'], family=data['family'], split=part, path=trial['path'],
                              terminal=data['terminal'], ticks=len(data['x']), source=data['source'],
                              masked=int((~data['imitate']).sum()), hidden_mark=int((~data['visible']).sum()),
                              glides=int(data['target'][:, 3].sum()),
                              reversals=int((data['target'][:, 2] < 0).sum())))
    metadata = dict(schema=1, inputs=INPUTS, world=spec['hybrid_world'], vision=spec['vision'],
                    split_seed=split_seed, excluded_blocks=sorted(blocked),
                    manifests={str(root): fingerprint(root / 'manifest.json') for root in roots})
    out.mkdir(parents=True, exist_ok=False)
    for part, episodes in splits.items():
        torch.save(episodes, out / (part + '.pt'))
    hashes = {name: fingerprint(out / (name + '.pt')) for name in splits}
    (out / 'index.json').write_text(json.dumps(dict(metadata, episodes=index, hashes=hashes), indent=2))
    print('Whole swims', dict(Counter(labels.values())), 'excluded blocks', len(blocked))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('runs', type=Path, nargs='+')
    parser.add_argument('--split-seed', type=int, default=42)
    args = parser.parse_args()
    build(args.runs, args.out, args.split_seed)
