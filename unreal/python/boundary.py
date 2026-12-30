"""Learn the outer contour of a stereo target in calibrated 256 pixel views."""
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

VERSION = 1
ANGLES = np.arange(32)*np.pi/16
UNIT = np.stack((np.cos(ANGLES),np.sin(ANGLES)),1).astype('f')
SAMPLES = np.linspace(.18,1.96,48,dtype='f')


class BoundaryNet(nn.Module):
    """One categorical distribution per ray, with a separate no-edge outcome."""
    def __init__(self):
        super().__init__()
        self.register_buffer('rays',torch.from_numpy(UNIT.copy()))
        self.register_buffer('rho',torch.from_numpy(SAMPLES.copy()))
        self.body = nn.Sequential(
            nn.Conv2d(5,12,(3,5),padding=(0,2)),nn.SiLU(),
            nn.Conv2d(12,16,(3,5),padding=(0,4),dilation=(1,2)),nn.SiLU(),
            nn.Conv2d(16,12,(3,5),padding=(0,4),dilation=(1,2)),nn.SiLU(),
            nn.Conv2d(12,1,1))

    def forward(self,images,boxes):
        # Inputs are two-dimensional crops in polar coordinates, anchored
        # on the coarse detector. Wrap the angular dimension only.
        xy = boxes[:,None,None,:2]+boxes[:,None,None,2:3]*self.rays[:,None]*self.rho[:,None]
        grid = (xy-127.5)/128.
        valid = (grid.abs()<=1.).all(-1)
        luminance = F.grid_sample(images,grid,align_corners=False,padding_mode='border')[:,0]
        grad = torch.diff(luminance,dim=-1,prepend=luminance[:,:,:1])
        z = torch.stack(((luminance-128)/48,(luminance-luminance.mean(-1,keepdim=True))/32,
                         grad/16,self.rho.expand_as(grad)-1.,valid.float()),1)
        logits = self.body(F.pad(z,(0,0,3,3),mode='circular'))[:,0]
        # Fix the null logit at zero so background patches can reject all rays.
        return F.pad(logits.masked_fill(~valid,-100.),(0,1))


def fit_circle(prob,box):
    """Robust weighted fit to an outer rim. Reject fragments and unstable arcs."""
    peaks = prob[:,:-1].argmax(1)
    band = abs(np.arange(len(SAMPLES))-peaks[:,None])<=3
    w = prob[:,:-1]*band
    support = w.sum(1)
    radius = (w@SAMPLES)/np.maximum(support,1.e-8)
    good = (support>.40)&(radius>.24)&(radius<1.9)
    if good.sum()<14:
        return None
    xy = UNIT*radius[:,None]
    design = np.column_stack((2*xy,np.ones(len(xy))))
    for _ in range(2):
        if good.sum()<14 or np.linalg.norm(UNIT[good].mean(0))>.45:
            return None
        weight = support[good,None]
        a,b,k = np.linalg.lstsq(design[good]*weight,radius[good]**2*weight[:,0],rcond=None)[0]
        size = np.sqrt(max(0.,k+a*a+b*b))
        residual = abs(np.linalg.norm(xy-[a,b],axis=1)-size)
        good &= residual<max(.065,.12*size)
    if (good.sum()<14 or not .55<size<1.65 or np.hypot(a,b)>.48
            or np.linalg.norm(UNIT[good].mean(0))>.45):
        return None
    center = box[:2]+box[2]*np.array([a,b])
    quality = float(support[good].sum()/len(UNIT))
    return np.array([*center,box[2]*size]),quality


@torch.inference_mode()
def refine(net,eyes,pair):
    """Return paired measurements only when both eyes support a consistent fit."""
    boxes = np.asarray(pair,dtype='f')[:,:3]
    if boxes.shape!=(2,3) or not np.isfinite(boxes).all() or np.any((boxes[:,2]<5)|(boxes[:,2]>103)):
        return None
    logits = net(torch.as_tensor(eyes,dtype=torch.float32)[:,None],torch.from_numpy(boxes))
    fits = [fit_circle(p,b) for p,b in zip(logits.softmax(-1).numpy(),boxes)]
    if any(f is None for f in fits):
        return None
    disks = np.stack([f[0] for f in fits])
    support = min(f[1] for f in fits)
    if support<.30 or not stereo_ok(disks):
        return None
    return disks,support


def stereo_ok(disks):
    r = disks[:,2].mean()
    return (np.isfinite(disks).all() and min(disks[:,2])>0
            and abs(disks[0,2]-disks[1,2])<=max(1.5,.12*r)
            and abs(disks[0,1]-disks[1,1])<=max(2.,.12*r)
            and -2.<disks[0,0]-disks[1,0]<30.)


def frozen(state):
    if state['meta']['version']!=VERSION:
        raise ValueError('Unknown boundary model format')
    with torch.random.fork_rng(devices=[]):
        model = BoundaryNet()
    model.load_state_dict(state['model'])
    return model.eval().requires_grad_(False)


def restore(file,source,vision):
    state = torch.load(file,map_location='cpu',weights_only=True)
    meta = state['meta']
    if meta['source']!=source or meta['vision']!=vision:
        raise ValueError('Boundary detector requires matching fish, calibration and format')
    return frozen(state),meta
