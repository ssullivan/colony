"""Local current, thermal response, optics and the nine inputs used by Hydro.project."""
import math
from typing import NamedTuple

import torch


class Skin(NamedTuple):
    warmth: torch.Tensor
    change: torch.Tensor
    light: torch.Tensor
    adapted: torch.Tensor
    contrast: torch.Tensor


def _quantize(v):
    return (64 * v + .5).floor() / 64


def vent(x, y, z):
    strength = torch.zeros_like(z)
    for vx, vy in ((152, 547), (557, 460), (810, 310)):
        strength = torch.maximum(strength, 1 - ((x - vx).square() + (y - vy).square()) / 6400)
    return strength * (z - 105).clamp_min(0) / 75


def temperature(x, y, z, tick, width=960.):
    day = torch.cos(tick * math.pi / 200 - .016 * z)
    front = torch.sin(math.tau * (x / width + y / 720) - tick * .009)
    return (24 - 19 * z / 180 + 14 * vent(x, y, z) +
            2.4 * day * torch.exp(-z / 42) + 1.6 * front * torch.exp(-z / 110))


def current(x, y, z, tick, *, tide=0., swell=0., mouths=(), springs=(), extra=0.,
            width=960., forms=None, arches=None):
    """tide is the signed eastward flow. Pass each mouth as (x,y,z,local flow)."""
    u, v = (x // 16 + .5) * 16, (y // 16 + .5) * 16
    sheltered = ((u - 236).square() + (v - 216).square() < 6400) | (
        (u - 746).square() + (v - 510).square() < 6400)
    strength = 1 - .88 * sheltered.to(z.dtype)
    fx, fy = .42 * (1 - z / 145) * tide, .10 * (1 - z / 145) * swell
    for mx, my, mz, rate in mouths:
        dx, dy = mx - x, my - y
        r = (dx.square() + dy.square() + ((mz - z) * 1.55).square()).clamp_min(1e-18).sqrt()
        pull = rate * 1.6 * (1 - r / 148).clamp_min(0) / r.clamp_min(22)
        fx, fy = fx + pull * dx, fy + pull * dy
    fx = fx + strength * (.38 * torch.sin(v * .014) + .16 * torch.cos(v * .031))
    fy = fy + strength * .26 * torch.sin(u * .013)
    phase = torch.as_tensor(tick, device=z.device, dtype=z.dtype) * math.pi / 160
    fx = fx + ((x >= width/3) & (x < 2*width/3) & (y >= 360)).to(z.dtype) * .64 * torch.sin(phase)
    fz = .23 * torch.sin(x / 90 + tick / 113) * torch.cos(y / 110) - .85 * vent(x, y, z)
    for sx, sy in springs:
        fz = fz - .78 * (z / 60).clamp_max(1) * (1 - ((x - sx).square() + (y - sy).square()) / 10000).clamp_min(0)
    fz = fz + extra
    if forms is not None:
        if arches is not None:
            for wall in arches.unbind(-2):
                cx, cy, cz = wall.unbind(-1)
                dx, dy, dz = x - cx, (y - cy).abs(), z - cz
                gain = torch.minimum((68 - dx.abs()) / 55, (119 - dy) / 13)
                gain = torch.minimum(gain, (z - 12) / 5).clamp(0, 1)
                throat = (1 - (dz / 18).square()).clamp_min(0) * ((83 - dy) / 12).clamp(0, 1)
                fz = fz + (.48 * fx * gain * (dx / 24).tanh() * (dz / 16).tanh()
                           * (1 - dz.abs() / 60).clamp_min(0))
                fx = fx + gain * (1.55 * throat - 1) * fx
        return deflect(x, y, z, torch.stack((fx, fy, fz), -1), forms)
    return torch.stack((fx, fy, fz), -1)


def deflect(x, y, z, flow, forms):
    """Bend a supplied flow along submerged reef surfaces, as in the sea."""
    fx, fy, fz = flow.unbind(-1)
    for form in forms.unbind(-2):
        cx, cy, cz, a, b, h = form.unbind(-1)
        u, v, w = (x - cx) / a, (y - cy) / b, (z - cz) / h
        dist = (u.square() + v.square() + w.square()).clamp_min(1e-18).sqrt()
        gain = ((1.8 - dist) / .8).clamp(0, 1)
        nx, ny, nz = u / a, v / b, w / h
        q = nx.square() + ny.square() + nz.square()
        dot = (nx * fx + ny * fy + nz * fz) / torch.where(q > 0, q, 1.)
        fx, fy, fz = (f + gain * (.28 * f - 1.28 * dot * n)
                      for f, n in ((fx, nx), (fy, ny), (fz, nz)))
    return torch.stack((fx, fy, fz), -1)


def receptors(previous, temp, light):
    thermal = ((temp - 14) / 12).clamp(-1, 1)
    brightness = _quantize(light.clamp(0, 1))
    if previous is None:
        warmth, change, adapted = thermal, torch.zeros_like(thermal), brightness
    else:
        diff = thermal - previous.warmth
        warmth = previous.warmth + .18 * diff
        change = .7 * previous.change + .3 * (12 * diff).tanh()
        adapted = previous.adapted + .04 * (brightness - previous.adapted)
    contrast = _quantize(brightness / (brightness + .12 + .16 * adapted))
    return Skin(warmth, change, brightness, adapted, contrast)


def sample(s, tick, previous=None, *, sun=None, transmission=1., width=960., forms=None):
    """sun and cumulative transmission may each be scalar or per swimmer."""
    if sun is None:
        t = torch.as_tensor(tick, dtype=s.z.dtype, device=s.z.device)
        sun = .6 + .4 * torch.cos((t % 400) * math.pi / 200)
    light = sun * torch.exp(-s.z / 75) * transmission
    if forms is not None:
        shade = torch.ones_like(s.z)
        for form in forms.unbind(-2):
            x, y, z, a, b, _ = form.unbind(-1)
            d = ((s.x - x) / (a + 18)).square() + ((s.y - y) / (b + 18)).square()
            shade = torch.where((z == 0) & (d < 1) & (shade == 1), .4 + .6*d, shade)
        light = light * shade
    tick = torch.as_tensor(tick, dtype=s.z.dtype, device=s.z.device)
    return receptors(previous, temperature(s.x, s.y, s.z, tick, width), light)


def channels(s, skin):
    """No ground-truth pose, field values or food labels in the returned [..., 9]."""
    return torch.stack((s.forward, s.side, s.down, 2*s.press-1, s.change,
                        _quantize(skin.warmth), _quantize(skin.change),
                        2*skin.light-1, 2*skin.contrast-1), -1)


def sight(skin, base, dark, region=1., algae=0., debris=0., silt=0., canopy=0., bonus=0.):
    reach = (base * region * (.23 + .2 * dark + .92 * skin.contrast)).clamp_min(16) + bonus
    opacity = torch.as_tensor(.85 * algae + .45 * debris + .52 * canopy + silt,
                              device=reach.device, dtype=reach.dtype)
    return (reach * torch.exp(-opacity)).clamp_min(12)
