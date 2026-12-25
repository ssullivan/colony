"""Batched observation-only schooling, forecasts and moving sediment for v78."""
import math
from typing import NamedTuple

import torch


class Student(NamedTuple):
    yes: torch.Tensor
    total: torch.Tensor
    bins: torch.Tensor
    contexts: torch.Tensor


def optics(x, y, z, tick, fields, width=960.):
    """Return extra horizontal opacity and vertical light transmission.

    fields[..., bed, :] holds x, y, phase, period, speed, strength.
    Use width=1440 for the wide sea. Coordinates and time are environment-only.
    """
    bx, by, phase, period, speed, strength = fields.unbind(-1)
    dx, dy = x[..., None]-bx, y[..., None]-by
    dx = dx - width*(dx/width).round()
    dy = dy - 720*(dy/720).round()
    r = (dx/184).square() + (dy/147).square()
    t = torch.as_tensor(tick, device=x.device, dtype=x.dtype)
    angle = phase + math.tau*(t[..., None]-dx/speed)/period + .56*(dy/32).sin()
    density = (strength*(1-r).clamp_min(0).square()*(.5+.5*angle.cos())).sum(-1)
    return density*(.62+z/200), (-density*(.62+z/400)*z/180).exp()


def initial(reference):
    """reference has one floating point value per swimmer."""
    counts = reference.new_zeros((len(reference), 12))
    empty = reference.new_full((len(reference), 16), -1, dtype=torch.long)
    return Student(counts, counts.clone(), empty, empty.clone())


def step(state, sight, awake=None, frozen=False):
    """Predict before scoring the oldest pending forecast. No future sight required."""
    yes, total, bins, keys = state
    now = (sight/4).floor().long().clamp(max=16)
    valid = torch.ones_like(now, dtype=torch.bool) if awake is None else awake
    prior = torch.where(bins[:, -4] >= 0, bins[:, -4], now)
    level = (now >= 6).long() + (now >= 9).long()
    key = 4+level*3+(now-prior).sign()
    row = torch.arange(len(sight), device=sight.device)
    def estimate(i):
        return (yes[row, i]+1)/(total[row, i]+2)
    forecast, pooled = estimate(key), estimate(level)

    history = torch.cat((bins[:, 1:], now[:, None]), dim=1)
    if not frozen:
        scored = valid & (bins[:, 0] >= 0) & (bins[:, 0] <= 12)
        old_key = keys[:, 0].clamp_min(3)
        old_level = (old_key-3)//3
        indices = torch.stack((old_key, old_level), -1)
        add = scored[:, None].expand(-1, 2).to(total.dtype)
        total = total.scatter_add(1, indices, add)
        yes = yes.scatter_add(1, indices, add*(history == 16).any(-1, keepdim=True))
    keys = torch.cat((keys[:, 1:], key[:, None]), dim=1)
    next_state = Student(yes, total, history.masked_fill(~valid[:, None], -1),
                         keys.masked_fill(~valid[:, None], -1))
    return forecast, pooled, next_state


def train(lessons):
    """lessons is [batch, lessons, strokes] of floating point sight limits."""
    state = initial(lessons[:, 0, 0])
    for series in lessons.unbind(1):
        state = initial(series[:, 0])._replace(yes=state.yes, total=state.total)
        for sight in series.unbind(1):
            _, _, state = step(state, sight)
    scale = 8/state.total.clamp_min(8)
    return initial(lessons[:, 0, 0])._replace(yes=state.yes*scale, total=state.total*scale)
