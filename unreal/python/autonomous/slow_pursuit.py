"""Inertial fallback when disk tracking fails during a crossing."""
import math
import numpy as np
from .policy import DT


class CenterTrack:
    def __init__(self):
        self.center=None
        self.velocity=np.zeros(3)
        self.age=0.
        self.error=.05
        self.closest=self.miss=self.range=self.radial=None
        self.offset=None
        self.recovered=None
        self.active=False

    def observe(self,center,origin,velocity,rotation):
        self.recovered=None
        if self.center is not None:
            self.center+=self.velocity*DT
        if center is not None:
            if self.age:
                self.recovered=self.age
            if self.center is None or np.linalg.norm(center-self.center)>max(.3,3*self.error):
                self.center=center.copy()
                self.velocity.fill(0.)
                self.error=.05
            else:
                delta=center-self.center
                self.velocity=np.clip(self.velocity+.06*delta/DT,-.95,.95)
                self.center+=.50*delta
                self.error=.9*self.error+.1*np.linalg.norm(delta)
            self.age=0.
        elif self.center is not None:
            self.age+=DT
            self.velocity*=math.exp(-DT/1.1)
            self.error+=DT*(.09+.14*self.age)
        if self.center is None:
            return
        r=self.center-origin
        v=self.velocity-velocity
        self.range=float(np.linalg.norm(r))
        self.radial=float(r@v/max(.01,self.range))
        self.closest=float(np.clip(-r@v/max(.01,v@v),0.,3.))
        self.miss=float(np.linalg.norm(r+self.closest*v))
        body=rotation.T@(r+min(.4,self.closest)*v)
        self.offset=np.arctan2(body[[2,1]],max(.25,body[0]))
        self.active=bool(.15<self.age<1.6 and self.range>.65 and body[0]>.25 and
                         (self.miss+2*self.error>.39 or self.radial>-.08))

    def steer(self,rates):
        if not self.active:
            return rates
        delta=np.clip(self.offset*1.2,-.18,.18)*math.exp(-self.error/.35)
        return rates+rates.new_tensor(delta)
