"""A private contact prediction per fish. The last two helpers are for the flume."""
from typing import NamedTuple

import torch


class Memory(NamedTuple):
    gain: torch.Tensor
    effort: torch.Tensor


def initial(like):
    return Memory(torch.full_like(like, .43), torch.zeros_like(like))


def command(memory):
    """Requested thrust for a head-on approach inside the final 28 units."""
    return (.255 / memory.gain).clamp(.11, .88)


def update(memory, thrust, pressure, new_pain, *, eligible=True):
    """Update once per stroke, masking lessons outside fresh grazing contacts."""
    effort = memory.effort + .3 * (thrust.clamp_min(0) - memory.effort)
    pressure = (64*pressure + .5).floor() / 64
    target = .38*pressure + .62*new_pain.clamp_min(0)
    error = target - effort*memory.gain
    gain = memory.gain + .88*error*effort/(.018 + effort.square())
    learn = (effort >= .1) & (pressure >= .08) & eligible
    return Memory(torch.where(learn, gain.clamp(.16, 2.), memory.gain), effort)


def first_impact(s, lost):
    """Fresh snout pain on one ellipsoid in open water, no earlier soreness."""
    speed = lost.norm(dim=-1)
    x, y, z = lost.unbind(-1)
    front = ((x*s.a.cos() + y*s.a.sin())*s.pitch.cos() + z*s.pitch.sin()) / speed.clamp_min(1e-16)
    acute = front.clamp_min(0) * ((speed - .35)/2.1).clamp(0, 1)
    pain = (32*(acute + .24*acute.square()*(1-acute)) + .5).floor()/32
    return speed, front, pain


def harvest(s, lost, bed, ripe):
    """One patch on a single face. Call only for free mouths in the isolated lane."""
    speed, front, _ = first_impact(s, lost)
    delta = torch.stack((s.x, s.y, s.z), -1) - bed
    contact = (speed > .0001) & (front >= .6) & (delta.square().sum(-1) < 256) & ripe
    return contact & (speed <= 1.05), contact & (speed > 1.05)
