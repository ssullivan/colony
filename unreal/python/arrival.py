"""Neural scoring of a proposed path and its first surface crossing."""
import numpy as np
import torch
from torch import nn
from body import DT
from physical_intercept import ContactNet

VERSION = 1
PARENTS = ('source','contact','timing','surge','course','retarget','dynamics','memory')


def norm(x):
    return np.sqrt((x*x).sum(-1))


def unit(x):
    return x/np.maximum(1.e-6,norm(x))[...,None]


def encounters(fish,target,radius,ring,age,sigma):
    """All paths start at the current body origin. Column 0 is the next tick."""
    radius = np.broadcast_to(radius,fish.shape[:2])
    delta = target-fish
    radial = norm(delta[...,1:])
    side = radial-.78*radius if ring else radial
    size = .22*radius if ring else radius
    distance = np.hypot(delta[...,0],side)
    step = np.diff(fish,axis=1,prepend=np.zeros_like(fish[:,:1]))
    # Project the long axis of the pressure hull onto the contact normal.
    normal = delta.copy()
    if ring:
        normal[...,1:] *= (side/np.maximum(.001,radial))[...,None]
    alignment = abs((unit(step)*unit(normal)).sum(-1))
    margin = distance-size
    gap = margin-(.045+.095*alignment)
    hit = gap<=0.
    reached = hit.any(1)
    i = np.arange(len(fish))
    tick = np.where(reached,hit.argmax(1),gap.argmin(1))
    prev = np.maximum(0,tick-1)
    closing = (gap[i,prev]-gap[i,tick])/DT
    frac = np.where(reached & (tick>0),np.clip(-gap[i,tick]/np.maximum(.0001,DT*closing),0.,1.),0.)
    eta = (tick+1-frac)*DT
    # A subsequent pass must never improve an early, wrong first touch.
    allowed = np.arange(gap.shape[1])<=tick[:,None]+2
    closest = np.where(allowed,gap,np.inf).argmin(1)
    depth = gap[i,closest]
    x = np.stack(np.broadcast_arrays(margin[i,closest],delta[i,closest,0],radial[i,closest],
                  (closest+1)*DT,age,sigma,radius[i,closest],float(ring),depth,eta,
                  closing.clip(-3.,3.),alignment[i,tick],norm(step[i,tick])/DT,reached),1)
    return x.astype('f'),tick,unit(-normal[i,tick])


class ArrivalNet(nn.Module):
    """Resume the contact head and learn timing residuals and window utility."""
    def __init__(self):
        super().__init__()
        self.surface = ContactNet().surface
        self.residual = nn.Sequential(nn.Linear(14,32),nn.SiLU(),nn.Linear(32,16),nn.SiLU(),nn.Linear(16,2))
        self.window = nn.Sequential(nn.Linear(18,24),nn.SiLU(),nn.Linear(24,12),nn.SiLU(),nn.Linear(12,1))
        nn.init.zeros_(self.residual[-1].weight)
        nn.init.zeros_(self.residual[-1].bias)

    def forward(self,x):
        prior = self.surface(x[:,:8]).squeeze(1)-5*x[:,0]
        odds,clock = self.residual(x).unbind(1)
        return prior+odds,.45*clock.tanh()

    def utility(self,x,offset,delay,width):
        # delay is the desired time minus the predicted first-touch time.
        relative = ((delay-offset)/width).clamp(-6.,6.)
        z = torch.stack([delay,width,relative,relative.abs()],1)
        return self.window(torch.cat((x,z),1)).squeeze(1)


def restore(path,spec):
    state = torch.load(path,map_location='cpu',weights_only=True)
    meta = state['meta']
    if meta['version']!=VERSION:
        raise ValueError('Incompatible arrival model format')
    for key in PARENTS:
        if spec[key]!=meta['parents'][key]:
            raise ValueError(f'Arrival model requires the original {key} checkpoint')
    with torch.random.fork_rng(devices=[]):
        net = ArrivalNet()
    net.load_state_dict(state['weights'])
    return net.eval().requires_grad_(False),meta
