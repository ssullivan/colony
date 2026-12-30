"""Stereo target centers and apparent outer radius from rectified G8 eyes."""
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


class RimNet(nn.Module):
    def __init__(self):
        super().__init__()
        layers = []
        c = 1
        for width,stride,dilation in [(8,2,1),(16,2,1),(20,1,1),(24,1,2),(24,1,3),(24,1,1)]:
            layers.extend([nn.Conv2d(c,width,3,stride,dilation,dilation=dilation,bias=False),
                           nn.BatchNorm2d(width),nn.SiLU()])
            c = width
        self.net = nn.Sequential(*layers,nn.Conv2d(c,5,1))

    def forward(self,x):
        return self.net((x-128.)/48.)


def prepare(pair,full=False):
    x = torch.as_tensor(pair,dtype=torch.float32)[:,None]
    return x if full else F.avg_pool2d(x,2)


def grid_size(output):
    width = output.size(-1)
    if width not in (32,64) or output.size(-2)!=width:
        raise ValueError('Expected a 32 or 64 cell detector grid')
    return width,256//width


def load_detector(state):
    model = RimNet()
    model.load_state_dict(state['model'])
    return model.eval().requires_grad_(False)


def peaks(output):
    heat = output[:,:1]
    keep = heat==F.max_pool2d(heat,5,1,2)
    ids = heat.masked_fill(~keep,-1.e6).flatten(1).topk(3).indices
    values = output.flatten(2).transpose(1,2)[torch.arange(len(ids))[:,None],ids]
    width,step = grid_size(output)
    cells = torch.stack((ids%width,ids//width),-1)
    return torch.cat((step*(cells+values[:,:,1:3])+(step-1)*.5,
                      (2*step)*values[:,:,3:4].clamp(-2.,2.3 if width==32 else 3.).exp(),
                      values[:,:,[0,4]].sigmoid()),-1)


def disparity(pair,left,right,*,annular=False):
    """Estimate subpixel shift from the strongest contrast edges within the rim."""
    x,y,r = left[:3]
    half = int(np.clip(r*1.1,8,55))
    u,v = int(round(x)),int(round(y))
    a,b = max(0,v-half),min(256,v+half+1)
    lo,hi = max(24,u-half),min(256,u+half+1)
    if hi-lo<9 or b-a<9:
        return None
    step = 2 if half>24 else 1
    patch = pair[0,a:b:step,lo:hi:step].astype(np.float32)
    gy,gx = np.gradient(patch)
    weight = np.minimum(np.abs(gx),35.)
    yy,xx = np.ogrid[a:b:step,lo:hi:step]
    radial = (xx-x)**2+(yy-y)**2
    weight[radial>(r*1.08)**2] = 0
    if annular:
        # Ignore texture behind the hole. Require edge evidence on at
        # least two sides of the rim before trusting a disparity.
        weight[radial<(.60*r)**2] = 0
        sectors = np.where(np.abs(xx-x)>np.abs(yy-y),xx>x,2+(yy>y))
        if (np.bincount(sectors.ravel(),weights=weight.ravel(),minlength=4)>55).sum()<2:
            return None
    if weight.sum()<150:
        return None
    shifted = np.lib.stride_tricks.sliding_window_view(pair[1,a:b:step,lo-24:hi],hi-lo,axis=1)
    diff = np.abs(shifted[:,::-1,::step]-patch[:,None,:])
    if annular:
        # Use a common support across all candidate shifts so that
        # skipping difficult pixels cannot artificially improve the cost.
        u2,v2,r2 = right[:3]
        right_r2 = (xx[:,None,:]-np.arange(25)[None,:,None]-u2)**2+(yy[:,None,:]-v2)**2
        support = (right_r2>=(.53*r2)**2)&(right_r2<=(1.17*r2)**2)
        diff = np.where(support,diff,45.)
    cost = (np.minimum(diff,45.)*weight[:,None,:]).sum((0,2))/weight.sum()
    d = int(cost.argmin())
    if not 0<d<24 or abs(d-(x-right[0]))>max(6.,r*.45):
        return None
    l,c,h = cost[d-1:d+2]
    spread = float(max(l+h-2*c,.001))
    estimate = float(d+.5*(l-h)/spread)
    return estimate,float(np.clip((1+c*.2)/spread,.25,3.))
