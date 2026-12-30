"""Ask what the teacher would do after a student's mistake, then imitate that answer.

The teacher labels a real observation. The *next* observation still belongs
to the command that actually moved the fish. Replacing both would train on
a fictional recovery and hide the very mistakes we wanted to study.
"""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import ROOT, fingerprint
from .imitation import batch, fit, load_split
from .policy import INPUTS
from .sequences import episode, exclusions, family, read, requests, score


def check_transfer(rows, stage):
    """Audit all exposures, including the ones later vetoed by escape."""
    chosen = requests(rows, 'before_escape')
    student = requests(rows, 'probe')
    reference = student.clone()
    if stage == 'drive':
        reference[:, :2] = requests(rows, 'teacher')[:, :2]
    if not torch.equal(chosen, reference):
        raise ValueError('Student command changed before the emergency reflex')
    if stage == 'joint':
        if any(r['route'] is not None or r['decision']['teacher'] is not None for r in rows):
            raise ValueError('Unexpected route or teacher request during independent steering')
    elif stage not in ('drive', 'corrections'):
        raise ValueError('Expected a staged transfer')


def assisted(root, index, blocked):
    spec = read(root / 'experiment.json')
    stage = spec.get('transfer')
    manifest = read(root / 'manifest.json')
    if (stage not in ('drive', 'corrections') or spec.get('controller') != 'student'
            or not spec.get('experience') or 'replay_from' in spec
            or spec['hybrid_world'] != index['world'] or spec['vision'] != index['vision']
            or manifest['experiment_sha256'] != fingerprint(root / 'experiment.json')):
        raise ValueError('Need live assisted labels from the same World and optics')
    if any(family(t[0]) in blocked for t in spec['tasks']):
        raise ValueError('Collect a fresh training block, separate from all evaluations')
    for trial in score(root)['trials']:
        data = episode(root, trial, spec['rotation_ticks'])
        rows = read(Path(data['source']))['diagnostic']
        check_transfer(rows, stage)
        data['target'] = requests(rows, 'teacher')
        data['path'] = trial['path']
        if not torch.isfinite(data['target']).all():
            raise ValueError('Non-finite correction')
        yield data


def train(dataset, out, runs, epochs=60, seed=73, absolute_steering=False):
    torch.set_num_threads(1)
    index = read(dataset / 'index.json')
    blocked = set(map(family, exclusions(ROOT / 'Local', {r.resolve() for r in runs})))
    blocked.update(e['family'] for e in index['episodes'])
    extra = [e for root in runs for e in assisted(root, index, blocked)]
    if not extra or len({e['seed'] for e in extra}) != len(extra):
        raise ValueError('Need unique assisted training swims')
    train = batch(load_split(dataset, index, 'train') + extra)
    dev = batch(load_split(dataset, index, 'dev'))
    architecture = dict(hidden=128, recurrent=True, absolute_steering=absolute_steering)
    net, report = fit(train, dev, architecture, epochs, seed)
    out.mkdir(parents=True, exist_ok=False)
    metadata = dict(schema=1, inputs=INPUTS, world=index['world'], vision=index['vision'],
                    dataset_sha256=fingerprint(dataset / 'index.json'), seed=seed,
                    architecture=architecture, corrections=[e['seed'] for e in extra],
                    sources={str(r.resolve()): fingerprint(r / 'experiment.json') for r in runs})
    torch.save(extra, out / 'assisted.pt')
    torch.save(dict(metadata, weights=net.state_dict()), out / 'corrected.pt')
    (out / 'report.json').write_text(json.dumps(dict(metadata, **report), indent=2))
    print('Assisted swims', len(extra), 'selected epoch', report['selected_epoch'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('runs', nargs='+', type=Path)
    parser.add_argument('--epochs', type=int, default=60)
    parser.add_argument('--seed', type=int, default=73)
    parser.add_argument('--absolute-steering', action='store_true')
    train(**vars(parser.parse_args()))
