"""Teach a lead turn by backpropagating the final miss through a short swim."""
import argparse
import json
import math
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F

from body import Body
from .benchmark import fingerprint
from .paint import NOSE, RADIUS
from .policy import DT
from .pursuit import FUTURE, INTERVAL, PAST, SPACING, Pursuit


def paths(n):
    """Generate stationary axes too. A horizontal target is stationary vertically."""
    phase = math.tau * torch.rand(n, 1)
    omega = math.tau / (5. + 3. * torch.rand(n, 1))
    amplitude = (.35 + .5 * torch.rand(n, 1)) * (torch.rand(n, 1) < .65)

    def at(seconds):
        return amplitude * (phase + omega * seconds).sin()

    return at


def glimpses(n):
    """Simulate a noisy track with short histories and missing final frames."""
    at = paths(n)
    ages = torch.arange(PAST) * (SPACING * DT)
    valid = (ages <= torch.rand(n, 1) * 11.) & (torch.rand(n, PAST) > .06)
    valid[:, 0] = True
    # An off-center approach can clip the rim long before contact. Give
    # the model up to 2.4 seconds without a fix, including cases where
    # the target reverses direction while it is hidden. Preserve at
    # least one fix since an empty history uses the acquisition head.
    clipped = ages < (torch.rand(n, 1) - .25).relu() * 3.2
    lost = valid & ~clipped
    valid = torch.where(lost.any(1, keepdim=True), lost, valid)
    noise = (.004 + .026 * torch.rand(n, 1)) * torch.randn(n, PAST)
    drift = .014 * torch.randn(n, 1) * ages
    observed = at(-ages) + noise + drift
    return observed, valid, at(torch.arange(FUTURE) * INTERVAL)


@torch.no_grad()
def blind_check(model, n=1024):
    """Compare memory lengths on the same trajectories after losing the rim.

    The training average mixes short and long gaps. Score the current
    position separately by the time since the last visible measurement.
    Use a separate random sequence so verification cannot change training.
    """
    with torch.random.fork_rng(devices=[]):
        torch.manual_seed(542)
        at = paths(n)
        ages = torch.arange(model.past) * DT * SPACING
        observations = at(-ages) + .012 * torch.randn(n, model.past)
        truth = at(torch.zeros(1))
        errors = {}
        for seconds in (0., .6, 1., 1.6):
            valid = (ages >= seconds).expand(n, -1)
            now = model.forecast(observations, valid)[:, :1]
            errors[seconds] = float((now - truth).abs().mean())
        return errors


# Only the fixed coefficients are needed. Creating the reference must
# not consume the random sequence used to initialize the student.
with torch.random.fork_rng(devices=[]):
    RESPONSE = Body()


def approach(model, n, steps=60, *, drift=False):
    """Approximate the last seconds of a swim on one axis, in meters.

    The simulation is differentiable. A final miss sends a training signal
    all the way back to an early turn, including the delay introduced by
    fins, angular momentum and sideways drag. There are no desired turns
    to copy. All the physics in this function is training-only.
    """
    # Visual history is sampled every 100 ms, but the pilot still gets
    # a new turn every 50 ms. Skipping alternate motor updates hid a
    # tendency to oscillate just before contact in the first experiments.
    dt = DT
    at = paths(n)
    speed = .45 + torch.rand(n) * .95
    # A turning fish can keep sliding in its old direction even after its
    # nose points the other way. Recorded crossings showed a slower change
    # in sideways speed than the first simulator assumed. Train across a
    # range of response times so the fins learn to start braking earlier.
    drag = 1.55 + 1.15 * torch.rand(n) if drift else 2.7 + 2. * torch.rand(n)
    flow = torch.randn(n) * .025
    heading = torch.randn(n) * .16
    rate = torch.randn(n) * .16
    motor = rate.clone()
    previous = rate.clone()
    delayed = torch.rand(n) < .5
    lateral = speed * heading + torch.randn(n) * .05
    position = torch.randn(n) * .46
    times = torch.arange(steps + 1) * dt
    truth = at(times)
    # The forecast is imperfect, especially several seconds ahead. Give
    # each trajectory a slowly changing prediction error and sensor noise
    # so one spurious prediction cannot dominate the learned turn.
    horizons = torch.arange(FUTURE) * INTERVAL
    future = at((times[:-1, None] + horizons).flatten()).view(n, steps, FUTURE)
    bias = torch.randn(n, 1, 1) * horizons * .055
    future += bias + (.014 + .025 * horizons) * torch.randn_like(future)
    # Body.reference describes two delays. The commanded fin angle
    # takes time to change, then the hull takes time to follow the fin.
    # Sample either axis and express the motor in equivalent turn rates.
    axis = torch.randint(1, 3, (n,))
    a = RESPONSE.a[axis]
    b = RESPONSE.b[axis] / RESPONSE.gain[axis]
    c = RESPONSE.c[axis] / RESPONSE.gain[axis]
    loss = 0.
    for tick in range(steps):
        gap = speed * (steps - tick) * dt
        if drift:
            # At a steep angle only part of the swimming speed closes
            # the gap. This matters most near contact, where there is
            # little time left for the heading to straighten out.
            gap = gap * (.4 + .6 * heading.cos())
        offsets = future[:, tick] - position[:, None]
        request = model.rates(offsets, heading, rate, lateral, gap, speed)
        turn = request.clamp(-1.5, 1.5)
        # A good interception also keeps the disk in view during the
        # approach. Allow room to lead it while penalizing extreme turns.
        bearing = torch.atan2(truth[:, tick] - position, gap + RADIUS + NOSE)
        loss = loss + (.1 * (bearing - heading).abs().sub(.28).relu().square()
                       + .001 * request.square() + .003 * (turn - previous).square()).mean()
        applied = torch.where(delayed, previous, turn)
        previous = turn
        next_rate = a * rate + b * motor + c * applied
        motor = .57375 * motor + .42625 * applied
        heading = heading + dt * .5 * (rate + next_rate)
        rate = next_rate
        lateral = lateral + (speed * heading.sin() + flow - lateral) * (dt * drag)
        position = position + dt * lateral

    # The nose protrudes beyond the center of the fish. A sideways
    # error of just 19 cm already spans the radius of the painted cap.
    miss = position + NOSE * heading.sin() - truth[:, -1]
    return loss + 10. * miss.square().mean(), miss


def train(steering, out, seed=872, forecasts=2000, swims=660, reuse_turn=None, refine_turn=None):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    model = Pursuit()
    if refine_turn and reuse_turn:
        raise ValueError('Choose either steering refinement or forecast training')
    source = refine_turn or reuse_turn
    if source:
        parent = torch.load(source, map_location='cpu', weights_only=True)
        if parent['steering'] != fingerprint(steering) or parent['dt'] != DT:
            raise ValueError('Turn training used incompatible eyes or clock')
    if refine_turn:
        if swims < 1:
            raise ValueError('Steering refinement needs at least one simulated batch')
        # The original center predictor is already accurate. Freezing it
        # keeps this experiment about how the body responds to a turn.
        model.load_state_dict(parent['weights'])
        model.predict.requires_grad_(False)
        forecasts = 0
    if reuse_turn:
        # Hold motor behavior fixed when experimenting with the length
        # of visual memory. Only the forecast input shape has changed.
        model.turn.load_state_dict({k.removeprefix('turn.'): v for k, v in parent['weights'].items()
                                    if k.startswith('turn.')})
        swims = 0
    start = perf_counter()
    optimizer = torch.optim.AdamW(model.predict.parameters(), lr=.003)
    for step in range(forecasts):
        positions, valid, goal = glimpses(384)
        future = model.forecast(positions, valid)
        loss = F.smooth_l1_loss(future, goal, beta=.08)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        if step == forecasts * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .25
    optimizer = torch.optim.AdamW(model.turn.parameters(), lr=.0006 if refine_turn else .004)
    for step in range(swims):
        loss, _ = approach(model, 192, drift=bool(refine_turn))
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.turn.parameters(), 1.)
        optimizer.step()
        if step == swims * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .2
    with torch.no_grad():
        positions, valid, goal = glimpses(4096)
        future = model.forecast(positions, valid)
        _, miss = approach(model, 4096, drift=bool(refine_turn))
        report = dict(seed=seed, forecasts=forecasts, swims=swims, seconds=perf_counter() - start,
                      hidden_center_mae_m=blind_check(model),
                      forecast_mae_m=(future - goal).abs().mean(0).tolist(),
                      one_axis_miss_m=float(miss.abs().mean()))
    out.mkdir(exist_ok=False, parents=True)
    torch.save(dict(weights=model.state_dict(), schema=1, dt=DT, past=PAST,
                    turn_source=fingerprint(source) if source else None,
                    drift=bool(refine_turn),
                    steering=fingerprint(steering),
                    seed=seed, forecasts=forecasts, swims=swims), out / 'pursuit.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('steering', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--seed', type=int, default=872)
    parser.add_argument('--forecasts', type=int, default=2000)
    parser.add_argument('--swims', type=int, default=660)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--reuse-turn', type=Path,
                        help='Train just the center predictor and reuse earlier turn weights')
    source.add_argument('--refine-turn', type=Path,
                        help='Freeze the center forecast and refine steering under slower sideways response')
    train(**vars(parser.parse_args()))
