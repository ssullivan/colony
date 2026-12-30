"""Direct sampling on a square warped retina. Geometry outputs use pinhole pixel units."""
from functools import lru_cache
import numpy as np
import torch
from torch.nn import functional as F

from projection import retinal_uv_to_rectilinear_uv, rectilinear_uv_to_retinal_uv

# Disparities are hypotheses in f*baseline/depth units, not retinal x offsets.
disparities = torch.arange(0.,21.01,.5)
offsets = torch.cartesian_prod(*[torch.arange(-3.,4.,1.5)]*2)
sign = torch.tensor([1.,-1.])


@lru_cache(maxsize=8)
def inverse(cfg):
    # 1/128 rectilinear pixel intervals. Cache scale rather than absolute UV.
    r = np.linspace(0,1,16385)
    uv = np.stack([.5+r*.5,r*0+.5],1)
    mapped = rectilinear_uv_to_retinal_uv(uv,cfg)[:,0]*2-1
    mapped[1:] /= r[1:]
    mapped[0] = 1 if cfg.exponent == 1 else 1/cfg.scale
    return torch.tensor(mapped,dtype=torch.float32)


def retina(pixel,cfg):
    """Project a tensor of calibrated locations to raw retinal pixel indices."""
    v = pixel-127.5
    r = torch.maximum(v[...,0].abs(),v[...,1].abs())
    i = (r*128).round().long().clamp_max_(16384)
    return v*inverse(cfg)[i][...,None]+127.5


def calibrated(pixel,cfg):
    v = (pixel-127.5)/128
    r = v.abs().amax(-1,keepdim=True)
    return 127.5+128*v*(cfg.scale+(1-cfg.scale)*r.pow(cfg.exponent-1))


def read(image,coords):
    grid = ((coords-127.5)/128).reshape(1,-1,1,2)
    return F.grid_sample(image[None,None],grid,padding_mode='border',
                         align_corners=False).reshape(coords.shape[:-1])


def crop(image,a,b,side,cfg):
    # One sample per classifier input, bypassing the 256-square intermediate.
    axis = (torch.arange(64)+.5)*(side/64)-.5
    y,x = torch.meshgrid(axis+b,axis+a,indexing='ij')
    return read(image,retina(torch.stack([x,y],-1),cfg))


def triangulate(images,rig,pose,sites,cfg):
    if rig.toe or abs(rig.fov-cfg.fov)>1e-4 or abs(rig.baseline*100-cfg.baseline_cm)>1e-4:
        raise ValueError("Native stereo requires matching parallel-eye calibration")
    f = rig.focal
    rot = rig.camera(pose,-1)
    left = retina(sites,cfg)[:,None]+offsets
    ref = read(images[0],left)
    # Project each pixel's own ray into the other eye for a plane at each depth.
    # The baseline rotates in camera coordinates whenever the eyes move.
    yz = calibrated(left,cfg)-127.5
    d = disparities[:,None]
    right = (yz[:,None]-d[...,None]*(rot[1,1:]*sign))/(1-d[...,None]*rot[1,0]/f)
    coords = retina(right+127.5,cfg)
    bank = read(images[1],coords)
    cost = (bank-ref[:,None]).abs().mean(-1)
    cost.masked_fill_((coords-127.5).abs().amax((-1,-2))>127.5,1e4)
    best,k = cost.min(1)
    idx = torch.arange(len(k))
    rival = cost.masked_fill((disparities-disparities[k,None]).abs()<=1,1e4).amin(1)
    lo = cost[idx,(k-1).clamp_min(0)]
    hi = cost[idx,(k+1).clamp_max(len(disparities)-1)]
    sub = disparities[k]+(.25*(lo-hi)/(lo+hi-2*best).clamp_min(1e-5)).clamp(-.25,.25)
    good = ((k>0)&(k<len(disparities)-1)&(best<.77*rival)&(best<14)&
            (ref.std(1)>3)&(sub>.7)&(lo<1e4)&(hi<1e4)&
            ((left-127.5).abs().amax((1,2))<=127.5))
    rays = torch.cat([torch.ones(len(sites),1),(sites-127.5)*sign/f],1)
    return rays[good].numpy(),(f*rig.baseline/sub[good]).numpy(),sites[good].numpy()


def bearing(pixel,cfg,radius=None):
    pixel = np.asarray(pixel)
    if radius is None:
        return retinal_uv_to_rectilinear_uv((pixel+.5)/256,cfg)*256-.5
    # Area-equivalent angular size from two local diameters.
    p = pixel+radius*np.array([[0,0],[1,0],[-1,0],[0,1],[0,-1]])
    q = retinal_uv_to_rectilinear_uv((p+.5)/256,cfg)*256-.5
    u,v = q[1]-q[2],q[3]-q[4]
    return q[0],.5*np.sqrt(abs(u[0]*v[1]-u[1]*v[0]))
