"""Offline deferred albedo study on calibrated Unreal left-eye exposures."""
import numpy as np

CONDITIONS = ("Neutral", "Color only", "Texture only", "Combined")
# Approximate sRGB swatches at reference illumination. Palettes overlap and
# rotate by specimen. No constant tint is assigned to a class.
PALETTES = (
    ("c88b61", "73adb2", "d3b18b", "9482ae"),  # branches
    ("ce876c", "cd9887", "a97557", "d3b18b"),  # plates
    ("9970ad", "d69850", "ab695b", "ae83a2"),  # fans
    ("787e72", "8a7167", "857a64", "a19886"),
    ("857a64", "787e72", "a19886", "8a7167"),
    ("daa133", "d97c44", "d5a345", "e0b853"),  # sponge
    ("4c5053", "776f60", "a4987b", "555654"),
    ("8b822e", "9c8a36", "817938", "a88848"),
    ("353d3c", "4a504c", "3f4948", "48504c"),
    ("896342", "74604b", "73533c", "927459"),
)


def noise(xyz, scale, seed):
    # Trilinear value noise, periodic only well outside each specimen.
    pos = xyz/scale
    base = np.floor(pos).astype(np.int32)
    f = pos-base
    f = f*f*(3-2*f)
    lattice = np.random.default_rng(seed).uniform(-1, 1, 32768)
    result = np.zeros(len(pos))
    for corner in range(8):
        step = (corner >> np.arange(3)) & 1
        weight = np.where(step, f, 1-f).prod(1)
        index = (base+step) @ np.array([1, 379, 6959])
        result += lattice[index % len(lattice)]*weight
    return result


def material(xyz, kind, identity):
    """Return the RGB tint and scalar texture in object coordinates (cm)."""
    seed = 84007+kind*1009+identity*43
    rgb = np.array(list(bytes.fromhex(PALETTES[kind][identity % 4])))/191.
    x, y, z = xyz.T
    patch = noise(xyz, 14., seed)
    mid = noise(xyz, 4.4, seed+1)
    grain = noise(xyz, 1.6, seed+2)
    detail = .24*patch+.16*mid+.14*grain
    if kind in (0, 2):
        # Pale growth and discrete polyps along the branching skeleton.
        detail += .28*np.clip((z-15)/25, 0, 1)+.23*(grain > .38)-.07
    elif kind == 1:
        r = np.hypot(x, y)
        ridges = np.cos(39*np.arctan2(y, x)+mid*1.8)
        detail += .13*ridges+.32*np.clip((r-27)/13, 0, 1)-.09
    elif kind in (3, 4, 6):
        # Encrusting patches, mineral veins and broken sediment bands.
        detail += .17*grain+.18*np.tanh(6*(patch+mid*.4))-.17*(abs(mid) < .09)
        if kind == 6:
            detail += .16*np.cos(.74*z+patch*4)
    elif kind == 5:
        detail += .12*np.cos(1.8*z+mid)-.29*(grain < -.30)
    elif kind == 7:
        detail += .13*np.cos(2.3*x+mid*2+.14*z)+.20*(patch > .27)
    elif kind == 8:
        tread = 38*np.arctan2(z, y)+.35*abs(x)
        detail += .28*(patch > .22)-.26*(np.cos(tread) > .35)
    else:
        detail += .18*np.sin(3*np.hypot(x, y)+mid*2)+.12*np.sin(x*2+y+patch*4)
    return rgb, np.clip(1+detail, .39, 1.65)


def sensor(rgb, gain):
    signal = (.6*rgb[..., 1].astype(np.float32)+.4*rgb[..., 2].astype(np.float32))*gain
    return np.clip(np.floor(signal+.5), 0, 255).astype(np.uint8)


def render(d, kind, identity, style=None):
    """Apply only to visible samples. Keep original gray data everywhere else."""
    mask = np.unpackbits(d["masks"], axis=-1).astype(bool)
    meta, rgb, gray = d["meta"], d["rgb"], d["gray"]
    if not np.array_equal(mask.sum((1, 2)), meta[:, -1]):
        raise ValueError("Invalid surface masks")
    if style is None:
        tint, texture = material(d["xyz"], kind, identity)
    else:
        # No specimen-dependent inputs. Share palettes, encrustation and
        # pattern seeds across neighbors while separating split/distance.
        xyz = d["xyz"]
        _, texture = material(xyz, kind, 10000+style)
        tint = np.random.default_rng(912+style).uniform(.51, 1.07, 3)
        growth = np.clip(3*noise(xyz, 10., 912+style)+.4, 0, 1)
        texture = texture*(1-.32*growth)
    base = rgb[mask].astype(np.float32)
    gains = np.repeat(meta[:, 6]*.01, meta[:, -1].astype(int)).astype(np.float32)
    if np.max(np.abs(sensor(base, gains).astype(int)-gray[mask])) > 1:
        raise ValueError("Sensor calibration mismatch")
    # Approximate diffuse illumination after tone mapping, retaining a small
    # unmodulated component for path radiance. Surface relief is unchanged.
    for condition in range(4):
        out, g8 = rgb.copy(), gray.copy()
        if condition:
            factor = tint if condition & 1 else np.ones(3)
            if condition & 2:
                factor = factor*texture[:, None]
            out[mask] = np.clip(np.rint(base*(.12+.88*factor)), 0, 255).astype(np.uint8)
            g8[mask] = sensor(out[mask], gains)
        yield out, g8, mask
