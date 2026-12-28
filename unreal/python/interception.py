"""Sensor-only transverse interception while the fish swims around cover."""
from collections import deque
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from gaze import TAN
from object_memory import DT

# Two distant views from the pilot swims. A 9 pixel patch at 128 resolution
# provides a rough range prior from the familiar sphere's apparent diameter.
cue = torch.tensor(np.loadtxt(Path(__file__).with_name("swim_sphere.csv"),delimiter=","),
                   dtype=torch.float32).reshape(-1,9,9)
axis = torch.arange(-4,5)
mask = (axis[None]**2+axis[:,None]**2<=17).float()
kernel = (cue*mask)[:,None]
constant = (cue.square()*mask).sum((1,2))[:,None,None]


def locate(eyes):
    image = F.avg_pool2d(torch.tensor(eyes,dtype=torch.float32),2).mean(0)[None,None]
    error = F.conv2d(image.square(),mask[None,None])+constant-2*F.conv2d(image,kernel)
    cost = (error.amin(1)[0]/mask.sum()).clamp_min(0).sqrt()
    y,x = divmod(int(cost.argmin()),cost.shape[1])
    if cost[y,x]>12:
        return None
    return np.array([1.,(x-59.5)*TAN/64,(59.5-y)*TAN/64])


def rotate(r):
    # Incremental rotation taking current body rays into previous body axes.
    x,y,z = r
    cross = np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
    a = max(np.linalg.norm(r),1e-9)
    return np.eye(3)+np.sin(a)/a*cross+(1-np.cos(a))/a**2*(cross@cross)


class Intercept:
    def __init__(self):
        self.attitude = np.eye(3)
        self.position = np.zeros(3)
        self.previous = np.zeros(3)
        self.samples = deque(maxlen=10)
        self.fit = None
        self.tick = 0
        self.point = None
        self.turn = 0.
        self.age = 0
        self.offset = 0.

    def step(self,eyes,pose,sensors,velocity,odometry=None):
        gyro = np.asarray(sensors[5:8],dtype=float)
        self.attitude = self.attitude@rotate(.5*DT*(gyro+self.previous))
        self.previous = gyro
        self.position += self.attitude@np.asarray(velocity)*DT
        self.tick += 1
        self.age += 1
        self.point = None
        self.turn = 0.
        if self.age>36:
            self.samples.clear()
            self.fit = None
        if odometry is not None:
            self.attitude = odometry.R.copy()
            self.position = odometry.x.copy()
            if odometry.state=="still":
                self.fit = None
            if odometry.state in ("left","right"):
                ticks,points,_ = zip(*odometry.sightings)
                t = (np.array(ticks)-odometry.tick)*DT
                slope,center = np.polyfit(t,np.asarray(points),1)
                if abs(slope[0])<2.6 and abs(slope[1])<.8:
                    self.fit = self.tick,center,np.clip(slope,[-1.8,-.35],[1.8,.35])
                    self.age = 0
        ray = locate(eyes) if odometry is None else None
        if ray is not None:
            yaw,pitch = np.radians(pose)
            ray = self.attitude@rotate([0.,0.,yaw])@rotate([0.,-pitch,0.])@ray
            if ray[0]>.45:
                # Compare sightings on the same approximate range plane.
                point = self.position[1:]+ray[1:]*(6.8-self.position[0])/ray[0]
                if self.samples and self.age>4 and self.fit is None:
                    self.samples.clear()
                expected = self.forecast(0) if self.fit is not None else (
                    self.samples[-1][1] if self.samples else point)
                if np.linalg.norm(point-expected)<.24+.05*min(self.age,10):
                    self.samples.append((self.tick,point))
                    self.age = 0
                    if len(self.samples)>=6:
                        t,v = zip(*self.samples)
                        slope,center = np.polyfit((np.asarray(t)-self.tick)*DT,np.asarray(v),1)
                        if .38<abs(slope[0])<2.6 and abs(slope[1])<.8:
                            self.fit = self.tick,center,np.clip(slope,[-1.8,-.35],[1.8,.35])
        if self.fit is None or self.tick-self.fit[0]>36 or self.position[0]>5.5:
            return
        # Do not let an old fit survive unrelated intermittent detections.
        if self.tick-self.fit[0]>self.age+4:
            return
        def relative(lead):
            return self.attitude.T@(np.r_[6.8,self.forecast(lead)]-self.position)
        v = relative(.1)
        self.point = np.array([np.arctan2(v[1],v[0]),np.arctan2(v[2],np.hypot(*v[:2]))])
        intercept = relative(.65)
        # Preserve vertical clearance from the route. Yaw in the direction
        # of the predicted passage, with a separate cumulative turn budget.
        desired = np.clip(intercept[1]/max(2.,np.linalg.norm(intercept)), -.22,.22)
        self.turn = float(desired*max(0.,1.-self.age/40))

    def forecast(self,lead):
        tick,center,velocity = self.fit
        return center+velocity*((self.tick-tick)*DT+lead)

    def guide(self,route):
        change = np.clip(self.offset+self.turn*DT,-.095,.095)-self.offset
        self.offset += change
        result = route.clone()
        result[:,1] = (route[:,1]+float(change/DT)*torch.linspace(1.,0.,len(route))).clamp(-820/440,820/440)
        return result
