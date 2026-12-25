"""Short-term obstacle memory and horizontal planning in a batch of fish."""
import math
from typing import NamedTuple

import torch


class Surface(NamedTuple):
    points: torch.Tensor  # [batch, 48, 2] forward and right
    age: torch.Tensor
    pressure: torch.Tensor
    valid: torch.Tensor


class Plan(NamedTuple):
    path: torch.Tensor
    length: torch.Tensor
    commands: torch.Tensor
    projected: torch.Tensor
    scores: torch.Tensor
    command: torch.Tensor


def initial(pressure):
    blank = pressure.new_zeros((len(pressure), 48))
    return Surface(pressure.new_zeros((len(pressure), 48, 2)), blank.long(), blank, blank.bool())


def _round(x):
    return (x + .5).floor()


def merge(old, view, seen, sight, pressure):
    """Merge up to 25 ordered rays, with finite padding and a boolean mask."""
    if view.shape[1] > 25:
        raise ValueError("At most 25 surface rays per glimpse")
    valid = old.valid & ((old.pressure - pressure[:, None]).abs() <= .055)
    dist = old.points.norm(dim=-1)
    angle = torch.atan2(old.points[..., 1], old.points[..., 0])
    spacing = math.pi / 20
    ray = _round(angle / spacing)
    clear = ((ray.abs() <= 12) & (dist + 4 < (sight.clamp(max=80) / 4).floor()[:, None] * 4)
             & ((angle - ray * spacing).abs() * dist < 3))
    fresh_ray = _round(torch.atan2(view[..., 1], view[..., 0]) / spacing)
    hidden = (ray[..., None] == fresh_ray[:, None]) & (view.norm(dim=-1)[:, None] < dist[..., None] + 4)
    close = (old.points[:, :, None] - view[:, None]).square().sum(-1) < 16
    keep = valid & ~(seen[:, None] & close).any(-1) & (~clear | (hidden & seen[:, None]).any(-1))
    mask = torch.cat((seen, keep), 1)
    order = (~mask).long().argsort(dim=1, stable=True)[:, :48]
    points = torch.cat((view, old.points), 1).gather(1, order[..., None].expand(-1, -1, 2))
    age = torch.cat((torch.zeros_like(seen, dtype=torch.long), old.age), 1).gather(1, order)
    level = torch.cat((pressure[:, None].expand_as(seen), old.pressure), 1).gather(1, order)
    return Surface(points, age, level, mask.gather(1, order))


def advance(state, yaw, motion):
    """Turn then subtract measured displacement in the new body frame."""
    a = _round(yaw * 128)[:, None] / 128
    f, s = state.points.unbind(-1)
    points = torch.stack((f*a.cos() + s*a.sin(), s*a.cos() - f*a.sin()), -1)
    points = points - _round(motion[:, None] * 4) / 4
    mask = state.valid & (state.age < 52) & (points.square().sum(-1) <= 96**2)
    return Surface(points, state.age + 1, state.pressure, mask)


def _hypot(x, y):
    # Scale the two components as in the JS planner. Equal-length paths
    # can otherwise break ties at different, distant turns.
    scale = torch.maximum(x.abs(), y.abs()).clamp_min(torch.finfo(x.dtype).tiny)
    return scale * ((x / scale).square() + (y / scale).square()).sqrt()


def paths(goal, state, solid=True):
    """Return goal-oriented least-cost paths, padded after their last column."""
    size = len(goal)
    distance = _hypot(*goal.unbind(-1))
    u, v = (goal / distance.clamp_min(1.e-8)[:, None]).unbind(-1)
    end = (distance / 6).floor().long().clamp(1, 14)
    f, s = state.points.unbind(-1)
    front = u[:, None]*f + v[:, None]*s
    side = u[:, None]*s - v[:, None]*f
    lengths = _hypot(f, s).clamp_min(1)
    i = torch.arange(1, 15, device=goal.device)
    j = torch.arange(-9, 10, device=goal.device)
    risk = goal.new_zeros((size, 14, 19))
    for depth in ([0, 6, 12, 18] if solid else [0]):
        scale = 1 + depth / lengths
        x = front * scale
        y = side * scale
        active = state.valid & (x > 0) & (x <= distance[:, None] + 2)
        df = (i[None, :, None] * 6 - x[:, None]).square()
        ds = (j[None, :, None] * 6 - y[:, None]).square()
        d = (df[:, :, None, :] + ds[:, None, :, :]).sqrt()
        penalty = 8*(10-d).clamp_min(0) + .44*(14-d).clamp_min(0)
        weight = .45-depth/60 if depth else 1.
        risk = torch.maximum(risk, weight*(penalty * active[:, None, None]).amax(-1))

    delta = torch.tensor([0, -1, 1], device=goal.device)
    step = goal.new_tensor([6, 6*math.sqrt(2), 6*math.sqrt(2)])
    costs = torch.zeros_like(risk[:, 0])
    edges = []
    for k in range(14, -1, -1):
        padded = torch.nn.functional.pad(costs, (1, 1), value=float("inf"))
        options = torch.stack((costs, padded[:, :-2], padded[:, 2:]), -1) + step
        best, decision = options.min(-1)
        edges.append(delta[decision])
        if k:
            finish = _hypot(distance[:, None] - k*6, j[None]*6)
            costs = risk[:, k-1] + torch.where((end == k)[:, None], finish, best)
    track = []
    row = torch.arange(size, device=goal.device)
    col = torch.full_like(end, 9)
    for k, edge in enumerate(reversed(edges[1:])):
        col = col + edge[row, col]
        track.append(col - 9)
    lateral = torch.stack(track, 1)
    path = 6 * torch.stack((i*u[:, None]-lateral*v[:, None], i*v[:, None]+lateral*u[:, None]), -1)
    return path.masked_fill((i > end[:, None])[..., None], 0), end


def choose(model, goal, state, solid=True, burden=None):
    """Use calibrated [turn gain, yaw, speed gain, forward drift, right drift]."""
    path, length = paths(goal, state, solid)
    turn, yaw, speed, df, ds = model[:, None].unbind(-1)
    target = torch.minimum(length-1, _round(1 + model[:, 2]*.45).long())
    row = torch.arange(len(model), device=goal.device)
    x, y = path[row, target, None].unbind(-1)
    aim = torch.atan2(y, x)
    err = aim + model.new_tensor([0, -.22, .22])
    err = torch.atan2(err.sin(), err.cos())
    steer = (3.4 * (err - .95*yaw)).clamp(-1, 1)
    thrust = err.cos().clamp(.16, .86)
    f = s = a = torch.zeros_like(steer)
    for _ in range(4):
        yaw = yaw + .56*(turn*steer - yaw)
        a = a + yaw
        f = f + speed*thrust*a.cos() + df
        s = s + speed*thrust*a.sin() + ds
    score = torch.hypot(x-f, y-s) + 1.4*torch.atan2((aim-a).sin(), (aim-a).cos()).abs()
    if burden is not None:
        score = score + 30*burden
    commands = torch.stack((steer, thrust), -1)
    return Plan(path, length, commands, torch.stack((f, s), -1), score,
                commands[row, score.argmin(-1)])
