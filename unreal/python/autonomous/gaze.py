"""Distill observed bearings, angular motion, confidence and eye aim into a separate head."""
import argparse
import json
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

from .benchmark import fingerprint
from .imitation import load_split
from .policy import HISTORY_WIDTH, load_student
from .sequences import read


class Gaze(nn.Module):
    """Share the student's real memory. No tracker is needed at deployment."""

    def __init__(self, hidden):
        super().__init__()
        self.readout = nn.Sequential(nn.Linear(hidden, 96), nn.SiLU(), nn.Linear(96, 7))
        # The worker limits horizontal and vertical gaze differently.
        self.register_buffer('degrees', torch.tensor([32., 22.]))

    def forward(self, belief):
        return self.readout(belief)[..., :2].tanh() * self.degrees


def load_gaze(path, parent):
    ck = torch.load(path, map_location='cpu', weights_only=True)
    if ck['schema'] != 1 or ck['student'] != fingerprint(parent):
        raise ValueError('Gaze checkpoint requires its own student memory')
    gaze = Gaze(ck['hidden'])
    gaze.load_state_dict(ck['weights'])
    return gaze.eval().requires_grad_(False)


@torch.no_grad()
def examples(net, episodes, augment=False):
    features, targets = [], []
    for e in episodes:
        rows = read(Path(e['source']))['diagnostic']
        # The track has [bearing x2, angular rate x2, confidence, age,
        # size]. A nonzero age marks extrapolation through a lost view.
        # Treat that as missing evidence, never a new optical measurement.
        label = torch.tensor([r['decision']['gaze_deg'] + r['track'][:6] for r in rows])
        if label.shape != (len(e['x']), 8):
            raise ValueError('Expected one gaze and track label per exposure')
        for mask in ([None, slice(-HISTORY_WIDTH, None), slice(0, 64)] if augment else [None]):
            x = e['x'].clone()
            if mask is not None:
                # Hide one group at a time. Centering makes a missing input
                # zero after normalization. Do not alter the frozen actor.
                x[:, mask] = net.center[mask]
            features.append(net.beliefs(x[None])[0][0])
            targets.append(label)
    return torch.cat(features), torch.cat(targets)


def errors(head, data):
    memory, label = data
    output = head.readout(memory)
    visible = (label[:, 6] > .15) & (label[:, 7] == 0)
    gaze = (output[:, :2].tanh() - label[:, :2] / head.degrees).abs()
    delta = (output[:, 2:6] - label[:, 2:6]).abs()
    bearing_motion = (delta * visible[:, None]).sum(0) / visible.sum().clamp_min(1)
    confidence = F.binary_cross_entropy_with_logits(output[:, 6], visible.float())
    loss = gaze.mean() + bearing_motion.mean() + .2 * confidence
    if torch.is_grad_enabled():
        return loss, None
    return loss, dict(visible=int(visible.sum()), gaze_mae_deg=(gaze * head.degrees).mean(0).tolist(),
                      bearing_and_motion_mae=bearing_motion.tolist(),
                      confidence_brier=float((output[:, 6].sigmoid() - visible.float()).square().mean()))


def train(dataset, student, out, epochs=150, seed=88):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    index = read(dataset / 'index.json')
    net = load_student(student, index['world'], index['vision'])
    hidden = net.memory.hidden_size
    head = Gaze(hidden)
    data = examples(net, load_split(dataset, index, 'train'), augment=True)
    optimizer = torch.optim.AdamW(head.parameters(), lr=.003)
    for _ in range(epochs):
        optimizer.zero_grad(set_to_none=True)
        loss, _ = errors(head, data)
        loss.backward()
        optimizer.step()
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, student=fingerprint(student), hidden=hidden, weights=head.state_dict()),
               out / 'gaze.pt')
    with torch.no_grad():
        _, report = errors(head, examples(net, load_split(dataset, index, 'test')))
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('dataset', 'student', 'out'):
        parser.add_argument(arg, type=Path)
    train(**vars(parser.parse_args()))
