"""Cross-validate arrival choices on simulated trajectories grouped by starting swim."""
import argparse
import csv
from pathlib import Path

import numpy as np
import torch
from torch import nn


class Ranker(nn.Module):
    def __init__(self, width, kind):
        super().__init__()
        self.sequence = kind == 'gru'
        if self.sequence:
            self.encoder = nn.GRU(width, 24, batch_first=True, bidirectional=True)
            self.head = nn.Linear(48, 1)
        elif kind == 'linear':
            self.head = nn.Linear(width, 1)
        else:
            self.head = nn.Sequential(nn.Linear(width, 48), nn.Tanh(), nn.Linear(48, 24),
                                      nn.Tanh(), nn.Linear(24, 1))

    def forward(self, x):
        if self.sequence:
            # All six candidate windows come from the same sensor prefix.
            x, _ = self.encoder(x)
        return self.head(x).squeeze(-1)


def folds(family):
    groups = np.unique(family)
    if len(groups) < 5:
        raise ValueError('Need at least five independent families')
    for held in np.array_split(np.random.default_rng(389).permutation(groups), 5):
        yield np.isin(family, held)


def fit(x, target, held, kind, device):
    train = x[~held]
    z = np.clip((x-train.mean((0, 1)))/train.std((0, 1)).clip(.001), -4., 4.)
    torch.manual_seed(379)
    inputs = torch.as_tensor(z[~held], dtype=torch.float32, device=device)
    labels = torch.as_tensor(target[~held], dtype=torch.float32, device=device)
    model = Ranker(x.shape[-1], kind).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=.005, weight_decay=.02)
    for _ in range(200):
        idx = torch.randint(len(inputs), (64,), device=device)
        pred = model(inputs[idx])
        loss = nn.functional.binary_cross_entropy_with_logits(pred, labels[idx])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    with torch.no_grad():
        logits = model(torch.as_tensor(z[held], dtype=torch.float32, device=device))
        return logits.sigmoid().cpu().numpy()


def early_choice(initial, hit, seconds, held):
    """Select a time penalty from training swims, then rank unseen candidates."""
    penalties = np.arange(0., 3.05, .05)
    delay = np.arange(initial.shape[1])
    choices = (initial[:, None, :]+penalties[None, :, None]*delay).argmin(2)
    ids = np.flatnonzero(~held)[:, None], choices[~held]
    utility = hit[ids] * (1.-.02*seconds[ids])
    return choices[held, utility.mean(0).argmax()]


def evaluate(data, device):
    family, x, y = data['family'], data['x'], data['y']
    if x.shape[:2] != (len(family), 6) or y.shape != (len(family), 6, 4):
        raise ValueError('Expected six trajectory windows per swim')
    initial, angle, _, seconds = y.transpose(2, 0, 1)
    hit = angle <= 180/7
    for fold, held in enumerate(folds(family)):
        # Initial predicted angle is available after two search generations.
        # The refined angle and time are for supervision and scoring only.
        choices = {'immediate': np.zeros(held.sum(), dtype=int),
                   'lowest_angle': initial[held].argmin(1),
                   'early_angle': early_choice(initial, hit, seconds, held)}
        for probe in (False, True):
            features = np.concatenate([x, initial[..., None]], -1) if probe else x
            forecasts = []
            for kind in ('linear', 'mlp', 'gru'):
                prob = fit(features, hit, held, kind, device)
                forecasts.append(prob)
                choices[kind+('_probe' if probe else '')] = (prob-.02*x[held, :, 0]).argmax(1)
            # Average three forecasts trained on the same families, then
            # apply the time penalty once to the probability of first touch.
            consensus = np.mean(forecasts, axis=0)-.02*x[held, :, 0]
            choices['ensemble'+('_probe' if probe else '')] = consensus.argmax(1)
        for name, selected in choices.items():
            for row, k in zip(np.flatnonzero(held), selected):
                yield dict(fold=fold, family=family[row], row=row, model=name, turns=k,
                           hit=int(hit[row, k]), seconds=seconds[row, k], angle=angle[row, k])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--device', default='cuda')
    args = parser.parse_args()
    with np.load(args.dataset) as data:
        rows = list(evaluate(data, args.device))
    with args.out.open('x', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    for name in dict.fromkeys(r['model'] for r in rows):
        block = [r for r in rows if r['model'] == name]
        hits = [r['seconds'] for r in block if r['hit']]
        print(name, len(hits), '/', len(block), 'median seconds on hits', np.median(hits) if hits else None)
