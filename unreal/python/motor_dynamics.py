"""Causal, command-conditioned residual correction for the fish's 3D rollout."""
import torch
from torch import nn


class Dynamics(nn.Module):
    def __init__(self):
        super().__init__()
        self.initial = nn.Sequential(nn.Linear(13,32),nn.Tanh())
        self.motion = nn.GRU(8,32,batch_first=True)
        self.dv = nn.Linear(32,3)
        nn.init.zeros_(self.dv.weight)
        nn.init.zeros_(self.dv.bias)

    def forward(self,state,commands,nominal):
        # Input commands are requested pitch/yaw, speed, glide and lateral demand.
        v = torch.diff(nominal,dim=1,prepend=torch.zeros_like(nominal[:,:1]))/.05
        initial = self.initial(state).unsqueeze(0)
        features,_ = self.motion(torch.cat((commands,v),2),initial)
        return nominal+.05*self.dv(features).cumsum(1)


def motor_state(pilot,thrust,sway):
    m,v = sway[:2] if sway is not None else (0.,0.)
    return torch.cat((pilot.velocity,pilot.rw[0],pilot.rm[0],
                      torch.tensor([thrust,m,v,pilot.adapter.delay/4],dtype=torch.float32)))


def correct(model,passage,rates,drives,nominal):
    state = motor_state(passage.pilot,passage.thrust,passage.sway)
    modes,ticks = drives.shape
    speed = torch.cat((drives,drives.new_zeros(1,ticks)))
    glide = torch.zeros_like(speed)
    glide[-1] = 1.
    fin = torch.zeros_like(speed)
    if passage.sway is not None:
        _,_,demand,left = passage.sway
        fin[:,:left] = demand
    drive = torch.stack((speed,glide,fin),2).repeat_interleave(len(rates),0)
    u = torch.cat((rates.repeat(modes+1,1,1),drive),2)
    return model(state.expand(len(u),-1),u,nominal)


def restore(path):
    state = torch.load(path,map_location='cpu',weights_only=True)
    net = Dynamics()
    net.load_state_dict(state['weights'])
    return net.eval(),state['meta']
