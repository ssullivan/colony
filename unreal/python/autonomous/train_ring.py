"""Teach rotation from partial views, then score predictions during a blackout."""
import argparse
import json
import math
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import DT
from .ring_spin import RingSpin, WINDOW


def arcs(n, *, varied=False, short=False):
    """Create histories with random start phase, direction and missing frames."""
    # Include the ordinary rotation as well as a continuous range of
    # periods. The network never receives the period or target identity.
    period = 4.4 + 3.4 * torch.rand(n)
    period = torch.where(torch.rand(n) < .4, 6., period)
    if varied:
        # Include common periods as well as unseen values between them.
        # This is a training distribution only. The network still outputs
        # a continuous speed and receives no information from the worker.
        choices = 4.8 + .8 * torch.randint(4, (n,))
        period = torch.where((period != 6.) & (torch.rand(n) < .8), choices, period)
    rate = math.tau / period * torch.where(torch.rand(n) < .5, 1., -1.)
    phase = math.tau * torch.rand(n, 1)
    age = torch.arange(WINDOW) * DT
    angle = phase - rate[:, None] * age
    # The eye sees some parts of the rim better than others. A bias
    # tied to position repeats each turn. Occasional shadows give an
    # entirely wrong direction. Independent white noise alone omits both.
    bias = .14 * torch.randn(n, 1) * (angle + math.tau * torch.rand(n, 1)).sin()
    if varied:
        # As the eye approaches the tube, a changing viewing angle can
        # bias a whole group of readings in the same direction. Teach the
        # network that a short burst of drift need not mean a faster turn.
        bias += .22 * torch.randn(n, 1) * torch.exp(-age / 1.5)
        bias += .11 * torch.randn(n, 1) * (2 * angle + math.tau * torch.rand(n, 1)).sin()
    noise = (.05 + .16 * torch.rand(n, 1)) * torch.randn_like(angle)
    bad = torch.rand_like(angle) < .04
    measured = angle + bias + noise + bad * math.tau * torch.rand_like(angle)
    span = .6 + 11. * torch.rand(n, 1)
    if short:
        # A quick swim can leave only a handful of frames before the
        # paint disappears. Reserve a third of the batch for this case.
        span[:n // 3] = .15 + 1.85 * torch.rand(n // 3, 1)
    seen = age < span
    seen &= torch.rand_like(angle) > .15
    seen &= (age - 9. * torch.rand(n, 1)).abs() > .8 * torch.rand(n, 1)
    seen[:, 0] = True
    samples = torch.stack((measured.cos(), measured.sin()), -1) * seen[..., None]
    return samples, phase, rate


def forecast(model, history, phase, rate, seconds):
    speed, direction = model.estimate(history)
    predicted = model.project(speed, direction, seconds)
    angle = phase + rate[:, None] * seconds
    target = torch.stack((angle.cos(), angle.sin()), -1)
    return predicted, target, speed


def train(reader, out, updates=2400, seed=718, varied=False, short=False):
    if out.exists():
        raise FileExistsError(out)
    if updates < 1:
        raise ValueError('Training needs at least one update')
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    reader_hash = fingerprint(reader)
    model = RingSpin(contrast=short)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
    start = perf_counter()
    # Penalize drift through long gaps, not just a good next frame.
    seconds = torch.arange(0., 7., .5)
    for step in range(updates):
        history, phase, rate = arcs(256, varied=varied, short=short)
        predicted, target, speed = forecast(model, history, phase, rate, seconds)
        # The direct rate loss also discourages an extra full revolution
        # that happens to give the right angle at a single future time.
        loss = F.mse_loss(predicted, target) + F.smooth_l1_loss(speed, rate, beta=.05)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        if step == updates * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .2
    with torch.no_grad():
        history, phase, rate = arcs(2048, varied=varied, short=short)
        seconds = torch.tensor([1., 3., 5.])
        predicted, target, speed = forecast(model, history, phase, rate, seconds)
        # A one-second glimpse and a long steady view put very different
        # demands on the model. Keep the counts and errors separate so
        # changing the training mix cannot disguise weak early forecasts.
        count = history.any(-1).sum(-1)
        enough = count >= 80
        brief = count < 40
        degrees = F.cosine_similarity(predicted, target, dim=-1).clamp(-1., 1.).acos().rad2deg()
        report = dict(seed=seed, updates=updates, varied=varied, short=short, seconds=perf_counter() - start,
                      histories=int(enough.sum()), reader=reader_hash,
                      rate_mae=float((speed - rate)[enough].abs().mean()),
                      median_deg=degrees[enough].median(0).values.tolist(),
                      brief_histories=int(brief.sum()),
                      brief_median_deg=degrees[brief].median(0).values.tolist())
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, dt=DT, contrast=short, weights=model.state_dict(), reader=reader_hash,
                    training=report), out / 'spin.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reader', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--updates', type=int, default=2400)
    parser.add_argument('--seed', type=int, default=718)
    parser.add_argument('--varied', action='store_true', help='Include correlated errors near the tube')
    parser.add_argument('--short', action='store_true', help='Emphasize brief glimpses and small differences in fit')
    train(**vars(parser.parse_args()))
