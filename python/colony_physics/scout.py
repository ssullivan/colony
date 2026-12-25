"""Private active sensing state alongside reef_map. No global geometry or clock."""
import math
from typing import NamedTuple

import torch


class Memory(NamedTuple):
    value: torch.Tensor
    samples: torch.Tensor
    skips: torch.Tensor
    age: torch.Tensor
    cool: torch.Tensor


def initial(pressure):
    blank = torch.zeros_like(pressure, dtype=torch.long)
    return Memory(torch.full_like(pressure, .5), blank, blank.clone(), blank.clone(), blank.clone())


def step(memory, goal, surface, sight, yaw, plan, eligible, mode="scout", frozen=False):
    """Return proposed turn/thrust and next memory. Use eligible=False on interruptions."""
    if mode not in ("scout", "inspect", "roam"):
        raise ValueError("Unknown scouting policy")
    value, samples, skips, age, cool = memory
    distance = goal.norm(dim=-1)
    bearing = torch.atan2(goal[:, 1], goal[:, 0])
    u, v = bearing.cos()[:, None], bearing.sin()[:, None]
    x, y = plan.path.unbind(-1)
    blocked = ((x*v-y*u).abs() > 1).any(-1)
    x, y = surface.points.unbind(-1)
    improved = (surface.valid & (x*u+y*v >= 52) & ((y*u-x*v).abs() < 48)).any(-1)

    can = eligible & (distance > 0) & (cool == 0)
    active = age > 0
    done = can & active & (improved | (age >= 16))
    offer = can & ~active & blocked & (distance >= 64) & (sight <= 48) & ~improved
    skip = offer & ((mode == "roam") | ((mode == "scout") & (value < .25) & (skips < 4)))
    look = (offer & ~skip) | (can & active & ~done & blocked)
    aim = bearing + .24 * ((age.to(value.dtype)+1)*math.pi/5).sin()
    command = torch.stack(((3.4*(aim-.95*yaw)).clamp(-1, 1), torch.full_like(value, .07)), -1)
    command = torch.where(look[:, None], command, plan.command)
    if not frozen:
        value = torch.where(done, .5*(value+improved.to(value.dtype)), value)
        samples = samples + done.long()
    skips = torch.where(done, 0, skips+skip.long())
    cool = torch.where(skip | (active & ~look), 52, (cool-1).clamp(min=0))
    age = torch.where(look, age+1, 0)
    return command, Memory(value, samples, skips, age, cool)
