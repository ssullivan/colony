"""Transient single-object memory for the slow-body crossing experiment."""
from collections import deque
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from gaze import TAN

N = 128
axis = (torch.arange(N)+.5-N/2)*TAN/(N/2)
down,right = torch.meshgrid(axis,axis,indexing="ij")


def stabilize(eyes,pose):
    # Eye angles are in degrees. Undo camera rotation before measuring drift.
    yaw,pitch = torch.deg2rad(torch.as_tensor(pose,dtype=torch.float32))
    forward = yaw.cos()+right*yaw.sin()
    depth = forward*pitch.cos()-down*pitch.sin()
    grid = torch.stack((right*yaw.cos()-yaw.sin(),forward*pitch.sin()+down*pitch.cos()),-1)
    grid = grid/(TAN*depth.clamp_min(.01)[...,None])
    x = F.avg_pool2d(torch.tensor(eyes,dtype=torch.float32),2)
    view = F.grid_sample(x[None],grid[None],align_corners=False)[0]
    return view,grid.abs().amax(2)<.97


# Single appearance cue from an earlier monochrome demonstration.
example = torch.tensor(np.loadtxt(Path(__file__).with_name("sphere_eye.csv"),delimiter=","),dtype=torch.float32)
y,x = torch.meshgrid(torch.arange(-10,11),torch.arange(-10,11),indexing="ij")
mask = ((x/10)**2+(y/10.5)**2<=1).float()
other = torch.tensor(np.loadtxt(Path(__file__).with_name("sphere_right.csv"),delimiter=","),dtype=torch.float32)
examples = torch.stack((example,other))
kernel = (examples*mask)[:,None]
constant = (examples.square()*mask).sum((1,2))[:,None,None]


class CrossingMemory:
    # A constant-velocity fit in the tangent plane accounts for perspective
    # during transverse motion. No reef, object or trajectory metadata.
    def __init__(self):
        self.background = None
        self.history = deque(maxlen=14)
        self.t = 0
        self.model = None

    def measure(self,eyes,pose):
        view,valid = stabilize(eyes,pose)
        if self.background is None:
            self.background = view
            return
        gray = view[:,None]
        # Compare a circular patch against the cue. Require retinal change
        # to avoid locking onto static coral with similar shading.
        error = F.conv2d(gray.square(),mask[None,None],padding=10)
        error = error+constant-2*F.conv2d(gray,kernel,padding=10)
        error = (error.amin((0,1))/mask.sum()).clamp_min(0).sqrt()
        change = ((view-self.background).abs().mean(0)>15).float()
        moving = F.avg_pool2d(change[None],19,1,9)[0]
        good = F.avg_pool2d(valid.float()[None],21,1,10)[0]>.94
        cost = error.masked_fill(~good | (moving<.18),1e4)
        iy,ix = divmod(int(cost.argmin()),N)
        if cost[iy,ix]>13:
            return
        return np.array([float(right[iy,ix]),-float(down[iy,ix])]),float(cost[iy,ix])

    def step(self,eyes,pose,sensors):
        self.t += 1
        if np.linalg.norm(sensors[5:8])>.12:
            self.__init__()
            return None,False
        obs = self.measure(eyes,pose)
        if self.history and self.t-self.history[-1][0]>30:
            self.history.clear()
            self.model = None
        accepted = False
        if obs is not None:
            point,rmse = obs
            accepted = True
            if self.model is not None:
                expected = self.predict(self.t)
                accepted = (np.linalg.norm(point-expected)<.12+.005*(self.t-self.history[-1][0]))
            if accepted:
                self.history.append((self.t,point,1./(3.+rmse)))
                if len(self.history)>=5:
                    t,v,w = zip(*self.history)
                    fit = np.polyfit(np.asarray(t)-self.t,np.asarray(v),1,w=w)
                    if .006<np.linalg.norm(fit[0])<.07:
                        self.model = self.t,fit
        if self.model is None:
            return None,False
        # Lead the camera by 100 ms beyond the next 50 ms command.
        ray = self.predict(self.t+3)
        return np.degrees([np.arctan(ray[0]),np.arctan2(ray[1],np.hypot(1.,ray[0]))]),accepted

    def predict(self,tick):
        last,fit = self.model
        return fit[1]+(tick-last)*fit[0]
