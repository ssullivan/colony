"""Causal, body-relative object tracking from the fish's own fixation map."""
import torch
from torch import nn
from gaze import X,Y,TAN

DT = .05
LONG = 24
FEATURES = 7


def rotation(s):
    # UE body rates are right-handed about Y (nose down) and Z (right).
    return torch.stack((s[...,7],-s[...,6]),-1)*DT


@torch.no_grad()
def observe_object(gaze,view,pose,detail=None,cached=None):
    """Return an imperfect yaw/pitch measurement, reliability and angular size."""
    current = view[None]
    if cached is None:
        features = gaze.features(current,None if detail is None else detail[None])
        logits = gaze.readout(features)
    else:
        features,logits = cached
    weights = (logits[0].sigmoid()-.77).relu()
    mass = weights.sum()
    point = torch.stack([(axis*weights).sum() for axis in (X,Y)])/mass.clamp_min(.01)
    bearing = torch.atan(point*TAN)+torch.deg2rad(pose)
    strength = ((mass-1.2)/2.5).clamp(0,1)
    # A small appearance template sampled from the learned gaze features.
    axis = torch.linspace(-1,1,3)
    yy,xx = torch.meshgrid(axis,axis,indexing="ij")
    radius = (.5*mass.sqrt()/8).clamp(.08,.4)
    grid = torch.stack((point[0]+radius*xx,-point[1]+radius*yy),-1)
    patch = torch.nn.functional.grid_sample(features,grid[None],align_corners=False)
    signature = torch.nn.functional.normalize(patch.flatten(),dim=0)
    return bearing,strength,(mass/32).clamp(max=1),signature


class Track:
    """A damped alpha-beta filter per episode. Units are radians and seconds."""
    def __init__(self):
        self.state = torch.zeros(FEATURES)
        self.missed = 0
        self.template = None

    def step(self,measurement,sensors):
        point,weight,size,signature = measurement
        p,v = self.state[:2],self.state[2:4]
        confidence = self.state[4]
        pred = p+DT*v-rotation(sensors)
        if self.template is not None and confidence>.15:
            similarity = self.template.dot(signature)
            if similarity<.2 or (similarity<.6 and (point-pred).norm()>.35):
                weight = 0.
        if weight>.15:
            if self.template is None or confidence<.15:
                self.template = signature.clone()
            elif weight>.6:
                self.template = torch.nn.functional.normalize(.9*self.template+.1*signature,dim=0)
            error = point-pred
            if confidence<.08 or error.norm()>.48:
                pred,v = point,torch.zeros_like(v)
            else:
                pred = pred+.58*weight*error
                v = (.95*v+.095*weight*error/DT).clamp(-1.5,1.5)
            confidence = .45*confidence+.55*weight
            self.missed = 0
        else:
            self.missed += 1
            v = v*.94
            confidence = confidence*.915
            size = self.state[6]
            if self.missed>=LONG or confidence<.005:
                self.state = torch.zeros(FEATURES)
                self.template = None
                return self.state
        self.state = torch.cat((pred,v,torch.tensor([confidence,self.missed/LONG,size])))
        return self.state


class Lead(nn.Module):
    """Predict future visual bearing in the current body axes, before steering."""
    def __init__(self):
        super().__init__()
        self.inject = nn.Linear(FEATURES,48,bias=False)
        self.curve = nn.Sequential(nn.Linear(FEATURES,24),nn.Tanh(),nn.Linear(24,4))
        nn.init.zeros_(self.inject.weight)
        nn.init.zeros_(self.curve[-1].weight)
        nn.init.zeros_(self.curve[-1].bias)

    def forward(self,state,steps):
        t = torch.arange(1,steps+1,device=state.device,dtype=state.dtype)[None,:,None]*DT
        v,a = self.curve(state).tanh().chunk(2,-1)
        velocity = .5*state[:,2:4]+v
        return state[:,None,:2]+velocity[:,None]*t+.5*a[:,None]*t.square()

    def loss(self,state,labels,valid):
        # Auxiliary targets are later camera readings. Gyro integration rotates
        # them back to approximately the same axes as the input observation.
        future = labels[:,:,38:40]+labels[:,:,41:43].cumsum(1)
        weights = valid*state[:,4:5]*labels[:,:,40]
        diff = self(state,labels.shape[1])-future
        error = torch.nn.functional.smooth_l1_loss(diff,torch.zeros_like(diff),
                                                    beta=.15,reduction="none").mean(-1)
        return (error*weights).sum()/weights.sum().clamp_min(1)

    def alignment(self,state,paths):
        # Commands are pitch then yaw. Score the last half of each candidate.
        n = paths.shape[2]
        forecast = self(state,n)
        residual = forecast[:,None]-DT*paths.flip(-1).cumsum(2)
        distance = residual[:,:,n//2:].norm(dim=-1).mean(-1)
        return state[:,4:5]*(distance[:,:1]-distance)
