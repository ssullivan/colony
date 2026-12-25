"""Batched forecasts for one planning decision in Colony. No tank geometry."""
from typing import NamedTuple

import torch


class Choices(NamedTuple):
    command: torch.Tensor
    offset: torch.Tensor
    endpoints: torch.Tensor
    clearance: torch.Tensor
    remaining: torch.Tensor
    cost: torch.Tensor
    selected: torch.Tensor


def choose(model, goal, points, valid, mode="plan", burden=None):
    """Forecast the 11 actions for each swimmer.

    model[..., 5] = turn gain, yaw rate, speed gain, forward and lateral drift.
    goal[..., 2] and points[..., n, 2] are perceived forward/right offsets.
    valid[..., n] masks finite padding. Optional burden[..., 11] prices
    sensations predicted by a separate model for each command.
    """
    if mode not in {"plan", "short", "mirror", "direct", "watch"}:
        raise ValueError("Unknown route mode")
    offsets = model.new_tensor([0, -.35, .35, -.7, .7, -1.05, 1.05, -1.4, 1.4, -1.75, 1.75])
    turn, yaw, speed, df, ds = model.unsqueeze(-2).unbind(-1)
    gf, gs = goal.unsqueeze(-2).unbind(-1)
    surface = points * points.new_tensor([1, -1]) if mode == "mirror" else points
    bearing = torch.atan2(gs, gf) + offsets
    f = s = a = torch.zeros_like(bearing)
    active = torch.ones_like(f, dtype=torch.bool)
    clear = torch.full_like(f, 10000)
    for t in range(8 if mode == "short" else 40):
        target = bearing if t < 24 else torch.atan2(gs-s, gf-f)
        error = target - a
        error = torch.atan2(error.sin(), error.cos())
        steer = (3.4 * (error - .95 * yaw)).clamp(-1, 1)
        drive = error.cos().clamp(.16, .86)
        if t == 0:
            commands = torch.stack((steer, drive), -1)
        yaw = yaw + .56 * (turn * steer - yaw)
        a = a + yaw
        f = torch.where(active, f + speed*drive*a.cos() + df, f)
        s = torch.where(active, s + speed*drive*a.sin() + ds, s)
        position = torch.stack((f, s), -1)
        if surface.shape[-2]:
            distance = (position.unsqueeze(-2) - surface.unsqueeze(-3)).square().sum(-1)
            clear = torch.minimum(clear, distance.masked_fill(~valid.unsqueeze(-2), 10000).amin(-1))
        left = torch.hypot(gf-f, gs-s)
        active = active & (left >= 9)
    clear = clear.sqrt()
    cost = left + 2*offsets.abs() + 6*(9.8-clear).clamp_min(0)
    if burden is not None:
        cost = cost + 30*burden
    best = torch.where((clear[..., 0] < 9.8) & (mode != "direct"), cost.argmin(-1), 0)
    command = commands.gather(-2, best[..., None, None].expand(*best.shape, 1, 2)).squeeze(-2)
    return Choices(command, offsets[best], position, clear, left, cost, best)


def gap(model, goal, points, valid):
    """Reactive control. Pick a clear bearing without forecasting movement."""
    offsets = model.new_tensor([0, -.35, .35, -.7, .7, -1.05, 1.05, -1.4, 1.4, -1.75, 1.75])
    gf, gs = goal.unbind(-1)
    bearing = torch.atan2(gs, gf)
    rays = (bearing[..., None] + offsets).unsqueeze(-1)
    f, s = points.unsqueeze(-3).unbind(-1)
    ahead = f * rays.cos() + s * rays.sin()
    side = s * rays.cos() - f * rays.sin()
    close = (ahead > 0) & (ahead < goal.norm(dim=-1)[..., None, None]) & (side.abs() < 9.8)
    free = ~(valid.unsqueeze(-2) & close).any(-1)
    selected = free.long().argmax(-1)
    target = bearing + offsets[selected]
    error = torch.atan2(target.sin(), target.cos())
    steer = (3.4 * (error - .95 * model[..., 1])).clamp(-1, 1)
    return torch.stack((steer, error.cos().clamp(.16, .86)), -1)
