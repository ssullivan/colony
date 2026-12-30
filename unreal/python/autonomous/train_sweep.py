"""Train a compact rotation forecast without changing steering or propulsion."""
import argparse
import json
import math
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import DT
from .timing import Arrival, HORIZONS, HORIZON_SECONDS, SAMPLES, STRIDE, Sweep


def arcs(n, *, optics='moving'):
    """Only training knows the period or where a hidden mark really is."""
    kind = torch.rand(n, 1)
    period = 4.7 + 2.6 * torch.rand(n, 1)
    # Mix continuously varied rotations with the ordinary slow and fast
    # rotations. No path ID or period enters the deployed network.
    period = torch.where(kind < .2, 3., torch.where(kind < .65, 6., period))
    if optics in ('moving', 'wide'):
        # Most training passes last as long as one of the worker's
        # rotations. Keep some in-between periods so the model still
        # has to infer motion from what it sees.
        varied = 4.8 + .8 * torch.randint(4, (n, 1))
        period = torch.where((kind >= .65) & (kind < .9), varied, period)
        if optics == 'wide':
            # A short glimpse is ambiguous. Include plenty of ordinary
            # rotations with a noisy apparent width, so an unusually wide
            # glimpse need not always imply a fast turn.
            period = torch.where((kind >= .15) & (kind < .75), 6., period)
    rate = math.tau / period
    phase = torch.rand(n, 1) * math.tau
    ages = torch.arange(SAMPLES) * (DT * STRIDE)
    angle = phase - rate * ages
    # The visible interval shifts when the fish approaches from the
    # side. Slight calibration errors can persist over a whole sweep.
    sine = angle.sin()
    apparent = sine + .16 * torch.randn(n, 1)
    visible = (angle.cos() > 0) & (apparent.abs() < .49 + .12 * torch.rand(n, 1))
    visible &= ages < 11. * torch.rand(n, 1)
    visible &= ages >= (torch.rand(n, 1) - .55).relu() * 2.6
    visible &= torch.rand_like(angle) > .07
    # The edge of a curved mark recedes from the camera. In recorded
    # passes its measured sweep is often a few percent narrower than
    # the true one. Without this variation a narrow arc looks like slow
    # rotation, and the fish expects the next pass too late.
    width = 1.
    if optics == 'wide':
        width = .885 + .165 * torch.rand(n, 1)
    elif optics != 'ideal':
        minimum = .89 if optics == 'moving' else .915
        width = minimum + .10 * torch.rand(n, 1)
    along = width * sine + .035 * torch.randn(n, 1) + .014 * torch.randn_like(angle)
    across = .026 * torch.randn(n, 1) + .01 * torch.randn_like(angle)
    if optics != 'ideal':
        # Include both axes and tilted caps in the comparison to the
        # earlier model, which reads each image coordinate separately.
        tilt = torch.rand(n, 1) * math.tau
        c, s = tilt.cos(), tilt.sin()
        along, across = c * along - s * across, s * along + c * across
    samples = torch.stack((along.abs(), across.abs(), torch.ones_like(angle)), -1)
    return samples * visible[..., None], phase, rate


def objective(model, history, phase, rate):
    forecast, angle, speed, age = model.estimate(history.flatten(1))
    target = (phase + rate * torch.arange(HORIZONS) * HORIZON_SECONDS).cos()
    # Angles differing by a complete revolution are the same sighting.
    # All visible marks are on the front hemisphere, so wrap the target
    # into the small signed interval around the front of the sphere.
    last = phase - rate * age
    actual = torch.atan2(last.sin(), last.cos())
    seen = history[..., 2].sum(1, keepdim=True) > 0
    # Give the network a direct signal about rotation rate. A small
    # mistake here compounds over the long interval behind the sphere.
    error = (forecast - target).square().mean(1, keepdim=True)
    error += F.smooth_l1_loss(angle, actual, beta=.1, reduction='none')
    error += F.smooth_l1_loss(speed, rate, beta=.06, reduction='none')
    return (error * seen).sum() / seen.sum().clamp_min(1)


def train(source, out, updates=3500, seed=247, optics='moving'):
    if out.exists():
        raise FileExistsError(out)
    if updates < 1:
        raise ValueError('Training requires at least one update')
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    ck = torch.load(source, weights_only=True, map_location='cpu')
    if (ck['schema'] != 1 or not ck.get('stabilized') or ck.get('sweep')
            or ck['sample_seconds'] != DT * STRIDE):
        raise ValueError('Start from a stabilized direct forecast at the current camera rate')
    net = Arrival(stabilized=True)
    net.load_state_dict(ck['weights'])
    net.requires_grad_(False)
    previous = net.predict
    # Freeze the old speed head first. Replacing only the predictor
    # afterwards leaves its new weights trainable and the drive untouched.
    net.predict = Sweep()
    # Keep exactly the old behavior until the first reliable glimpse.
    net.predict.prior.copy_(previous(torch.zeros(SAMPLES * 3)))
    optimizer = torch.optim.AdamW(net.predict.parameters(), lr=.003)
    start = perf_counter()
    for step in range(updates):
        loss = objective(net.predict, *arcs(384, optics=optics))
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        if step == updates * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .2
    with torch.no_grad():
        history, phase, rate = arcs(4096, optics=optics)
        seen = (history[..., 2].sum(1) >= 4) & (history[:, 0, 2] == 0)
        report = dict(seed=seed, updates=updates, optics=optics, seconds=perf_counter() - start,
                      hidden=int(seen.sum()), source=fingerprint(source))
        for label, model in [('before', previous), ('after', net.predict)]:
            curves = model(history.flatten(1))
            report[label] = {}
            for seconds in (1, 2):
                predicted = curves[:, round(seconds / HORIZON_SECONDS)]
                actual = (phase + rate * seconds).cos()[:, 0]
                report[label][str(seconds)] = float((predicted - actual)[seen].abs().mean())
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(ck, weights=net.state_dict(), sweep=True, sweep_training=report), out / 'timing.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--updates', type=int, default=3500)
    parser.add_argument('--seed', type=int, default=247)
    parser.add_argument('--optics', choices=('wide', 'moving', 'mixed', 'ideal'), default='moving',
                        help='Training distribution for apparent arc widths and rotation speeds')
    train(**vars(parser.parse_args()))
