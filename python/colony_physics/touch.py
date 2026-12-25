"""Contact sensing for independent schools shaped [..., fish]."""
from typing import NamedTuple

import torch


class Pads(NamedTuple):
    signal: torch.Tensor
    adapt: torch.Tensor


def initial(s):
    zero = s.x.new_zeros((*s.x.shape, 14))
    return Pads(zero, zero.clone())


def press(s, direction, load, *, pairs=False):
    """World-space contact direction toward the surface, load in [0, 1]."""
    yaw, pitch, roll = s.a, s.pitch, s.roll
    if pairs:
        yaw, pitch, roll = (q.unsqueeze(-1) for q in (yaw, pitch, roll))
    x, y, z = direction.unbind(-1)
    d = direction.norm(dim=-1).clamp_min(1e-18)
    along = x * yaw.cos() + y * yaw.sin()
    side = y * yaw.cos() - x * yaw.sin()
    vertical = z * pitch.cos() - along * pitch.sin()
    f = (along * pitch.cos() + z * pitch.sin()) / d
    r = (side * roll.cos() + vertical * roll.sin()) / d
    b = (vertical * roll.cos() - side * roll.sin()) / d
    pads = [2*f-1, -2*f-1]
    for j in (1, 0, -1):
        w = (1 - (j - 1.6*f).abs()).clamp_min(0)
        pads.extend((-w*r, w*r, -w*b, w*b))
    level = torch.as_tensor(load, dtype=f.dtype, device=f.device).clamp(0, 1)
    raw = torch.stack(pads, -1).clamp_min(0) * level.unsqueeze(-1)
    return raw.amax(-2) if pairs else raw


def read(pads, raw):
    strength = torch.maximum(.55*pads.signal, raw * (1 - .65*pads.adapt))
    signal = (64*strength + .5).floor() / 64
    return Pads(torch.where((raw < 1e-12) & (signal <= 1/64), 0., signal),
                pads.adapt + .18 * (raw - pads.adapt))


def impact(s, displacement):
    """Pass the residual returned by step(..., return_impact=True) to the next prepare."""
    d = displacement.norm(dim=-1)
    return press(s, displacement, torch.where(d > .0001, .32 + .55*d, 0.))


def surface(s, *, forms=None, arches=None, rocks=None, ballast=0.):
    x, y, z = s.x, s.y, s.z
    zero = torch.zeros_like(z)
    raw = press(s, torch.stack((zero, zero, (z >= 176.99).to(z.dtype)
                               - (z <= 3.01).to(z.dtype)), -1), .28)
    load = torch.as_tensor(ballast, dtype=z.dtype, device=z.device)
    jaw = torch.where(load > .05, zero+.65, torch.where(load > 0, zero+.4, zero))
    raw = torch.cat((torch.maximum(raw[..., 0], jaw).unsqueeze(-1), raw[..., 1:]), -1)
    if forms is not None:
        for form in forms.unbind(-2):
            cx, cy, cz, a, b, h = form.unbind(-1)
            u, v, w = (cx-x)/(a+7), (cy-y)/(b+7), (cz-z)/(h+7)
            hit = (u.square() + v.square() + w.square()) < 1.001
            vec = torch.stack((u/(a+7), v/(b+7), w/(h+7)), -1)
            raw = torch.maximum(raw, press(s, vec, hit.to(z.dtype)*.32))
    if rocks is not None:
        for rock in rocks.unbind(-2):
            cx, cy, r = rock.unbind(-1)
            hit = (z >= 120) & ((cx-x).square() + (cy-y).square() <= (r+7.06).square())
            vec = torch.stack((cx-x, cy-y, zero), -1)
            raw = torch.maximum(raw, press(s, vec, hit.to(z.dtype)*.32))
    if arches is not None:
        for wall in arches.unbind(-2):
            cx, cy, cz = wall.unbind(-1)
            for lo, hi, top, base in ((-106, 106, 17, cz-18), (-106, 106, cz+18, 180),
                                      (-106, -83, cz-18, cz+18), (83, 106, cz-18, cz+18)):
                dx = (x-cx).clamp(-13, 13) - (x-cx)
                dy = (y-cy).clamp(lo, hi) - (y-cy)
                dz = torch.minimum(zero+base-z, (zero+top-z).clamp_min(0))
                vec = torch.stack((dx, dy, dz), -1)
                raw = torch.maximum(raw, press(s, vec, (vec.norm(dim=-1) <= 7.05).to(z.dtype)*.32))
    return raw


def prepare(s, pads, *, width=960., ids=None, ballast=0., raw=None, **terrain):
    """Last state axis is the school. A school of one needs a length-one axis."""
    pos = torch.stack((s.x, s.y, s.z), -1)
    vel = torch.stack((s.vx, s.vy, s.vz), -1)
    delta = pos.unsqueeze(-3) - pos.unsqueeze(-2)
    delta = delta - (delta/pos.new_tensor([width, 720., 1.])+.5).floor()*pos.new_tensor([width, 720., 0.])
    d = delta.norm(dim=-1)
    if ids is None:
        ids = torch.arange(s.x.shape[-1], device=s.x.device)
    diff = ids.unsqueeze(-2) - ids.unsqueeze(-1)
    same = pos.new_tensor([1., 0., 0.]) * diff.sign().unsqueeze(-1)
    n = torch.where((d > 0).unsqueeze(-1), delta / d.clamp_min(1e-18).unsqueeze(-1), same)
    closing = ((vel.unsqueeze(-2) - vel.unsqueeze(-3)) * n).sum(-1)
    hit = (d < 14) & (diff != 0)
    force = torch.where(hit, (.12*(14-d) + .36*closing).clamp(0, .85), 0.)
    peers = press(s, n, torch.where(hit, .14+force, 0.), pairs=True)
    inputs = torch.maximum(peers, surface(s, ballast=ballast, **terrain))
    if raw is not None:
        inputs = torch.maximum(inputs, raw)
    mass = .82 + .18*(s.age/180).clamp_max(1) + 2*ballast
    v = vel - (force.unsqueeze(-1)*n).sum(-2) / mass.unsqueeze(-1)
    return s._replace(vx=v[..., 0], vy=v[..., 1], vz=v[..., 2]), read(pads, inputs)
