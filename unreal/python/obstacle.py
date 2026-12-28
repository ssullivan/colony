"""Body-relative opening perception from short-lived stereo landmarks."""
from collections import deque
import torch
from torch import nn
from torch.nn import functional as F

STEPS = 16
# Half extents in metres, relative to the body centre.
LENGTH,WIDTH,HEIGHT = .14,.036,.045


def openings(paths,points,distances):
    # Project each landmark into the local frame of the nearest predicted
    # body position. Retain opposing boundaries even on curved trajectories.
    _,idx = distances[:,:STEPS].min(1)
    pos = paths[:,:STEPS]
    axis = F.normalize(torch.diff(pos,dim=1,prepend=torch.zeros_like(pos[:,:1])),dim=-1)
    right = F.normalize(torch.stack((-axis[:,:,1],axis[:,:,0],torch.zeros_like(axis[:,:,0])),2),dim=-1)
    up = torch.linalg.cross(axis,right)
    row = torch.arange(len(paths))[:,None]
    delta = points-pos[row,idx]
    def project(basis):
        return (delta*basis[row,idx]).sum(-1)
    # Landmarks past either end of the sweep may lie beyond the nose.
    extra = (project(axis).abs()-LENGTH).relu()
    y,z = project(right),project(up)
    lateral = y.abs()/WIDTH
    vertical = z.abs()/HEIGHT
    radius = torch.maximum(lateral,vertical)+extra/.05
    side = lateral>=vertical
    sectors = torch.where(side,(y>0).long(),2+(z>0).long())
    margins = radius.new_full((len(paths),4),6.)
    margins.scatter_reduce_(1,sectors,radius,reduce="amin")
    # Two nearest opposing spans, four one-sided clearances, support and
    # proximity over the sweep. Empty sectors are censored at six radii.
    spans = margins.view(-1,2,2).mean(2)
    return torch.cat((margins/6,spans/6,(radius<4).sum(1,keepdim=True).clamp_max(8)/8,
                      radius.amin(1,keepdim=True).clamp_max(6)/6),1)


def gaps(n,generator,sparse=False):
    # Synthetic rectangular apertures perpendicular to forward travel.
    # Each scene has its own width, height, offsets and noisy stereo samples.
    def rand(*shape):
        return torch.rand(*shape,generator=generator)
    dims = torch.tensor([WIDTH,HEIGHT])
    half = (.45+4*rand(n,2))*dims
    offset = (2*rand(n,2)-1)*half*.8
    travel = torch.linspace(.05,.8,STEPS)
    paths = torch.zeros(n,STEPS,3)
    paths[:,:,0] = travel
    points = torch.zeros(n,4,9,3)
    points[:,:,:,0] = .25+.45*rand(n,1,1)
    for k in range(4):
        a,b = k//2,1-k//2
        points[:,k,:,1+a] = (offset[:,a]+(2*(k%2)-1)*half[:,a])[:,None]
        points[:,k,:,1+b] = offset[:,b,None]+half[:,b,None]*torch.linspace(-1,1,9)
    points = points.flatten(1,2)+torch.randn(n,36,3,generator=generator)*.006
    if sparse:
        # Retain one to five landmarks with scan-wide registration error.
        pick = torch.randint(36,(n,5),generator=generator)
        points = points[torch.arange(n)[:,None],pick]
        points += .04*torch.randn(n,1,3,generator=generator)
        missing = torch.arange(5)[None]>=torch.randint(1,6,(n,1),generator=generator)
        points[missing] = 3.
    # Only synthetic supervision sees the actual aperture.
    blocked = ((half-offset.abs())<dims).any(1)
    x = openings(paths,points,torch.cdist(paths,points))
    return x,blocked.float()


class Obstacle:
    def __init__(self,state=None):
        self.rng = torch.Generator().manual_seed(7153)
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(7153)
            self.net = nn.Sequential(nn.Linear(8,24),nn.SiLU(),nn.Linear(24,12),nn.SiLU(),nn.Linear(12,1))
        self.opt = torch.optim.AdamW(self.net.parameters(),lr=.001)
        self.replay = deque(maxlen=4096)
        self.examples = self.updates = self.positives = 0
        if state:
            self.net.load_state_dict(state["model"])
            self.opt.load_state_dict(state["optimizer"])
            self.rng.set_state(state["rng"])
            self.examples = state['examples']
            self.replay.extend(state["replay"])
            self.updates,self.positives = state["updates"],state["positives"]

    def state(self):
        return dict(model=self.net.state_dict(),optimizer=self.opt.state_dict(),
                    rng=self.rng.get_state(),replay=list(self.replay),
                    examples=self.examples,updates=self.updates,positives=self.positives)

    def fit(self,x,y):
        loss = F.binary_cross_entropy_with_logits(self.net(x).flatten(),y)
        self.opt.zero_grad()
        loss.backward()
        self.opt.step()

    def pretrain(self):
        x,y = gaps(4096,self.rng)
        for group in self.opt.param_groups:
            group["lr"] = .008
        for _ in range(400):
            ids = torch.randint(len(x),(128,),generator=self.rng)
            self.fit(x[ids],y[ids])
        for group in self.opt.param_groups:
            group["lr"] = .0005

    @torch.no_grad()
    def risk(self,x):
        return self.net(x).flatten().sigmoid()

    def learn(self,x,hit):
        self.replay.append((x,int(hit)))
        self.positives += int(hit)
        self.examples += 1
        if len(self.replay)<32 or self.examples%4:
            return
        ids = torch.randint(len(self.replay),(31,),generator=self.rng).tolist()+[-1]
        data,labels = zip(*(self.replay[i] for i in ids))
        # Keep a geometric anchor as contacts are sparse in free swimming.
        a,b = gaps(32,self.rng)
        self.fit(torch.cat((a,torch.stack(data))),torch.cat((b,torch.tensor(labels))))
        self.updates += 1


class Outcomes:
    def __init__(self):
        self.pending = deque()

    def step(self,brain,x,hit,end):
        # One label per executed prefix. Drop censored windows at timeout.
        self.pending.append(x)
        while self.pending and (hit or len(self.pending)>=STEPS):
            item = self.pending.popleft()
            if item is not None:
                brain.learn(item,hit)
        if end:
            self.pending.clear()
