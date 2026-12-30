"""Separate speed-head experiment on noisy synthetic alignment curves."""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path

import torch
from torch.nn import functional as F
from .adaptation import TIME, load
from .benchmark import fingerprint
from .spin_trial import CLOCK, STUDENT, TURN
from .steering import VisualSteering
from .timing import load_timing
from .train_timing import approaches


def batch(n):
    periods = torch.tensor([2., 3., 4., 6., 10.])[torch.randint(5, (n, 1))]
    omega = math.tau/periods
    phase = math.tau*torch.rand(n, 1)
    feedback, target = approaches(n, phase, omega)
    predicted = omega * (1 + .06*torch.randn_like(omega))
    curve = (phase + .08*torch.randn_like(phase) + predicted*torch.tensor(TIME).float()).cos()
    return torch.cat([curve, feedback], 1), target


def train(adapter, out, steps=1000, seed=8734):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    clock = load_timing(CLOCK, VisualSteering(TURN, STUDENT))
    load(adapter, clock.sha256)
    payload = json.loads(adapter.read_text())
    if 'drive' in payload:
        raise ValueError('Start with the forecast adapter alone')
    drive = deepcopy(clock.drive).requires_grad_(True)
    optimizer = torch.optim.AdamW(drive.parameters(), lr=.0007)
    for _ in range(steps):
        x, target = batch(256)
        pred = drive(x).flatten()
        loss = F.smooth_l1_loss(pred, target, beta=.12) + .15*F.mse_loss(pred, clock.drive(x).flatten())
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
    with torch.no_grad():
        x, target = batch(8192)
        scores = {k: float((head(x).flatten()-target).abs().mean()) for k,head in
                  [('original', clock.drive), ('refined', drive)]}
    payload.update(drive={k:v.tolist() for k,v in drive.state_dict().items()},
                   drive_training=dict(adapter=fingerprint(adapter), steps=steps, seed=seed, speed_mae=scores))
    with out.open('x') as f:
        json.dump(payload, f)
    print(scores)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('adapter', type=Path)
    parser.add_argument('out', type=Path)
    train(**vars(parser.parse_args()))
