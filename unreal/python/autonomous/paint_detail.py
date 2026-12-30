"""Read the cap from native stereo samples in a common target coordinate frame."""
from collections import deque
import math

import numpy as np
import torch
from torch.nn import functional as F

from .paint import RADIUS
from .policy import DT
from .surface_reader import basis


_axis = torch.linspace(-1.32,1.32,65)
_xy = torch.stack(torch.meshgrid(_axis,_axis,indexing='xy'),-1)


def cap_map(eyes,optics,box):
    """Map both retinas directly to the estimated front plane, skipping G8 rounding."""
    x,y,r = box
    scale = 1.-r/optics.focal
    # Map to a camera plane a radius closer than the object center.
    xy = _xy*(r/scale)+_xy.new_tensor([x-127.5,y-127.5])
    pixels = xy.expand(2,-1,-1,-1).clone()
    pixels[1,:,:,0] -= 2*optics.half_baseline_m*r/(RADIUS*scale)
    mapping = optics.grid.permute(0,3,1,2).expand(2,-1,-1,-1)
    grid = F.grid_sample(mapping,pixels/128.,align_corners=False,padding_mode='border')
    views = F.grid_sample(torch.as_tensor(eyes).float()[:,None],grid.permute(0,2,3,1),
                          align_corners=False,padding_mode='border')[:,0]
    return views.mean(0)


def choose_reading(original,refined,frame,memory):
    """Require a stable previous turn and a smaller phase innovation."""
    if (memory.rate is None or memory.rate<2. or len(memory.history)<5 or
            (memory.last-memory.history[0][0])*DT*memory.rate<5.):
        return original
    angle = math.atan2(memory.phase[1],memory.phase[0])+memory.rate*DT
    pred = frame.T@np.r_[-math.cos(angle),memory.axis*math.sin(angle)]
    error = np.linalg.norm(original-pred)
    if error>.14 and np.linalg.norm(refined-pred)<error-.045:
        return refined
    return original


class PaintDetail:
    def __init__(self,temporal=False):
        self.temporal = temporal
        self.history = deque(maxlen=3)

    def read(self,eyes,optics,box,rotation,normal,memory):
        if not 6<=box[2]<=48 or normal[0]<.77:
            return normal
        image = cap_map(eyes,optics,box)
        xy = _xy.numpy()
        center = normal[1:]*[1.,-1.]
        dist = ((xy-center)**2).sum(-1)
        pixels = image.numpy()
        dark = np.median(pixels[dist<.23**2])
        light = np.median(pixels[(dist>.55**2)&(dist<.76**2)])
        if light-dark<28.:
            return normal
        prob = np.clip((light-pixels)/(light-dark),0.,1.)
        prob = np.clip((prob-.24)/.6,0.,1.)*(dist<.72**2)
        area = prob.sum()*float(_axis[1]-_axis[0])**2
        if not .36<area<.95:
            return normal
        b = basis(box,optics.focal,rotation)
        if self.temporal and memory.rate is not None:
            # Align recent evidence by the predicted displacement of the
            # cap center. Limit the baseline to avoid large changes of slant.
            angle = math.atan2(memory.phase[1],memory.phase[0])+memory.rate*DT
            def offset(frame,theta):
                world = np.r_[-math.cos(theta),memory.axis*math.sin(theta)]
                return (frame.T@world)[1:]*[1.,-1.]
            total = prob.copy()
            weight = 1.
            for tick,frame,old in self.history:
                age = memory.tick-tick
                turn = age*DT*memory.rate
                if age<1 or age>3 or turn>.62:
                    continue
                shift = offset(frame,angle-turn)-offset(b,angle)
                grid = (_xy+_xy.new_tensor(shift))/1.32
                prev = F.grid_sample(old[None,None],grid[None],align_corners=True)[0,0]
                total += .65**age*prev.numpy()
                weight += .65**age
            self.history.append((memory.tick,b,torch.from_numpy(prob)))
            prob = total/weight
        uv = (prob[...,None]*xy).sum((0,1))/prob.sum()
        uv[1] *= -1.
        if np.linalg.norm(uv-normal[1:])>.28 or uv@uv>.58:
            return normal
        return np.r_[math.sqrt(1.-uv@uv),uv]
