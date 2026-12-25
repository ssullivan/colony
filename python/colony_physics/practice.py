"""Learn from filtered water motion before the first reef lesson."""
from typing import NamedTuple

import torch


class Cruise(NamedTuple):
    weight: torch.Tensor
    drive: torch.Tensor
    prediction: torch.Tensor
    slope: torch.Tensor
    steps: torch.Tensor
    updates: torch.Tensor


def initial(like):
    zero = torch.zeros_like(like)
    count = torch.zeros_like(like, dtype=torch.long)
    return Cruise(torch.ones_like(like), zero, zero, zero, count, count)


def stroke(m, thrust, forward, clear):
    """One stroke per learner. Supply the filtered forward sense after motion.

    clear is a boolean tensor. Clear the transient response on interrupted
    swims. Mask the whole update externally for frozen or finished learners.
    """
    drive = m.drive + .35 * (thrust - m.drive)
    response = (m.weight * drive).tanh()
    prediction = m.prediction + .28 * (response - m.prediction)
    slope = m.slope + .28 * ((1 - response.square()) * drive - m.slope)
    steps = torch.where(clear, m.steps + 1, 0)
    learn = (steps >= 9) & (slope >= .12) & (forward > 0)
    error = (64 * forward + .5).floor() / 64 - prediction
    weight = (m.weight + .19 * error * slope / (.04 + slope.square())).clamp(.42, 1.55)
    return Cruise(torch.where(learn, weight, m.weight),
                  torch.where(clear, drive, 0.), torch.where(clear, prediction, 0.),
                  torch.where(clear, slope, 0.), steps, m.updates + learn.long())


def command(m):
    """Forward drive before the first touch lesson."""
    return .24 + (m.updates.to(m.weight.dtype) / 12).clamp_max(1) * (.25 / m.weight - .24)
