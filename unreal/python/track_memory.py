"""Causal target motion memory for intermittent binocular measurements."""
import numpy as np
import torch
from torch import nn

ORIGIN = np.array([6.8,0.,0.])
MAX_GAP = 24


def observation(p):
    # Missing observations carry no pixels or extrapolated pseudo-measurements.
    if 'observation' not in p:
        return np.zeros(5,np.float32)
    return np.array([*(p['observation']-ORIGIN),p['confidence'],1.],np.float32)


class MotionMemory(nn.Module):
    def __init__(self):
        super().__init__()
        self.cell = nn.GRU(5,64,batch_first=True)
        self.read = nn.Sequential(nn.Linear(64,64),nn.SiLU(),nn.Linear(64,34))

    def forward(self,seq,state=None):
        y,state = self.cell(seq,state)
        y = self.read(y)
        return y[...,:33].unflatten(-1,(11,3)),nn.functional.softplus(y[...,33]),state


class Memory:
    def __init__(self,net,gap_only=False):
        self.gap_only = gap_only
        self.net = net
        self.reset()

    def reset(self):
        self.hidden = None
        self.gap = self.count = 0
        self.est = None
        self.weight = 0.

    @torch.no_grad()
    def update(self,p):
        measured = 'observation' in p
        self.weight = 0.
        if not measured and (not self.count or self.gap>=MAX_GAP):
            self.reset()
            return
        self.count += int(measured)
        self.gap = 0 if measured else self.gap+1
        seq = torch.from_numpy(observation(p)).view(1,1,-1)
        loc,noise,self.hidden = self.net(seq,self.hidden)
        self.est = loc[0,0].numpy()+ORIGIN
        self.sigma = float(noise[0,0])
        # Visible frames update recurrent state, but cannot affect control
        # in dropout-only trials. A new fix releases both aim and steering.
        if self.count>=6 and not (self.gap_only and measured):
            self.weight = float(np.clip((.7-self.sigma)/.45,0.,1.)*
                                min(1.,self.count/16)*min(1.,(25-self.gap)/8))
        p.update(memory_position=self.est[0].tolist(),memory_gap=self.gap,
                 memory_weight=self.weight,memory_error=self.sigma)

    def gaze(self,odom,aim):
        if self.gap<2 or self.weight<.25:
            return aim
        # Move the existing eyes toward the expected re-entry bearing.
        point = .6*self.est[0]+.4*self.est[1]
        x,y,z = (point-odom.x-.1*odom.v)@odom.R-odom.mount-[0.,odom.rig.baseline/2,0.]
        if x<=.12:
            return aim
        angle = np.degrees([np.arctan2(y,x),np.arctan2(z,np.hypot(x,y))])
        shift = np.clip((angle-aim)*self.weight*.55,-6.,6.)
        return np.clip(aim+shift,[-32.,-22.],[32.,22.]).tolist()


def load(path):
    state = torch.load(path,map_location='cpu',weights_only=True)
    net = MotionMemory()
    net.load_state_dict(state['weights'])
    meta = state['meta']
    return Memory(net.eval(),gap_only=meta.get('gap_only',False)),meta
