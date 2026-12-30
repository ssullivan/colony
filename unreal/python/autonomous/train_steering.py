"""Fit the independent turn head on cached measurements without running Unreal."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .imitation import load_split
from .policy import bounded, load_student
from .sequences import read
from .steering import TurnHead

# Give the first second of each swim equal weight to the remainder.
# These are rare examples of acquisition. The live head receives no clock.
ACQUISITION_TICKS = 20


@torch.no_grad()
def samples(student, episodes, measurements):
    fields = []
    for e in episodes:
        x = e['x']
        sight = measurements[e['seed']]
        if sight.shape != (len(x), 4) or not torch.isfinite(sight).all():
            raise ValueError('Invalid or misaligned rim measurements')
        original = bounded(student(x[None])[0][0])
        fields.append((sight, e['target'][:, :2], original[:, :2], e['imitate'],
                       torch.arange(len(x)) < ACQUISITION_TICKS))
    return tuple(map(torch.cat, zip(*fields)))


def metrics(turn, data):
    _, target, _, valid, early = data
    error = (turn - target).abs().mean(-1)
    return dict(acquisition_mae=float(error[valid & early].mean()),
                remaining_mae=float(error[valid & ~early].mean()),
                all_mae=float(error[valid].mean()))


def train(dataset, cache, student, out, seed=832, epochs=300):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    index = read(dataset / 'index.json')
    saved = torch.load(cache, map_location='cpu', weights_only=True)
    if saved['schema'] != 1 or saved['dataset'] != fingerprint(dataset / 'index.json'):
        raise ValueError('Detector cache does not match the episode split')
    net = load_student(student, index['world'], index['vision'])
    train, dev = [samples(net, load_split(dataset, index, part), saved[part])
                  for part in ('train', 'dev')]
    sight, target, _, valid, early = train
    head = TurnHead()
    optimizer = torch.optim.AdamW(head.parameters(), lr=.01)
    best = float('inf')
    for epoch in range(1, epochs + 1):
        # The teacher may deliberately aim at a point on the rim. Robust
        # regression limits the influence of an unusual last-second turn.
        error = F.smooth_l1_loss(head(sight), target, reduction='none', beta=.1)
        loss = .5 * (error[valid & early].mean() + error[valid & ~early].mean())
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        with torch.no_grad():
            result = metrics(head(dev[0]), dev)
        score = result['acquisition_mae'] + result['remaining_mae']
        if score < best:
            best = score
            weights = deepcopy(head.state_dict())
            report = dict(selected_epoch=epoch, dev=result, original=metrics(dev[2], dev))
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, head=weights, detector=saved['detector'], vision=index['vision'],
                    student=fingerprint(student), cache=fingerprint(cache), seed=seed),
               out / 'steering.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('dataset', 'cache', 'student', 'out'):
        parser.add_argument(arg, type=Path)
    train(**vars(parser.parse_args()))
