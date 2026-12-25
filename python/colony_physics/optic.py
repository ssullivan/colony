"""Optional visual motor calibration for the v67 Combined swimmer."""
from typing import NamedTuple

import torch


class Eye(NamedTuple):
    anchors: torch.Tensor
    ticks: torch.Tensor
    delta: torch.Tensor
    drive: torch.Tensor
    skip: torch.Tensor
    drift: torch.Tensor
    motion: torch.Tensor
    samples: torch.Tensor
    reference: torch.Tensor
    response: torch.Tensor


def initial(like):
    """like is a floating [batch] tensor, e.g. state.x."""
    n = like.shape[0]
    zero = torch.zeros_like(like)
    vec = like.new_zeros((n, 2))
    return Eye(like.new_full((n, 3, 3), -1.), zero, vec, vec, zero.bool(),
               vec, like.new_zeros((n, 3)), zero, zero, zero)


def command(eye, thrust):
    """Leave reverse, rest and the first four comparisons unchanged."""
    gain = (eye.reference / eye.response.clamp_min(.5)).clamp(.72, 1.45)
    return torch.where((eye.samples >= 4) & (thrust > 0), (thrust * gain).clamp_max(1.), thrust)


def _round(x):
    return (128*x + .5).floor()/128


@torch.no_grad()
def advance(eye, view, state, thrust, *, learn=True, reset=False):
    """Use the pre-stroke view, post-stroke attitude and filtered flow.

    view is [batch, N >= 3, 3] with nearest first, kind / forward / right.
    Pad with kind -1. learn and reset are booleans or [batch] masks.
    reset abandons the current window, e.g. during sleep or a collision.
    """
    if view.ndim != 3 or view.size(1) < 3 or view.size(2) != 3:
        raise ValueError("Pass a padded [batch, N >= 3, 3] view")
    learn = torch.as_tensor(learn, device=view.device, dtype=torch.bool)
    reset = torch.as_tensor(reset, device=view.device, dtype=torch.bool)
    u, v = _round(state.yaw).cos(), _round(state.yaw).sin()
    cp, sp = _round(state.pitch).cos(), _round(state.pitch).sin()
    cr, sr = _round(state.roll).cos(), _round(state.roll).sin()

    def rotate(vec):
        x, y = vec.unbind(-1)
        a, b = (u, v) if x.ndim == 1 else (u[:, None], v[:, None])
        return torch.stack((a*x+b*y, a*y-b*x), -1)

    raw = torch.stack((state.forward, state.side, state.down), -1)
    f, s, d = torch.atanh(_round(raw).clamp(-.97, .97)).unbind(-1)
    downward = 1.5*d*cr+s*sr
    water = torch.stack((3*f*cp-downward*sp, s*cr-1.5*d*sr), -1)

    # Resolve ambiguous views before updating either rate estimate.
    kind = eye.anchors[:, :, None, 0]
    valid = (kind >= 0) & (kind == view[:, None, :, 0])
    diff = eye.anchors[:, :, None, 1:] - view[:, None, :, 1:]
    errors = (diff-eye.delta[:, None, None]).square().sum(-1)
    best, idx = errors.masked_fill(~valid, float('inf')).topk(2, largest=False)
    ok = (best[..., 0] < 36**2) & (best[..., 0]+100 < best[..., 1])
    selected = diff.gather(2, idx[..., :1, None].expand(-1, -1, -1, 2)).squeeze(2)
    seen = (ok[..., None]*selected).sum(1)/ok.sum(1, keepdim=True).clamp_min(1)
    end = eye.ticks == 12
    found = end & ~reset & ok.any(1)
    update = ((seen-eye.delta)/12).clamp(-1, 1)
    drift = eye.drift + .35*found[:, None]*(update-eye.drift)
    drift = .982*rotate(drift)
    power = eye.drive.square().sum(-1)
    adapt = found & learn & ~eye.skip & (power >= 16)
    measured = ((eye.drive*seen).sum(-1)/power.clamp_min(1)).clamp(.45, 6)
    samples = eye.samples+adapt
    rate = 1/samples.clamp_min(1)
    response = eye.response + adapt*(measured-eye.response)*torch.where(samples <= 4, rate, .31)
    reference = eye.reference + adapt*(measured-eye.reference)*torch.where(samples <= 4, rate, .012)
    fresh = (eye.ticks == 0) | end | reset
    active = ~reset & (~fresh | (view[:, 0, 0] >= 0))
    anchors = torch.where(fresh[:, None, None], view[:, :3], eye.anchors)
    anchors = torch.cat((anchors[..., :1], rotate(anchors[..., 1:])), -1)
    ticks = torch.where(active, torch.where(fresh, 1., eye.ticks+1), 0.)
    drive = rotate(eye.drive)*(~fresh[:, None]) + torch.stack((thrust*cp, torch.zeros_like(thrust)), -1)
    delta = rotate(eye.delta)*(~fresh[:, None])+water
    skip = (eye.skip & ~fresh) | (thrust < 0) | ~learn
    motion = _round(torch.cat((water+drift, (3*f*sp+downward*cp)[:, None]), -1))
    return Eye(anchors, ticks, delta, drive, skip, drift, motion, samples, reference, response)
