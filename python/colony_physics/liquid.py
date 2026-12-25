"""Staggered grid shared by the swimmers of one Colony basin."""
import torch

SPACING, PERIOD = 30, 4


def shift(q, k, offset):
    # Last three dimensions in storage are depth, row, column.
    if k == 2:
        return (torch.cat((q[..., 1:, :, :], q[..., -1:, :, :]), -3) if offset > 0 else
                torch.cat((q[..., :1, :, :], q[..., :-1, :, :]), -3))
    return q.roll(-offset, dims=-1-k)


def _weights(shape, k, pos):
    nz, ny, nx = shape
    offset = pos.new_full((3,), .5)
    offset[k] = 1.
    p = pos/SPACING-offset
    q = p.floor()
    f = p-q
    x, y, z = q.long().unbind(-1)
    for dz in range(2):
        layer = z+dz
        weight = f[..., 2] if dz else 1-f[..., 2]
        if k == 2:
            weight = weight*((layer >= 0) & (layer < nz))
        for dy in range(2):
            row = (layer.clamp(0, nz-1)*ny+(y+dy) % ny)*nx
            w = weight*(f[..., 1] if dy else 1-f[..., 1])
            yield row+x % nx, w*(1-f[..., 0])
            yield row+(x+1) % nx, w*f[..., 0]


def sample(v, pos):
    """Read local water at any [..., 3] positions. Grid shape is [3, 6, 24, width/30]."""
    return torch.stack([sum(field.flatten()[idx]*w for idx, w in _weights(field.shape, k, pos))
                        for k, field in enumerate(v)], -1)


def wake(state, thrust, dive, phase):
    """Return [x,y,z, axis x,y,z, force x,y,z] for active strokes."""
    power, lift = thrust*thrust.abs(), .035*dive*dive.abs()
    co, si, cp, sp = state.a.cos(), state.a.sin(), state.pitch.cos(), state.pitch.sin()
    level = .075*power*cp-lift*sp
    beat = .045*power.abs()*phase.sin()
    return torch.stack([state.x, state.y, state.z, co*cp, si*cp, sp,
                        level*co-beat*si, level*si+beat*co, .075*power*sp+lift*cp], -1)


def deposit(v, kicks):
    if kicks is None or not kicks.numel():
        return v
    out = [q.clone().contiguous() for q in v]
    for distance, sign in [(-24, -1), (9, 1)]:
        pos = kicks[..., :3]+distance*kicks[..., 3:6]
        for k, q in enumerate(out):
            for idx, w in _weights(q.shape, k, pos):
                q.view(-1).scatter_add_(0, idx.flatten(), (w*sign*kicks[..., 6+k]).flatten())
    return torch.stack(out)


def _previous(field, k):
    q = shift(field, k, -1)
    if k == 2:
        q = torch.cat([torch.zeros_like(q[:1]), q[1:]], 0)
    return q


def divergence(v):
    return sum(q-_previous(q, k) for k, q in enumerate(v))/SPACING


def project(v, mask, iterations):
    """Mask holds one for each open positive face and zero for each solid face."""
    v = v * mask
    div = divergence(v)*SPACING
    near = [(k, d, q if d == 1 else _previous(q, k)) for k, q in enumerate(mask) for d in (-1, 1)]
    degree = sum(w for k, d, w in near).clamp_min(1)
    z, y, x = torch.meshgrid(*(torch.arange(n, device=v.device) for n in div.shape), indexing='ij')
    parity = (x+y+z) % 2
    p = torch.zeros_like(div)
    for _ in range(iterations):
        for color in [0, 1]:
            lap = sum(w*(shift(p, k, d)-p) for k, d, w in near)
            p = p+(parity == color)*(lap-div)*1.42/degree
    return v + mask*torch.stack([p-shift(p, k, 1) for k in range(3)])


def advance(v, mask, ambient, kicks=None, *, initial=False):
    """One 4-stroke water step. Ambient contains three cell-centered driving velocities."""
    center = [(q+_previous(q, k))*.5 for k, q in enumerate(v)]
    result = []
    for k, field in enumerate(v):
        force = .5*(ambient[k]+shift(ambient[k], k, 1))
        if initial:
            result.append(force)
            continue
        velocity = [(.5*(q+shift(q, k, 1))) for q in center]
        speed = sum(u.abs() for u in velocity)
        adv = sum(u.abs()*(torch.where(u > 0, shift(field, j, -1), shift(field, j, 1))-field)
                  for j, u in enumerate(velocity))
        diff = sum(shift(field, j, -1)+shift(field, j, 1)-2*field for j in range(3))
        cfl = (.78/speed.clamp_min(1e-10)).clamp_max(PERIOD/SPACING)
        result.append(field+cfl*adv+.014*diff+.09*(force-field))
    return project(deposit(torch.stack(result)*mask, kicks), mask, 48 if initial else 20)
