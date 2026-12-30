"""Train arrival timing with synthetic partial views and simulated straight approaches.

All phase, period and contact calculations stay here. Real swims use
only the visible cap, a distance estimate and the fish's own feedback.
"""
import argparse
import json
import math
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import DT
from .timing import Arrival, HORIZONS, HORIZON_SECONDS, SAMPLES, STRIDE


def views(n, *, varied=False, stabilized=False):
    """Generate [batch, history, 3] visible samples and a future training target.

    The cap disappears around the back of the sphere. Missing detections
    remain zero. A separate presence bit distinguishes a centered patch
    from an empty image. Mirroring a sweep does not change when it returns.
    """
    phase = torch.rand(n, 1) * math.tau
    fast = torch.rand(n, 1) < (.2 if varied else .5)
    period = torch.where(fast, 3., 6.)
    if varied:
        # A vertical sweep on a moving sphere can take just as long as
        # a horizontal one. Vary the time separately from the tilt so
        # the model has to use the spacing of its observations.
        change = ~fast & (torch.rand(n, 1) < .75)
        period = torch.where(change, 4.7 + 2.6 * torch.rand(n, 1), period)
    omega = math.tau / period
    ages = torch.arange(SAMPLES) * (DT * STRIDE)
    angle = phase - omega * ages
    # Fixed-center tasks rotate horizontally or vertically. Add tilted
    # long-period arcs and camera roll so the axes need not be exact.
    tilt = torch.where(fast, math.pi / 2, 0.) + .10 * torch.randn(n, 1)
    oblique = ~fast & (torch.rand(n, 1) < (.85 if varied else .25))
    tilt = torch.where(oblique, torch.rand(n, 1) * math.pi / 2, tilt)
    axis = torch.stack((tilt.cos(), tilt.sin()), -1)
    noise = .014 if stabilized else .025 if varied else .04
    xy = angle.sin()[..., None] * axis + noise * torch.randn(n, SAMPLES, 2)
    # Looking from the side changes which part of the sweep we can
    # measure. A stabilized camera still has this visibility limit, but
    # its measurements are expressed in the axes at the start of the swim.
    apparent = xy + .11 * torch.randn(n, 1, 2) if varied else xy
    # The visual measurement accepts a mark well inside the rim. Teach
    # the model about short histories, lost frames and close-up clipping.
    threshold = .79 + .1 * torch.rand(n, 1)
    visible = angle.cos() > threshold
    if varied:
        visible = (angle.cos() > 0) & (apparent.square().sum(-1) < 1 - threshold.square())
    visible &= ages < torch.rand(n, 1) * 12
    visible &= torch.rand(n, SAMPLES) > .15
    visible &= ages >= (torch.rand(n, 1) - .65).relu() * 2
    measured = xy if stabilized else apparent
    samples = torch.cat((measured.abs(), torch.ones(n, SAMPLES, 1)), -1) * visible[..., None]
    future = (phase + omega * torch.arange(HORIZONS) * HORIZON_SECONDS).cos()
    return samples, future, phase, omega


def approaches(n, phase, omega):
    """Training-only supervision from alternative simulated approach durations.

    For a speed-controlled body, the tail and water delay a change in
    speed. Approximate the distance covered in t seconds as v*t plus
    the extra distance from carrying the old speed during that lag.
    Vary the lag so the actor cannot depend on exact motor dynamics.
    """
    gap = .04 + torch.rand(n, 1) * 6.7
    speed = torch.rand(n, 1) * 1.5
    original = torch.rand(n, 1) * 1.9 - .3
    lag = .12 + .18 * torch.rand(n, 1)
    # Sample continuous attempts. Prefer accurate first contact and use
    # duration to break ties between successive revolutions. Allow some
    # reserve below maximum thrust to recover from a slow current.
    requests = .18 + torch.rand(n, 96) * 1.07
    duration = (gap + lag * (requests - speed)) / requests
    duration = torch.maximum(duration, gap / torch.maximum(speed, requests))
    alignment = (phase + omega * duration).cos()
    quality = alignment - .035 * duration
    chosen = requests.gather(1, quality.argmax(1, keepdim=True))
    return torch.cat((gap, speed, original), -1), chosen[:, 0]


def train(steering, out, steps=2400, seed=721, varied=False, stabilized=False):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    net = Arrival(stabilized=stabilized)
    optimizer = torch.optim.AdamW(net.parameters(), lr=.002)
    start = perf_counter()
    for i in range(steps):
        history, future, phase, omega = views(384, varied=varied, stabilized=stabilized)
        feedback, target = approaches(len(history), phase, omega)
        prediction = net.predict(history.flatten(1))
        # Do not let a mistake in the simplified propulsion model distort
        # the visual forecast. Learn the drive from imperfect predictions,
        # just as the real fish must do when it loses sight of the paint.
        speed = net.drive(torch.cat((prediction.detach(), feedback), 1))[:, 0]
        loss = F.mse_loss(prediction, future) + F.smooth_l1_loss(speed, target, beta=.12)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        if i == steps * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .25
    net.eval()
    with torch.no_grad():
        history, future, phase, omega = views(4096, varied=varied, stabilized=stabilized)
        feedback, target = approaches(len(history), phase, omega)
        speed, forecast = net(history, feedback)
        # Evaluate anticipation specifically on frames where the cap
        # disappeared after at least four measurements in the past.
        seen = history[:, :, 2].sum(1) >= 4
        hidden = seen & (history[:, 0, 2] == 0)
        report = dict(seed=seed, steps=steps, varied=varied, stabilized=stabilized,
                      seconds=perf_counter() - start, hidden=int(hidden.sum()),
                      hidden_1s_mae=float((forecast[hidden, 4] - future[hidden, 4]).abs().mean()),
                      hidden_2s_mae=float((forecast[hidden, 8] - future[hidden, 8]).abs().mean()),
                      drive_mae=float((speed[seen] - target[seen]).abs().mean()))
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, steering=fingerprint(steering), sample_seconds=DT * STRIDE,
                    weights=net.state_dict(), seed=seed, steps=steps, varied=varied,
                    stabilized=stabilized), out / 'timing.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steering', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--steps', type=int, default=2400)
    parser.add_argument('--seed', type=int, default=721)
    parser.add_argument('--varied', action='store_true',
                        help='Train on tilted arcs with a range of rotation periods')
    parser.add_argument('--stabilized', action='store_true',
                        help='Express paint measurements in the starting frame of the fish')
    train(**vars(parser.parse_args()))
