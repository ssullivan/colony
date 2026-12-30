"""A stable arc plus rate drift hypotheses for long gaps."""
import math
import numpy as np
from .outer_memory import AngularTrack
from .policy import DT
from .adaptation import TIME


class DriftTrack(AngularTrack):
    def hypotheses(self,future):
        age=(self.tick-self.last)*DT+future
        # A possible rate change has had roughly half the gap to accumulate.
        weight=.50*(1-math.exp(-max(0.,age-1.)/6.))
        change=min(math.pi,.5*age*self.rate)
        return ((1-weight,0.),(.5*weight,change),(.5*weight,-change))

    def sigma(self,future=0.):
        if self.rate is None or self.rate>.72:
            return super().sigma(future)
        drift=sum(w*d*d for w,d in self.hypotheses(future))
        return math.sqrt(super().sigma(future)**2+drift)

    def advance(self,normal):
        forecast=super().advance(normal)
        if self.rate is None or self.rate>.72:
            return forecast
        age=(self.tick-self.last)*DT
        if normal is not None and age>.25 and normal[0]<-.62:
            observed=math.atan2(normal[1:]@self.axis,-normal[0])
            innovation=math.remainder(observed-self.angle-age*self.rate,math.tau)
            if abs(innovation)>.4:
                self.prior=None
                self.confidence=0.
                return None
        # Retain the stable component even if the drift components disagree.
        base=super().sigma(1.)
        self.confidence=math.exp(-.5*(base/.65)**2-.5*min(self.rejected,8))*self.hypotheses(1.)[0][0]
        if len(self.samples)==2:
            self.confidence=min(.35,self.confidence)
        if self.confidence<.02:
            return None
        angle=self.angle+(age+TIME)*self.rate
        return np.array([sum(w*math.cos(a+d) for w,d in self.hypotheses(t))
                         for a,t in zip(angle,TIME)])
