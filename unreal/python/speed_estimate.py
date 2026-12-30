"""Sensor-only online identification of forward resistance and usable speed."""
from collections import deque
import math
import numpy as np
import torch
from body import DT
from course_hold import InertialTrack


def terminal(scale,current):
    # Positive equilibrium of thrust minus hull drag, in ground coordinates.
    return current+(math.sqrt(.55**2+4*.7*2.1/scale)-.55)/1.4


def resistance(speed):
    return speed*(.55+.7*abs(speed))


class SpeedEstimate:
    """Short-window system identification. No target, seed or water setting."""
    flows = np.linspace(-.09,.09,37)[:,None]

    def __init__(self,body):
        self.track = InertialTrack()
        self.body = body
        self.samples = deque(maxlen=24)
        self.tick = 0
        self.motor = None
        self.scale,self.current = 1.,0.
        self.top = terminal(1.,0.)
        self.nominal = self.limit = self.sustainable()
        self.updated = 0

    @torch.no_grad()
    def sustainable(self):
        # Find where the speed loop at the maximum cruise request just
        # supplies the equilibrium motor position. Never exceed full thrust.
        v = torch.linspace(.3,self.top,96)
        needed = resistance(v-self.current)*self.scale/2.1
        drive = self.body.swim(torch.stack((v,torch.full_like(v,1.6),needed),1)).flatten()
        surplus = drive-needed
        below = surplus<0
        if not bool(below.any()):
            return self.top
        i = int(below.to(torch.int32).argmax())
        if i==0:
            return float(v[0])
        return float(v[i-1]+(v[i]-v[i-1])*surplus[i-1]/(surplus[i-1]-surplus[i]).clamp_min(1.e-6))

    def observe(self,sensors):
        old = self.track.velocity.copy()
        self.track.update(sensors)
        axis = self.track.R[:,0]
        mid = .5*float((old+self.track.velocity)@axis)
        accel = float((self.track.velocity-old)@axis)/DT
        motor = float(sensors[11])
        prior,self.motor = self.motor,motor
        self.tick += 1
        # The hull samples motor positions at the ends of physics substeps.
        # Skip violent rotations, impacts, low flow and reverse. Full-throttle
        # acceleration, ordinary cruise and passive drag all carry information.
        if (prior is None or mid<.22 or abs(accel)>3.8 or
                np.linalg.norm(self.track.gyro)>.6):
            return
        force = 2.1*(.37*prior+.63*motor)-.9*accel
        if not .25*resistance(mid+.09)<force<3.*resistance(mid+.09):
            return
        self.samples.append((self.tick,mid,force))
        if len(self.samples)<5:
            return
        time,v,y = np.asarray(self.samples).T
        # Four consecutive, large, same-sign force errors indicate that the
        # previous regime no longer explains the measured acceleration.
        # One impulse or a gap in observations cannot trigger a reset.
        if self.updated and len(time)>5 and time[-1]-time[-4]==3:
            delta = y[-4:]-self.scale*resistance(v[-4:]-self.current)
            if np.min(delta)>.2 or np.max(delta)<-.2:
                while len(self.samples)>4:
                    self.samples.popleft()
                return
        weight = np.exp((time-self.tick)/10.)
        if weight.sum()<3.5:
            return
        # Fit a small along-course flow nuisance term rather than assuming
        # all observed ground motion is relative to the water. A weak prior
        # regularizes the fit when cruise speed barely changes.
        x = resistance(v-self.flows)
        scale = ((x*(y*weight)).sum(1)/((x*x)@weight)).clip(.45,2.8)
        residual = x*scale[:,None]-y
        score = np.minimum(residual**2,.12**2)@weight+.08*self.flows[:,0]**2
        best = int(np.argmin(score))
        if score[best]/weight.sum()>.08**2:
            return
        self.scale = float(scale[best])
        self.current = float(self.flows[best,0])
        self.top = terminal(self.scale,self.current)
        self.limit = self.sustainable()
        self.updated = self.tick

    def travel(self,eta,distance):
        # The frozen arrival network includes nominal acceleration and turns.
        # Adjust only the cruise portion, avoiding a second launch penalty.
        cruise = np.maximum(0.,distance-.5)
        return np.maximum(.05,eta+cruise*(1/self.limit-1/self.nominal))

    def stats(self):
        return dict(scale=self.scale,current_mps=self.current,full_mps=self.top,
                    cruise_mps=self.limit,nominal_mps=self.nominal,
                    age=self.tick-self.updated if self.updated else None)
