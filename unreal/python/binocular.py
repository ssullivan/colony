"""Calibrated binocular matching. Inputs are grayscale, measured gaze and optics only."""
from dataclasses import dataclass
import math
import numpy as np
import torch
from torch.nn import functional as F
from interception import rotate

Y,X = torch.meshgrid(torch.arange(256.),torch.arange(256.),indexing="ij")


@dataclass(frozen=True)
class Rig:
    fov: float = 85.
    baseline: float = .06
    toe: float = 0.

    def __post_init__(self):
        if not (25<=self.fov<=160 and 0<self.baseline<1 and abs(self.toe)<45):
            raise ValueError("Invalid stereo calibration. Rebuild the school worker.")

    @property
    def focal(self):
        return 128/math.tan(math.radians(self.fov/2))

    def camera(self,pose,side):
        yaw,pitch = np.radians(pose)
        rotation = rotate([0,0,yaw+side*math.radians(self.toe)])@rotate([0,-pitch,0])
        return torch.tensor(rotation,dtype=torch.float32)

    def rays(self):
        return torch.stack((torch.ones_like(X),(X-127.5)/self.focal,(127.5-Y)/self.focal),2)


def box(x):
    # 9x9 patch means via integral images.
    s = F.pad(x,(5,4,5,4)).cumsum(-1).cumsum(-2)
    return ((s[...,9:,9:]-s[...,:-9,9:])-(s[...,9:,:-9]-s[...,:-9,:-9]))/81


def sample(image,grid):
    return F.grid_sample(image[None],grid[None],align_corners=False)[0]


def reliability(best,other,k,sub,power):
    uniqueness = ((other-best)/other.clamp_min(1.)).clamp(0,1)
    valid = (k>0)&(k<36)&(other<9999)&(best<16)&(uniqueness>.18)&(power>5)&(sub>.6)
    return uniqueness*(power.sqrt()/8).clamp(max=1)*(1-best/22).clamp_min(0)*valid


def consistency(sub,q,ratio,reverse,confidence):
    residual = (sub/ratio.clamp_min(.1)-reverse).abs()
    score = (q*confidence).sqrt()*torch.exp(-residual)
    return score.masked_fill((residual>=.75)|(score<=.12),0)


def match(images,rig,pose,side):
    # Each inverse-depth hypothesis is projected into the opposite eye.
    # The baseline is body-fixed even when gaze is directed off axis.
    first,second = rig.camera(pose,side),rig.camera(pose,-side)
    ray = rig.rays()@(first.T@second)
    f = rig.focal
    direction = side*second[1]/f
    ordered = images if side==-1 else images.flip(0)
    return match_geometry(ordered,ray,direction,f)


def match_geometry(images,ray,direction,f):
    """Plane sweep between cameras expressed in the destination frame."""
    def project(d):
        x = ray[...,0]+d*direction[0]
        u = (ray[...,1]+d*direction[1])/x
        v = (ray[...,2]+d*direction[2])/x
        return torch.stack((u,-v),-1)*(f/128),x
    d = torch.arange(37.)[:,None,None]
    grid,x = project(d)
    left,right = images
    warped = sample(right[None],grid.flatten(0,1)).view_as(x)
    costs = box((left-warped).abs())
    costs[(grid.abs().amax(-1)>.96)|(x<.1)] = 1e4
    best,k = costs.min(0)
    other = costs.masked_fill((d-k).abs()<=1,1e4).amin(0)
    # Minimize local squared brightness residual by interpolating the
    # neighboring warps. Keep only a bounded correction to the best plane.
    def gather(volume,index):
        return volume.gather(0,index.clamp(0,len(volume)-1)[None])[0]
    step = torch.where(gather(costs,k+1)<gather(costs,k-1),1,-1)
    delta = warped[1:]-warped[:-1]
    j = k-(step<0).long()
    numerator = gather(box((left-warped[:-1])*delta),j)
    denominator = gather(box(delta.square()),j).clamp_min(1.)
    sub = k+(numerator/denominator-(step<0).float()).clamp(-.75,.75)
    quality = reliability(best,other,k,sub,denominator)
    valid = (X>=4)&(X<=251)&(Y>=4)&(Y<=251)
    return sub,k,quality*valid,project(sub)


@torch.no_grad()
def estimate(eyes,pose,rig):
    if eyes.shape!=(2,256,256) or not np.isfinite(pose).all():
        raise ValueError("Expected two synchronized 256px eyes and measured gaze")
    images = torch.tensor(eyes,dtype=torch.float32)
    sub,k,q,(grid,ratio) = match(images,rig,pose,-1)
    back,_,r,_ = match(images,rig,pose,1)
    reverse,confidence = sample(torch.stack((back,r)),grid)
    score = consistency(sub,q,ratio,reverse,confidence)
    valid = score>0
    # Subpixel and integer depths share the identical acceptance mask.
    return tuple(t.masked_fill(~valid,0).numpy() for t in
                 (rig.focal*rig.baseline/sub,score,rig.focal*rig.baseline/k.clamp_min(1)))


def body_points(depth,pose,rig):
    keep = depth>0
    rays = rig.rays().numpy()[keep]@rig.camera(pose,-1).numpy().T
    return rays*depth[keep,None]+np.array([.12,-rig.baseline/2,.02])


def sparse_match(images,rig,pose,side,centers):
    # Reuse dense match logic with independent 9x9 patches.
    a = torch.arange(-4.,5.)
    uv = centers[:,None]+torch.cartesian_prod(a,a)
    rays = torch.cat((torch.ones_like(uv[...,:1]),(uv-127.5)*torch.tensor([1.,-1.])/rig.focal),-1)
    first,second = rig.camera(pose,side),rig.camera(pose,-side)
    ray = rays@(first.T@second)
    direction = side*second[1]/rig.focal
    d = torch.arange(37.)[:,None,None]
    x = ray[...,0]+d*direction[0]
    factor = torch.tensor([1.,-1.])*rig.focal/128
    grid = (ray[...,1:]+d[...,None]*direction[1:])/x[...,None]*factor
    left,right = images if side==-1 else images.flip(0)
    ref = sample(left[None],(uv-127.5)/128)[0]
    warped = sample(right[None],grid.flatten(0,1)).view_as(x)
    costs = (warped-ref).abs().mean(-1)
    costs[(grid.abs().amax((-1,-2))>1)|(x.amin(-1)<.1)] = 1e4
    best,k = costs.min(0)
    other = costs.masked_fill((d[:,:,0]-k).abs()<=1,1e4).amin(0)
    i = torch.arange(len(k))
    step = torch.where(costs[(k+1).clamp_max(36),i]<costs[(k-1).clamp_min(0),i],1,-1)
    start = warped[k,i]
    delta = warped[(k+step).clamp(0,36),i]-start
    power = delta.square().mean(-1)
    sub = k+step*(((ref-start)*delta).mean(-1)/power.clamp_min(1.)).clamp(0,.75)
    quality = reliability(best,other,k,sub,power)
    projected = ray[:,40]+sub[:,None]*direction
    return sub,quality,projected[:,1:]/projected[:,:1]*factor*128+127.5,projected[:,0]


@torch.no_grad()
def sparse(eyes,pose,rig):
    images = torch.tensor(eyes,dtype=torch.float32)
    centers = torch.cartesian_prod(*[torch.arange(27.,230.,25.)]*2)
    d,q,uv,ratio = sparse_match(images,rig,pose,-1,centers)
    d,q,uv,ratio,centers = (a[q>0] for a in (d,q,uv,ratio,centers))
    if not len(d):
        return np.empty((0,3),dtype=np.float32)
    back,r,_,_ = sparse_match(images,rig,pose,1,uv)
    good = consistency(d,q,ratio,back,r)>0
    z = rig.focal*rig.baseline/d[good]
    rays = torch.cat((torch.ones_like(z[:,None]),(centers[good]-127.5)*torch.tensor([1.,-1.])/rig.focal),1)
    return ((rays@rig.camera(pose,-1).T)*z[:,None]+torch.tensor([.12,-rig.baseline/2,.02])).numpy()
