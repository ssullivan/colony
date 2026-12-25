"""Batched short-term patch location in each swimmer's rotating frame."""
from typing import NamedTuple

import torch


class Memory(NamedTuple):
    point: torch.Tensor
    valid: torch.Tensor
    age: torch.Tensor
    tries: torch.Tensor
    missed: torch.Tensor
    trust: torch.Tensor


def initial(like):
    count = torch.zeros_like(like, dtype=torch.long)
    return Memory(like.new_zeros((*like.shape, 3)), count.bool(), count, count, count,
                  torch.full_like(like, .75))


def look(m, view, visible, attending, sight, *, learn=True):
    """Use a rounded (range, bearing, down) view and a finite placeholder if missing.

    Return updated memory, search, apparent return, and apparent absence.
    Pass attending=False during evasive motion. Carry learned trust across
    interruptions and clear the valid mask when crossing into another sea.
    """
    distance, bearing, down = view.unbind(-1)
    radius = (distance.square() - down.square()).clamp_min(0).sqrt()
    point = torch.stack((radius * bearing.cos(), radius * bearing.sin(), down), -1)
    error = (m.point - point).norm(dim=-1)
    front, side, _ = m.point.unbind(-1)
    predicted = m.point.norm(dim=-1)
    active = m.valid & attending
    seen = visible & attending
    found = active & seen & (m.tries > 0) & (error <= 7 + .55 * m.age.to(error.dtype))
    hidden = active & ~seen & (m.age < 40) & (predicted <= 112) & (predicted >= 6)
    clear = (torch.atan2(side, front).abs() < .92) & (predicted + 4 < sight)
    missed = torch.where(clear, m.missed + 1, 0)
    empty = hidden & (missed >= 3)
    search = hidden & ~empty & (m.tries < (4.5 + 20 * m.trust).floor())
    trust = torch.where((found | empty) & learn,
                        m.trust + .25 * (found.to(m.trust.dtype) - m.trust), m.trust)
    keep = m.valid & ~attending
    state = Memory(torch.where(seen[..., None], point, m.point), seen | search | keep,
                   torch.where(seen, 0, m.age),
                   torch.where(seen, 0, m.tries + search.long()),
                   torch.where(seen, 0, torch.where(search, missed, m.missed)), trust)
    return state, search, found, empty


def orient(m, yaw):
    """Search command for eligible swimmers only, before motor limits."""
    f, s, d = m.point.unbind(-1)
    bearing = torch.atan2(s, f)
    return torch.stack(((3.4 * (bearing - .95 * yaw)).clamp(-1, 1),
                        .08 + .28 * bearing.cos().clamp_min(0), (d / 22).clamp(-.5, .5)), -1)


def advance(m, flow, yaw_delta, pitch, roll, reset=False):
    """Update after physical movement using filtered pressure and attitude."""
    def rounded(x):
        return (x * 128 + .5).floor() / 128

    yaw, pitch, roll = map(rounded, (yaw_delta, pitch, roll))
    u, v = yaw.cos(), yaw.sin()
    a, b, d = rounded(flow).clamp(-.97, .97).atanh().unbind(-1)
    h = 1.5 * d * roll.cos() + b * roll.sin()
    front = 3 * a * pitch.cos() - h * pitch.sin()
    side = b * roll.cos() - 1.5 * d * roll.sin()
    down = 3 * a * pitch.sin() + h * pitch.cos()
    x, y, z = m.point.unbind(-1)
    point = torch.stack((x*u + y*v - front, y*u - x*v - side, z-down), -1)
    valid = (m.valid & (m.age < 40)).masked_fill(torch.as_tensor(reset, device=yaw.device), False)
    return m._replace(point=torch.where(valid[..., None], point, torch.zeros_like(point)),
                      age=torch.where(valid, m.age + 1, 0), valid=valid)
