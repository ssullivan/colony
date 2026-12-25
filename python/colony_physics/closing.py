"""A short visual and water-pressure track for an approaching fish."""
from typing import NamedTuple

import torch


class Track(NamedTuple):
    distance: torch.Tensor
    bearing: torch.Tensor
    down: torch.Tensor
    pressure: torch.Tensor
    count: torch.Tensor
    history: torch.Tensor
    drift: torch.Tensor


def initial(like):
    z = torch.zeros_like(like)
    history = like.new_zeros((*like.shape, 13))
    return Track(z, z, z, z, torch.zeros_like(like, dtype=torch.long), history, z)


def track(m, distance, bearing, down, forward, visible):
    """Before movement, pass rounded range, bearing and vertical offset.

    Set visible false on any interruption. Forward is the filtered pressure
    from the most recent completed stroke. No world coordinates are used.
    """
    pressure = (64 * forward + .5).floor() / 64
    valid = visible & (bearing.abs() <= .375) & (down.abs() <= .4 * distance)
    match = ((m.distance - distance).abs() <= 8) & ((m.bearing - bearing).abs() <= .25)
    match = match & ((m.down - down).abs() <= 4)
    count = torch.where(valid, torch.where(match, m.count, 0) + 1, 0).clamp_max(13)
    slip = 3 * ((pressure - .72 * m.pressure) / .28).clamp(-.94, .94).atanh()
    diff = m.distance - distance - slip
    # Store newest first, with zero padding where the JS array ends.
    age = torch.arange(13, device=distance.device)
    history = torch.cat((torch.zeros_like(diff[..., None]),
                         m.history[..., :-1] + diff[..., None]), -1)
    history = torch.where(age < count[..., None], history, 0.)
    n = count.to(pressure.dtype)
    slope = (history * (age - (n[..., None] - 1) / 2)).sum(-1)
    drift = (12 * slope / (n * (n.square() - 1)).clamp_min(1)).clamp(-.8, .8)
    return Track(distance, bearing, down, pressure, count, history, torch.where(count >= 9, drift, 0.))


def command(base, m):
    """Use near the patch before the bearing and actuator corrections."""
    adjust = m.drift.sign() * (m.drift.abs() - .07).clamp_min(0)
    return torch.where(m.count > 0, (base * (1 - 1.25 * adjust)).clamp(.03, .9), base)
