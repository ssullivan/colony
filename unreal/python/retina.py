"""Fixed retinal sampling. Each input is a camera frame, never a target location."""
import torch
from torch import nn
from torch.nn import functional as F

grid = torch.arange(4,256,8,dtype=torch.float32)-128
bands = torch.bucketize(torch.hypot(grid[:,None],grid[None,:]),torch.tensor([48.,80.,112.]))
indices = [(bands.flatten()==i).nonzero().flatten() for i in range(4)]
sizes = [len(idx)*(64>>2*i) for i,idx in enumerate(indices)]
SAMPLES = sum(sizes)
order = torch.cat(indices).argsort()


def pack(eyes):
    """Return the 12,040 disjoint block means per eye in radial bands."""
    if eyes.shape[-2:]!=(256,256):
        raise ValueError("Expected 256 by 256 G8")
    tiles = eyes.reshape(-1,32,8,32,8).transpose(2,3).reshape(-1,1024,8,8)
    pieces = []
    for i,idx in enumerate(indices):
        part = tiles.index_select(1,idx.to(eyes.device)).float()
        if i:
            part = F.avg_pool2d(part,2**i)
        pieces.append(part.flatten(1))
    return torch.cat(pieces,1).reshape(*eyes.shape[:-2],SAMPLES)/255.


def coarse(packed):
    """Restore the exact old 32-square signal including the periphery."""
    cells = [p.reshape(*packed.shape[:-1],len(idx),-1).mean(-1)
             for p,idx in zip(packed.split(sizes,-1),indices)]
    return torch.cat(cells,-1).index_select(-1,order.to(packed.device)).unflatten(-1,(32,32))


class Retina(nn.Module):
    def __init__(self):
        super().__init__()
        # Preserve sub-tile layout, stereo differences and temporal detail.
        self.project = nn.ModuleList(nn.Linear(4*d,12,bias=False) for d in (64,16,4))
        self.combine = nn.Sequential(nn.Conv2d(12,16,3,2,1),nn.SiLU(),
                                     nn.Conv2d(16,16,3,2,1,bias=False))
        nn.init.zeros_(self.combine[-1].weight)

    def forward(self,x):
        batch = x.shape[0]
        if x.shape[1]==2:
            x = torch.cat([x,x],1)
        tiles = []
        for p,idx,layer in zip(x.split(sizes,-1),indices,self.project):
            v = p.reshape(batch,4,len(idx),-1)
            centered = v-v.mean(-1,keepdim=True)
            tiles.append(layer(centered.transpose(1,2).flatten(2)*4).tanh())
        tiles.append(x.new_zeros(batch,len(indices[-1]),12))
        detail = torch.cat(tiles,1).index_select(1,order.to(x.device))
        return self.combine(detail.transpose(1,2).reshape(batch,12,32,32))


def subtile(packed):
    """Stereo 2x2 residuals and RMS contrast per 32-grid cell, using retinal samples only."""
    pieces = []
    for i,(p,idx) in enumerate(zip(packed.split(sizes,-1),indices)):
        side = 8>>i
        pixels = p.reshape(*packed.shape[:-1],len(idx),side,side)
        if side==1:
            part = p.new_zeros((*pixels.shape[:-2],5))
        else:
            residual = pixels-pixels.mean((-1,-2),keepdim=True)
            split = residual.unflatten(-1,(2,side//2)).unflatten(-3,(2,side//2))
            quadrants = split.mean((-1,-3)).flatten(-2)
            rms = residual.square().mean((-1,-2)).sqrt()
            part = torch.cat((quadrants,rms[...,None]),-1)
        pieces.append(part)
    cells = torch.cat(pieces,-2).index_select(-2,order.to(packed.device))
    return cells.transpose(-2,-1).flatten(-3,-2).unflatten(-1,(32,32))
