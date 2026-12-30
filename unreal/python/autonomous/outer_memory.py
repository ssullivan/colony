"""Signed angular estimates from optically measured unit normals in reset coordinates."""
from collections import deque
import math
import numpy as np
from .adaptation import TIME
from .general_control import PhaseMemory
from .policy import DT


class FixedMemory(PhaseMemory):
    """Fourteen-second cutoff ablation, same arc fit as the reference."""
    def advance(self,normal):
        super().advance(normal)
        age=(self.tick-self.last)*DT
        if self.rate is None or age>=14:
            self.confidence=0.
            return None
        self.confidence=math.exp(-.5*(self.noise*age)**2)*min(1.,(14-age)/1.5)
        return np.cos(math.atan2(self.phase[1],self.phase[0])+self.rate*TIME)


class AngularTrack:
    """Fit a signed great-circle arc and propagate its phase/rate covariance.

    Use one posterior per continuous glimpse. Overlapping fits within one
    glimpse never count as independent observations of the same samples.
    """
    def __init__(self,short=True,long=True):
        self.short,self.long=short,long
        self.samples=deque(maxlen=48)
        self.tick=self.last=-1
        self.axis=self.rate=self.prior=None
        self.phase=np.array([1.,0.])
        self.confidence=0.
        self.cov=np.eye(2)
        self.alternatives=[]
        self.rejected=0

    def fit(self):
        points=np.array(self.samples)
        t=(points[:,0]-self.tick)*DT
        normals=points[:,1:]
        if len(points)<(2 if self.short else 5):
            return
        centered=t-t.mean()
        slope=centered@normals[:,1:]/(centered@centered)
        length=np.linalg.norm(slope)
        if length<.15:
            return
        axis=slope/length
        y=np.arctan2(normals[:,1:]@axis,-normals[:,0])
        # At least two samples across the usable central chord, and
        # never unwrap more than half a revolution between sightings.
        limit=min(math.pi,math.acos(.83))/DT if self.short else 4.6
        slopes=np.diff(y)/np.diff(t)
        if len(t)>2:
            rough=np.median(slopes)
            intercept=np.median(y-rough*t)
            keep=np.abs(y-rough*t-intercept)<.075
            if keep.sum()>=3 and keep[-1]:
                y,t=y[keep],t[keep]
        centered=t-t.mean()
        span=centered@centered
        rate=float(centered@y/span)
        phase=float(y.mean()-rate*t.mean())
        rms=float(np.sqrt(np.mean((y-phase-rate*t)**2)))
        if (not .22<rate<limit or rms>.045 or np.ptp(y)<(.095 if self.short else .14)
                or (len(y)==2 and rate<2.6)):
            self.rejected+=1
            return
        if len(y)==2 and self.rate is not None:
            return
        var=max(.014,rms)**2
        cov=var*np.array([[1/len(y)+t.mean()**2/span,-t.mean()/span],
                          [-t.mean()/span,1/span]])
        cov+=np.diag([.018**2,(.018*rate)**2])
        self.alternatives=[]
        if self.prior is not None:
            old,old_angle,old_rate,old_cov,old_axis=self.prior
            dt=(self.tick-old)*DT
            # Compare alternate whole-turn counts. Reject an inconsistent
            # old rate when the new glimpse indicates a speed change.
            if old_axis@axis>.88 and dt>.2 and abs(old_rate-rate)<.18*rate:
                turns=round((old_angle+old_rate*dt-phase)/math.tau)
                for k in (turns-1,turns,turns+1):
                    candidate=(phase-old_angle+math.tau*k)/dt
                    if .22<candidate<limit:
                        cost=((candidate-rate)**2/(cov[1,1]+.0025)
                              +(candidate-old_rate)**2/(old_cov[1,1]+.0025))
                        self.alternatives.append((float(cost),candidate))
                self.alternatives.sort()
                if (self.alternatives and self.alternatives[0][0]<8
                        and (len(self.alternatives)==1 or self.alternatives[1][0]-self.alternatives[0][0]>5)):
                    rate=.8*self.alternatives[0][1]+.2*rate
                    cov[1,1]=max(.012**2,cov[1,1]*.2)
                    cov[0,1]=cov[1,0]=0.
        if self.rate is not None and len(y)<5 and abs(rate-self.rate)>.35*self.rate:
            self.rejected+=1
            return
        self.last=self.tick
        self.angle,self.axis,self.rate,self.cov=phase,axis,float(rate),cov
        self.rejected=0

    def sigma(self,future=0.):
        if self.rate is None:
            return math.inf
        t=(self.tick-self.last)*DT+future
        return math.sqrt(max(0.,self.cov[0,0]+2*t*self.cov[0,1]+t*t*self.cov[1,1]+.00008*t**3))

    def advance(self,normal):
        self.tick+=1
        if normal is not None and normal[0]<-.62 and np.isfinite(normal).all():
            if self.samples and self.tick-self.samples[-1][0]>3:
                if self.rate is not None:
                    self.prior=(self.last,self.angle,self.rate,self.cov,self.axis)
                self.samples.clear()
            self.samples.append((self.tick,*normal))
            self.fit()
        if self.rate is None:
            return None
        age=(self.tick-self.last)*DT
        theta=self.angle+age*self.rate
        self.phase=np.array([math.cos(theta),math.sin(theta)])
        self.confidence=math.exp(-.5*(self.sigma(1.)/.65)**2-.5*min(self.rejected,8))
        if len(self.samples)==2:
            self.confidence=min(.35,self.confidence)
        if not self.long:
            self.confidence*=min(1.,max(0.,(8-age)/1.5))
        if self.confidence<.02:
            self.confidence=0.
            return None
        return np.cos(theta+self.rate*TIME)


def normal_at(memory,seconds):
    theta=math.atan2(memory.phase[1],memory.phase[0])+memory.rate*seconds
    return np.r_[-math.cos(theta),memory.axis*math.sin(theta)]
