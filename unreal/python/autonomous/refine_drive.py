"""Isolated experiment on learning speed from simulated final approaches.

The simulated distance error improved but more real crossings missed.
Keep this experiment separate so rotation training never silently changes
the speed weights. See SWEEP_RESULTS.md for the live comparison.
"""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import DT
from .timing import Arrival, SAMPLES, STRIDE
from .train_timing import views


def closing_views(predict, n, steps):
    """Produce a sequence of imperfect forecasts ending at a front-facing mark.

    The real controller has to live with the errors of its own predictions.
    Keep the original visual network frozen and let it see only the samples
    already available at each decision. In particular a late glimpse cannot
    make an earlier speed request more accurate during training.
    """
    period = 4.7 + 2.6 * torch.rand(n, 1)
    kind = torch.rand(n, 1)
    period = torch.where(kind < .25, 3., torch.where(kind < .65, 6., period))
    tilt = torch.rand(n, 1) * math.pi / 2
    tilt = torch.where(period == 3., math.pi / 2, tilt)
    axis = torch.stack((tilt.cos(), tilt.sin()), -1)
    span = STRIDE * (SAMPLES - 1)
    seconds = (torch.arange(steps + span) - steps) * DT
    phase = math.tau * seconds / period
    # A small bias can persist throughout a view from an oblique angle.
    # Independent pixel noise alone would average away unrealistically.
    xy = phase.sin()[..., None] * axis + .025 * torch.randn(n, 1, 2)
    xy += .015 * torch.randn_like(xy)
    apparent = xy + .15 * torch.randn(n, 1, 2)
    visible = (phase.cos() > 0) & (apparent.square().sum(-1) < .31)
    visible &= seconds >= -(4. + 7. * torch.rand(n, 1))
    visible &= seconds < -(.12 + .92 * torch.rand(n, 1))
    visible &= torch.rand_like(phase) > .08
    samples = torch.cat((xy.abs(), torch.ones_like(phase[..., None])), -1) * visible[..., None]
    # Each strided window is newest first, like PaintHistory in a swim.
    windows = samples.unfold(1, span + 1, 1)[..., ::STRIDE].flip(-1).transpose(-1, -2)
    return predict(windows.flatten(-2))


def finish(model, reference, n, steps):
    """Learn from signed range error at the moment the paint faces forward.

    A positive gap means the fish was late. A negative one means it would
    have hit the unpainted surface already. Continuing the simulated body
    past that surface lets either kind of miss teach the earlier requests.
    The desired instant and period never enter the speed network.
    """
    with torch.no_grad():
        curves = closing_views(model.predict, n, steps)
    # A fish turning toward a crossing target spends some of its speed
    # on sideways motion. Vary the fraction that actually closes the gap.
    forward = .88 + .12 * torch.rand(n, 1)
    lag = .15 + .16 * torch.rand(n, 1)
    speed = .35 + .85 * torch.rand(n, 1)
    cruise = .48 + .65 * torch.rand(n, 1)
    gap = forward * (steps * DT * cruise + lag * (speed - cruise))
    preference = 1.2 + .6 * torch.rand(n, 1)
    previous = speed
    penalty = 0.
    for forecast in curves.unbind(1):
        feedback = torch.cat((forecast, gap, speed, preference), -1)
        request = model.drive(feedback)
        # Preserve the original policy away from the final approach. A
        # speed command that works for one short finish can be disastrous
        # several meters out when another whole revolution is available.
        with torch.no_grad():
            old = reference(feedback)
        penalty = penalty + (request - old).square() + .2 * (request - previous).square()
        previous = request
        acceleration = ((request.clamp(0., 1.5) - speed) / lag).clamp(-2.5, 1.65)
        next_speed = speed + DT * acceleration
        gap = gap - DT * forward * (speed + next_speed) * .5
        speed = next_speed
    loss = F.smooth_l1_loss(gap, torch.zeros_like(gap), beta=.08)
    return loss + .25 * penalty.mean() / steps, gap


def retain_cruise(model, reference, n):
    """Rehearse earlier decisions while the student learns to finish.

    Every simulated finish ends with a mark facing us. Learning only
    from those cases encouraged the fish to race toward an invisible
    mark even at the start. Sample arbitrary phases here, including
    periods when the fish has to wait for a later revolution.
    """
    with torch.no_grad():
        history, *_ = views(n, varied=True, stabilized=True)
        forecasts = model.predict(history.flatten(1))
        gap = .1 + 6.5 * torch.rand(n, 1)
        speed = .25 + 1.1 * torch.rand(n, 1)
        original = 1.1 + .6 * torch.rand(n, 1)
        inputs = torch.cat((forecasts, gap, speed, original), 1)
        target = reference(inputs)
    return F.mse_loss(model.drive(inputs), target)


def refine(source, out, updates=400, seed=351):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    checkpoint = torch.load(source, weights_only=True, map_location='cpu')
    if (checkpoint['schema'] != 1 or not checkpoint.get('stabilized') or checkpoint.get('sweep')
            or checkpoint['sample_seconds'] != DT * STRIDE):
        raise ValueError('Use a stabilized direct forecast at the current sampling rate')
    model = Arrival(stabilized=True)
    model.load_state_dict(checkpoint['weights'])
    model.predict.requires_grad_(False)
    reference = deepcopy(model.drive).requires_grad_(False)
    optimizer = torch.optim.AdamW(model.drive.parameters(), lr=.0003)
    start = perf_counter()
    for update in range(updates):
        # Mix short and long finishes so the number of ticks in a batch
        # cannot stand in for an estimate of time to contact.
        steps = int(torch.randint(18, 57, ()))
        loss, _ = finish(model, reference, 112, steps)
        loss = loss + 2. * retain_cruise(model, reference, 384)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.drive.parameters(), 1.)
        optimizer.step()
        if update == updates * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .25
    report = dict(source=fingerprint(source), updates=updates, seed=seed, seconds=perf_counter() - start)
    with torch.no_grad():
        baseline = deepcopy(model)
        baseline.drive = reference
        for label, actor in [('before', baseline), ('after', model)]:
            torch.manual_seed(seed + 1)
            gaps = torch.cat([finish(actor, reference, 256, t)[1] for t in (20, 30, 40, 50)])
            report[label] = dict(mean_gap_m=float(gaps.mean()), mae_m=float(gaps.abs().mean()))
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(checkpoint, weights=model.state_dict(), refinement=report), out / 'timing.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--updates', type=int, default=400)
    parser.add_argument('--seed', type=int, default=351)
    refine(**vars(parser.parse_args()))
