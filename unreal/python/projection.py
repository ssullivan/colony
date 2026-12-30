"""Projection contract. UVs are pixel-edge normalized, rays are camera-local XYZ."""
import math
from dataclasses import dataclass, asdict
from functools import lru_cache
import numpy as np
import torch
from torch.nn import functional as F


@dataclass(frozen=True)
class Vision:
    mode: str = 'uniform'
    encoder: str = 'uniform'
    source: int = 256
    scale: float = 1.
    exponent: float = 1.
    fov: float = 85.
    baseline_cm: float = 6.
    toe: float = 0.

    def __post_init__(self):
        if self.mode not in ('uniform', 'foveated', 'warped') or self.encoder not in ('uniform', 'foveated', 'matched'):
            raise ValueError('Unknown projection or encoder')
        if self.source not in (256, 512, 1024, 2048) or not (0 < self.scale <= 1 and 1 <= self.exponent <= 8):
            raise ValueError('Invalid retinal parameters')
        if self.mode != 'warped' and (self.source, self.scale, self.exponent) != (256, 1., 1.):
            raise ValueError('Retinal parameters require --vision-mode warped')
        if not (25 <= self.fov <= 160 and 0 < self.baseline_cm < 100 and abs(self.toe) < 45):
            raise ValueError('Invalid eye calibration')

    def flags(self):
        return [f'-RetinaMode={self.mode}', f'-RetinaSourceSize={self.source}',
                f'-RetinaCenterScale={self.scale}', f'-RetinaExponent={self.exponent}',
                f'-EyeFov={self.fov}', f'-BaselineCm={self.baseline_cm}', f'-EyeYaw={self.toe}']


def options(p):
    p.add_argument('--vision-mode', choices=('uniform','foveated','warped'))
    p.add_argument('--vision-encoder', choices=('uniform','foveated','matched'))
    p.add_argument('--retina-source-size', type=int)
    p.add_argument('--retina-center-scale', type=float)
    p.add_argument('--retina-exponent', type=float)
    p.add_argument('--allow-vision-transfer', action='store_true')


def resolve(ck, vision_mode=None, vision_encoder=None, retina_source_size=None,
            retina_center_scale=None, retina_exponent=None, allow_vision_transfer=False):
    legacy = 'foveated' if any(k.startswith('retina.') for k in ck.get('world', {})) else 'uniform'
    old = Vision(**ck['vision']) if ck.get('vision') else Vision(legacy, legacy)
    mode = vision_mode or old.mode
    enc = vision_encoder or (old.encoder if mode == old.mode else
                             ('foveated' if mode == 'foveated' else 'uniform'))
    defaults = old if old.mode == mode else (Vision('warped', enc, 1024, .25, 3.) if mode == 'warped' else Vision())
    def opt(value, initial):
        return initial if value is None else value
    cfg = Vision(mode, enc, opt(retina_source_size, defaults.source),
                 opt(retina_center_scale, defaults.scale), opt(retina_exponent, defaults.exponent),
                 old.fov, old.baseline_cm, old.toe)
    if ck and cfg != old and not allow_vision_transfer:
        raise ValueError(f'Checkpoint expects {old}, requested {cfg}. Use --allow-vision-transfer for an explicit transfer.')
    return cfg


def retinal_uv_to_rectilinear_uv(uv, cfg):
    v = np.asarray(uv, dtype=float)*2-1
    r = abs(v).max(axis=-1, keepdims=True)
    return .5+.5*v*(cfg.scale+(1-cfg.scale)*r**(cfg.exponent-1))


def rectilinear_uv_to_retinal_uv(uv, cfg):
    v = np.asarray(uv, dtype=float)*2-1
    s = abs(v).max(axis=-1, keepdims=True)
    lo, hi = np.zeros_like(s), np.maximum(1., s)
    for _ in range(36):
        m = (lo+hi)*.5
        lower = cfg.scale*m+(1-cfg.scale)*m**cfg.exponent < s
        lo, hi = np.where(lower, m, lo), np.where(lower, hi, m)
    return .5+.25*v*(lo+hi)/np.maximum(1e-14, s)


def retinal_pixel_to_camera_ray(pixel, cfg):
    uv = retinal_uv_to_rectilinear_uv((np.asarray(pixel)+.5)/256, cfg)
    yz = (uv*2-1)*[1,-1]*math.tan(math.radians(cfg.fov/2))
    return np.concatenate((np.ones_like(yz[..., :1]), yz), axis=-1)


def camera_ray_to_retinal_pixel(ray, cfg):
    r = np.asarray(ray)
    if np.any(r[..., 0] <= 0):
        raise ValueError('Ray behind eye')
    uv = .5+.5*r[..., 1:]*[1,-1]/r[..., :1]/math.tan(math.radians(cfg.fov/2))
    return rectilinear_uv_to_retinal_uv(uv, cfg)*256-.5


@lru_cache(maxsize=16)
def rectification(cfg):
    y, x = np.mgrid[:256, :256]
    uv = (np.stack([x,y], -1)+.5)/256
    return torch.tensor(rectilinear_uv_to_retinal_uv(uv, cfg)*2-1, dtype=torch.float32)[None]


def rectify(eyes, cfg):
    if cfg.mode != 'warped' or cfg.scale == 1 or cfg.exponent == 1:
        return eyes
    src = torch.tensor(eyes, dtype=torch.float32)[None]
    return F.grid_sample(src, rectification(cfg), padding_mode='border',
                         align_corners=False)[0].round().byte().numpy()


def check_worker(slot, cfg, log=None):
    """Validate the sidecar before consuming images. Legacy workers had no metadata."""
    import mmap
    import struct
    with mmap.mmap(-1,28,tagname=rf"Local\ColonySchoolV2_{slot}_Retina") as meta:
        tag,*params = struct.unpack('<4s6f',meta[:])
    expected = [cfg.source,cfg.scale,cfg.exponent,cfg.fov,cfg.baseline_cm,cfg.toe]
    warped = cfg.mode=='warped'
    if tag == bytes(4):
        if not warped:
            return
        # Earlier experimental builds logged the calibration before opening COL1.
        if log and log.exists():
            for line in log.read_text(errors='ignore').splitlines():
                if 'RETINA_CONFIG warped ' in line:
                    params = list(map(float,line.split('RETINA_CONFIG warped ')[1].split()))
                    tag = b'WRP1'
                    break
    if tag != (b'WRP1' if warped else b'REC1') or not np.allclose(params,expected,rtol=1e-6,atol=1e-7):
        raise RuntimeError(f'Worker {slot} reported {tag} {params}, expected {cfg}. Rebuild or restart the worker.')
