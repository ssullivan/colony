"""A functional PyTorch port of hydro.js and the body motion portion of pond.move."""
import math
from typing import NamedTuple

import torch


class State(NamedTuple):
    x: torch.Tensor
    y: torch.Tensor
    z: torch.Tensor
    a: torch.Tensor
    vx: torch.Tensor
    vy: torch.Tensor
    vz: torch.Tensor
    pitch: torch.Tensor
    yaw: torch.Tensor
    roll: torch.Tensor
    rate: torch.Tensor
    trim: torch.Tensor
    press: torch.Tensor
    change: torch.Tensor
    forward: torch.Tensor
    side: torch.Tensor
    down: torch.Tensor
    age: torch.Tensor


def pressure(z):
    # Math.round, including exact half steps.
    return torch.floor(64 * (2 * z / (180 + z)).clamp(0, 1) + .5) / 64


def initial(pose, age=180.):
    """pose[..., 4] = x, y, depth, heading. Fresh bodies are trimmed here."""
    x, y, z, a = pose.unbind(-1)
    zero = torch.zeros_like(x)
    return State(x, y, z, a % math.tau, *(zero.clone() for _ in range(7)),
                 z.clone(), pressure(z), *(zero.clone() for _ in range(4)), zero + age)


def _damp(v, force, k, q, mass):
    u, a = v * mass + force, mass + k
    return 2 * u / (a + torch.sqrt(a * a + 4 * q * u.abs()))


def integrate(velocity, flow, yaw, pitch, roll, speed, fin, sink, kelp=0., mass=1.):
    """Return ground velocity and body-frame slip, both [..., 3]. Z points down."""
    co, si = yaw.cos(), yaw.sin()
    cp, sp = pitch.cos(), pitch.sin()
    cr, sr = roll.cos(), roll.sin()
    dx, dy, dz = (velocity - flow).unbind(-1)
    level, right = dx * co + dy * si, dy * co - dx * si
    down = dz * cp - level * sp
    drag = .22 * kelp
    u = _damp(level * cp + dz * sp, speed * (.065 + .11 * speed.abs()) + sink * sp,
              .065 + drag, .11, mass)
    r = _damp(right * cr + down * sr, sink * cp * sr, .68 + drag, .25, 1.28 * mass)
    n = _damp(down * cr - right * sr, fin * (.40 + .18 * fin.abs()) + sink * cp * cr,
              .40 + drag, .18, 1.15 * mass)
    side, h = r * cr - n * sr, r * sr + n * cr
    forward = u * cp - h * sp
    ground = torch.stack((flow[..., 0] + forward * co - side * si,
                          flow[..., 1] + forward * si + side * co,
                          flow[..., 2] + u * sp + h * cp), -1)
    return ground, torch.stack((u, r, n), -1)


def _inside(x, y, rocks):
    rx, ry, radius = rocks.unbind(-1)
    return (((x[..., None] - rx).square() + (y[..., None] - ry).square())
            < (radius + 7).square()).any(-1)


def _reef(x, y, z, vx, vy, ox, oy, rocks):
    # The browser resolves overlapping cylinders in map order. The loop
    # is over static geometry, never over the batch of swimmers.
    solid = z >= 120
    ux, uy = vx, vy
    for rock in rocks.unbind(-2):
        rx, ry, radius = rock.unbind(-1)
        dx, dy = x - rx, y - ry
        d = dx * dx + dy * dy
        hit = solid & (d < (radius + 7).square())
        scale = (radius + 7.01) / d.clamp_min(1e-18).sqrt()
        x = torch.where(hit, rx + dx * scale, x)
        y = torch.where(hit, ry + dy * scale, y)
    stuck = solid & _inside(x, y, rocks)
    x, y = torch.where(stuck, ox, x), torch.where(stuck, oy, y)
    for rock in rocks.unbind(-2):
        rx, ry, radius = rock.unbind(-1)
        dx, dy = x - rx, y - ry
        d = dx * dx + dy * dy
        hit = solid & (d <= (radius + 7.1).square()) & (d > 0)
        force = ((dx * vx + dy * vy) / d.clamp_min(1e-18)).clamp_max(0)
        inward = torch.where(hit, force, 0.)
        vx, vy = vx - dx * inward, vy - dy * inward
    rx, ry, radius = rocks.unbind(-1)
    struck = ((ox+ux)[..., None]-rx).square()+((oy+uy)[..., None]-ry).square() < (radius+7).square()
    inward = (x[..., None]-rx)*vx[..., None]+(y[..., None]-ry)*vy[..., None] < -1e-5*(radius+7)
    jam = ((vx != ux) | (vy != uy)) & (struck & inward).any(-1)
    stopped = solid & (((x == ox) & (y == oy)) | jam)
    return x, y, torch.where(stopped, 0., vx), torch.where(stopped, 0., vy)


def _arches(x, y, z, vx, vy, vz, arches):
    """Closest outer face or edge of the opening, as in Ledges.resolve."""
    done = torch.zeros_like(x, dtype=torch.bool)
    for wall in arches.unbind(-2):
        cx, cy, cz = wall.unbind(-1)
        dx, dy, dz = x - cx, y - cy, z - cz
        fx, fy, up = 20 - dx.abs(), 113 - dy.abs(), z - 10
        sy, sz = (dy.abs() - 76).clamp_min(0), (dz.abs() - 11).clamp_min(0)
        hit = ~done & (fx > 0) & (fy > 0) & (up > 0) & ((sy > 0) | (sz > 0))
        gap = hit & (sy.square() + sz.square() < torch.minimum(torch.minimum(fx, fy), up).square())
        top = hit & ~gap & (up <= fx) & (up <= fy)
        front = hit & ~gap & ~top & (fx <= fy)
        edge = hit & ~gap & ~top & ~front
        gy, gz = gap & (sy > 0), gap & (sz > 0)
        x = torch.where(front, cx + torch.where(dx >= 0, 20., -20.), x)
        y = torch.where(edge, cy + torch.where(dy >= 0, 113., -113.), y)
        y = torch.where(gy, cy + dy.sign() * 76, y)
        z = torch.where(top, 10., torch.where(gz, cz + dz.sign() * 11, z))
        vx, vy, vz = torch.where(front, 0., vx), torch.where(gy | edge, 0., vy), torch.where(gz | top, 0., vz)
        done = done | hit
    return x, y, z, vx, vy, vz


def _relief(x, y, z, vx, vy, vz, forms):
    for form in forms.unbind(-2):
        cx, cy, cz, a, b, h = form.unbind(-1)
        a, b, h = a + 7, b + 7, h + 7
        u, v, w = (x - cx) / a, (y - cy) / b, (z - cz) / h
        q = u.square() + v.square() + w.square()
        hit = q < 1
        factor = 1.00001 / torch.where(q > 0, q, 1.).sqrt()
        x = torch.where(hit, cx + (x - cx) * factor, x)
        y = torch.where(hit, cy + (y - cy) * factor, y)
        tip = cz + torch.where(cz == 0, h + .01, -h - .01)
        z = torch.where(hit, torch.where(q > 0, cz + (z - cz) * factor, tip), z)
        nx, ny, nz = u / a, v / b, w / h
        norm2 = nx.square() + ny.square() + nz.square()
        speed = (nx * vx + ny * vy + nz * vz).clamp_max(0) / torch.where(norm2 > 0, norm2, 1.)
        speed = torch.where(hit, speed, 0.)
        vx, vy, vz = vx - speed * nx, vy - speed * ny, vz - speed * nz
    return x, y, z, vx, vy, vz


def step(s, command, *, flow=None, kelp=0., ballast=0., motor=.5, agility=.5, fin=.5,
         buoyancy=.5, stride=1., pitch_genes=None, pitch_command=None, rocks=None,
         arches=None, wrap=True, width=960., forms=None, return_impact=False, return_impulse=False):
    """One stroke. command[..., 3 or 4] = turn, thrust, dive, optional bank.

    Commands are post-reflex motor outputs. Supply pitch_command for an
    externally computed pitch readout. Scalar traits also accept batch tensors.
    Water velocity, kelp density and terrain are environment inputs.
    """
    turn, thrust, dive = command[..., :3].unbind(-1)
    bank = command[..., 3] if command.shape[-1] == 4 else torch.zeros_like(turn)
    if pitch_command is None:
        g0, g1, g2, g3 = ((1.3, -.28, .25, 0.) if pitch_genes is None
                          else pitch_genes[..., :4].unbind(-1))
        pitch_command = torch.tanh(g0 * dive + g1 * s.change + g2 * s.pitch + g3)
    pitch = s.pitch + .23 * (.78 * pitch_command - s.pitch)
    yaw = s.yaw + .56 * ((.055 + .38 * agility) * turn - s.yaw)
    a = s.a + yaw
    a = torch.where(a > math.pi, a - math.tau, torch.where(a < -math.pi, a + math.tau, a))
    rate = .62 * s.rate + .12 * (1.3 * bank - s.roll)
    roll = (s.roll + rate).clamp(-1.4, 1.4)
    speed = (1.25 + 3 * motor) * thrust * stride
    effort = dive * (.55 + 1.35 * fin)
    sink = .36 * (.5 - buoyancy) + .1 * (1 - (10 + s.trim) / (10 + s.z)).clamp(-1, 1) + ballast
    mass = .82 + .18 * (s.age / 180).clamp_max(1) + 2 * ballast
    velocity = torch.stack((s.vx, s.vy, s.vz), -1)
    if flow is None:
        flow = torch.zeros_like(velocity)
    ground, slip = integrate(velocity, flow, a, pitch, roll, speed, effort, sink, kelp, mass)
    vx, vy, vz = ground.unbind(-1)
    trim = s.trim + .006 * (s.z - s.trim)
    z = (s.z + vz).clamp(3, 177)
    vz = torch.where(z != s.z + vz, 0., vz)
    if rocks is not None:
        top = (z >= 120) & _inside(s.x, s.y, rocks)
        z, vz = torch.where(top, 119.99, z), torch.where(top, 0., vz)
    x, y = s.x + vx, s.y + vy
    if wrap:
        x, y = (x + width) % width, (y + 720) % 720
    if rocks is not None:
        x, y, vx, vy = _reef(x, y, z, vx, vy, s.x, s.y, rocks)
    if forms is not None:
        x, y, z, vx, vy, vz = _relief(x, y, z, vx, vy, vz, forms)
    if arches is not None:
        x, y, z, vx, vy, vz = _arches(x, y, z, vx, vy, vz, arches)
    press = s.press + .24 * (pressure(z) - s.press)
    change = s.change + .34 * ((65 * (press - s.press)).tanh() - s.change)
    forward, side, down = slip.unbind(-1)
    result = State(x, y, z, a, vx, vy, vz, pitch, yaw, roll, rate, trim, press, change,
                 s.forward + .28 * ((forward / 3).tanh() - s.forward),
                 s.side + .28 * (side.tanh() - s.side),
                 s.down + .28 * ((down / 1.5).tanh() - s.down), s.age + 1)
    if return_impulse:
        if return_impact:
            raise ValueError("Choose either displacement or velocity impulse")
        return result, ground - torch.stack((vx, vy, vz), -1)
    if not return_impact:
        return result
    impact = ground + torch.stack((s.x - x, s.y - y, s.z - z), -1)
    if wrap:
        periods = impact.new_tensor([width, 720., 1.])
        impact = impact - (impact / periods + .5).floor() * impact.new_tensor([width, 720., 0.])
    if forms is not None:
        lost = ground - torch.stack((vx, vy, vz), -1)
        normal = (impact.norm(dim=-1) > .0001) & (lost.norm(dim=-1) > .0001)
        impact = torch.where(normal.unsqueeze(-1), lost, impact)
    return result, impact
