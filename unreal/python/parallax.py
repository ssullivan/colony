"""Sensor-only static scene refinement for synchronized stereo plus a prior left image."""
import numpy as np
import torch
from binocular import match_geometry,sample,consistency,estimate
from interception import rotate
from object_memory import DT


def cameras(sensors,poses,rig,prior=12):
    """Short integration from rest. Return left-camera poses at two exposures."""
    if len(poses)!=len(sensors) or not 0<=prior<len(poses)-1:
        raise ValueError("Missing exposure pose")
    R = np.eye(3)
    v = np.zeros(3)
    x = np.zeros(3)
    result = []
    mount = np.array([.12,-rig.baseline/2,.02])
    for i,s in enumerate(sensors):
        if i:
            R = R@rotate(.5*DT*(s[5:8]+sensors[i-1,5:8]))
            a = R@s[2:5]-[0,0,9.81]
            x += DT*(v+.5*DT*a)
            v += DT*a
        if i in (prior,len(sensors)-1):
            result.append((x+R@mount,R@rig.camera(poses[i],-1).numpy()))
    return result


def geometry(rig,first,second):
    # For axial depth Z, express the old ray in the other camera as
    # R2.T @ (R1 @ ray + (x1-x2)/Z). Normalize translation for plane sweep.
    a,A = first
    b,B = second
    length = np.linalg.norm(a-b)
    ray = rig.rays()@torch.tensor(A.T@B,dtype=torch.float32)
    direction = torch.tensor((a-b)@B/(length*rig.focal),dtype=torch.float32)
    return ray,direction


@torch.no_grad()
def refine(eyes,previous,sensors,poses,rig,prior=12):
    z,c,_ = estimate(eyes,poses[-1],rig)
    old,now = cameras(sensors,poses,rig,prior)
    length = np.linalg.norm(now[0]-old[0])
    if length<rig.baseline:
        return z,c,z.copy(),np.zeros_like(c),length
    images = torch.tensor(np.stack([eyes[0],previous]),dtype=torch.float32)
    ray,move = geometry(rig,now,old)
    d,_,q,(grid,ratio) = match_geometry(images,ray,move,rig.focal)
    back,_,r,_ = match_geometry(images.flip(0),*geometry(rig,old,now),rig.focal)
    inverse,confidence = sample(torch.stack((back,r)),grid)
    quality = consistency(d,q,ratio,inverse,confidence)
    # A forward swim gives almost no triangulation near the focus of expansion.
    # Sensitivity of image coordinates to inverse depth in pixel metres.
    slope = (move[1:]*ray[...,:1]-move[0]*ray[...,1:]).norm(dim=-1)
    leverage = slope*rig.focal*length/ratio.clamp_min(.1).square()
    stereo = torch.from_numpy(z)
    current = rig.focal*rig.baseline/stereo.clamp_min(.01)
    projected = d*(rig.baseline/length)
    # Require a simultaneous stereo anchor. Reject incompatible depths,
    # disocclusions and poorly conditioned motion before inverse-depth fusion.
    good = ((stereo>0)&(leverage>rig.baseline*1.5)&(quality>.18)&
            ((current-projected).abs()<.65)&(ratio>.35))
    wt = quality*(leverage/rig.baseline).square()
    fraction = torch.where(good,(wt/(wt+torch.from_numpy(c)+1e-6)).clamp_max(.90),0.)
    fused = rig.focal*rig.baseline/(current+fraction*(projected-current)).clamp_min(.01)
    return z,c,torch.where(good,fused,stereo).numpy(),fraction.numpy(),length
