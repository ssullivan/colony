"""Temperature and reliability estimates for observed cells only."""
import numpy as np
import control_fast as fast
import torch
from torch import nn


def context(xyz,w,size):
    # Read six adjacent cells within the same resolution shell. Pad the
    # bounding box to avoid wrapping between opposite faces.
    if not len(w):
        return np.empty((0,4),np.float32)
    k = np.floor(xyz/size).astype(np.int32)
    k -= k.min(0)-1
    shape = k.max(0)+2
    stride = np.array([shape[1]*shape[2],shape[2],1])
    ids = k@stride
    table = np.zeros(shape.prod(),np.float32)
    table[ids] = w
    near = table[ids[:,None]+np.r_[stride,-stride]]
    return np.column_stack(((near>0).sum(1)/6,(near<0).sum(1)/6,
                            near.max(1)/4,near.min(1)/4)).astype(np.float32)


def enrich(d):
    # Cached map snapshots can be feature-expanded without rerunning Unreal.
    extra = np.empty((len(d),4),np.float32)
    for tick in np.unique(d[:,4]):
        for size in np.unique(d[:,3]):
            mask = (d[:,4]==tick)&(d[:,3]==size)
            extra[mask] = context(d[mask,:3],d[mask,5],size)
    return np.column_stack((d,extra))


def features(xyz,w,age,size,pos):
    delta = xyz-pos
    r = np.linalg.norm(delta,axis=1)
    a = np.abs(w)
    return np.column_stack((w/4,a/4,w>0,age/100,np.full(len(w),size*2),np.minimum(r,12)/12,
                            np.abs(delta[:,2])/(r+.01),a*np.exp2(-age/30)/4,
                            r<1,r<4)).astype(np.float32)


def prior(w):
    # A score, not a calibrated posterior. Map the existing confidence
    # magnitude symmetrically about unknown (probability one half).
    return .5+.5*np.sign(w)*(1-np.exp(-np.abs(w)))


class Reliability:
    def __init__(self,state=None):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(961)
            self.net = nn.Sequential(nn.Linear(14,24),nn.SiLU(),nn.Linear(24,12),nn.SiLU(),nn.Linear(12,1))
        if state is not None:
            self.net.load_state_dict(state)

    @torch.no_grad()
    def predict(self,x):
        p = self.net(torch.from_numpy(x)).flatten().sigmoid().numpy()
        # A learned prior cannot turn a lone weak measurement into certainty.
        width = np.abs(prior(x[:,0]*4)-.5)
        return np.clip(p,.5-width,.5+width)

    def correct(self,xyz,w,age,size,pos):
        x = fast.features(xyz,w,age,size,pos) if fast.enabled('map') else None
        if x is None:
            x = np.column_stack((features(xyz,w,age,size,pos),context(xyz,w,size)))
        p = self.predict(x)
        # Keep the raw evidence buffer for subsequent ray fusion. Only
        # persistent map decisions and the displayed readout use this layer.
        return np.sign(p-.5)*-np.log(np.maximum(.02,2*np.minimum(p,1-p)))
