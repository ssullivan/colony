"""Use repeated appearances of a painted face to disambiguate noisy short arcs."""
from collections import deque
import math
import numpy as np
from .outer_memory import AngularTrack
from .adaptation import TIME
from .policy import DT


class FaceTrack(AngularTrack):
    fast = False
    burst = False
    bridge = False
    sustained = False
    long_arc = False
    relock = False
    continuity = False

    def arcs(self,t,phi):
        gap = np.diff(t)
        # At 20 Hz the visible part of a fast turn can last only three
        # frames. Allow a shorter gap if the face jumps back across the eye.
        cuts = np.flatnonzero((gap>.45) | (self.fast & (gap>.24) & (abs(np.diff(phi))>.55)))+1
        if self.continuity:
            # A pair of short glimpses cannot establish a whole revolution.
            # Reconsider the gap as more of the return becomes visible.
            keep = []
            for i in cuts:
                before = np.flatnonzero((t>=t[i-1]-.8)&(t<=t[i-1]))
                after = np.flatnonzero((t>=t[i])&(t<=t[i]+.8))
                if t[i]-t[i-1]<=1.8:
                    ids = np.r_[before,after]
                    u = t[ids]-t[ids].mean()
                    slope = (u@phi[ids])/(u@u)
                    residual = phi[ids]-phi[ids].mean()-slope*u
                    if abs(slope)<.55 and np.max(abs(residual))<.19:
                        continue
                keep.append(i)
            cuts = keep
        if self.bridge:
            # A detector dropout on a slow traversal can split a single
            # visible face. Require both a sustained slow arc and a small
            # innovation across the gap before treating it as one pass.
            previous = 0
            keep = []
            for i in cuts:
                dt = t[i]-t[i-1]
                span = t[i-1]-t[previous]
                if span>=1. and dt<=.9:
                    slope = (phi[i-1]-phi[previous])/span
                    if abs(slope)<.65 and abs(phi[i]-phi[i-1]-dt*slope)<.3:
                        continue
                keep.append(i)
                previous = i
            cuts = keep
        return np.split(np.arange(len(t)),cuts)

    def __init__(self):
        super().__init__()
        self.history = deque(maxlen=400)

    def expect_neighbor(self):
        """Allow one adjacent sample after three regularly recurring glimpses."""
        if len(self.history)<3 or self.history[-1][0]!=self.tick:
            return False
        gaps = np.diff([r[0] for r in self.history])
        # Never chain weak sightings. Ignore the second frame of older pairs.
        if gaps[-1]<8:
            return False
        starts = np.r_[True,gaps>2]
        ticks = np.array([r[0] for r in self.history])[starts]
        if len(ticks)<3:
            return False
        a,b = np.diff(ticks[-3:])
        return 9<=a<=11 and 9<=b<=11 and abs(a-b)<=1

    def sparse_spin(self):
        """Check short arcs and isolated sightings for a missed fast rotation."""
        if len(self.history)<7 or (self.rate or 0.)>4.:
            return None
        data = np.asarray(self.history)
        t = (data[:,0]-self.tick)*DT
        if t[-1]-t[0]<1.5 or -t[-1]>3.:
            return None
        xy = data[:,2:]
        axis = np.linalg.eigh(xy.T@xy)[1][:,-1]
        phi = np.arctan2(xy@axis,-data[:,1])
        close = np.diff(t)<=2*DT+1.e-6
        slopes = np.diff(phi)[close]/np.diff(t)[close]
        if len(slopes)<3:
            return None
        speed = np.median(slopes)
        if abs(speed)<5. or np.sum(np.abs(slopes-speed)<3.)<3:
            return None
        if speed<0:
            axis,phi,speed = -axis,-phi,-speed
        # Look for a phase shared across returns. An isolated false detection
        # on the far side should not outweigh several consistent passes.
        rates = np.linspace(0.,12.,1201)
        phase = phi-rates[:,None]*t
        offset = np.angle(np.exp(1j*phase).mean(axis=1))
        err = np.abs(np.angle(np.exp(1j*(phase-offset[:,None]))))
        score = np.minimum(err,.4).mean(axis=1)+.01*abs(rates-speed)
        best = score.argmin()
        good = err[best]<.20
        if (not 4.<rates[best]<9.5 or good.mean()<.8 or
                np.ptp(t[good])<1.5 or abs(rates[best]-speed)>2.5):
            return None
        return axis,float(offset[best]),float(rates[best])

    def advance(self, normal):
        self.tick += 1
        if normal is not None and normal[0]<-.62 and np.isfinite(normal).all():
            self.history.append((self.tick,*normal))
            if len(self.history)>=4:
                self.update()
        if self.rate is None:
            return None
        theta = self.angle + self.rate*(self.tick-self.last)*DT
        self.phase = np.array([math.cos(theta),math.sin(theta)])
        self.confidence = math.exp(-.5*(self.sigma(1.)/.65)**2)
        return np.cos(theta+self.rate*TIME) if self.confidence>.02 else None

    def update(self):
        data = np.asarray(self.history)
        t = (data[:,0]-self.tick)*DT
        # The sign of a principal axis is arbitrary. Within each visible
        # arc the slope of the transverse displacement resolves that sign.
        xy = data[:,2:]
        axis = np.linalg.eigh(xy.T@xy)[1][:,-1]
        phi = np.arctan2(xy@axis,-data[:,1])
        groups = self.arcs(t,phi)
        # A few spurious face estimates on the back of a rotating object
        # can halve the inferred period. Compare duration to actual visible
        # passes so rapid spins can still use short arcs.
        minimum = max(2,max(map(len,groups))*.12) if self.sustained else 2
        groups = [g for g in groups if len(g)>=minimum]
        if self.long_arc and self.sustained:
            # On a slow face, a brief false sighting halfway between two
            # long passes can invent a second revolution. Require comparable
            # spans once a well sampled traversal has established the scale.
            strong = [g for g in groups if len(g)>=25 and np.ptp(t[g])>=1.5 and np.ptp(phi[g])>=.35]
            if strong:
                groups = strong
                if self.relock and self.rate and strong[-1][-1]!=len(t)-1:
                    # A partial return can confirm a full turn before another
                    # long arc is visible. Do not accept a half-turn outlier.
                    tail = np.split(np.arange(len(t)),np.flatnonzero(np.diff(t)>.45)+1)[-1]
                    elapsed = (data[tail,0]-self.last)*DT
                    measured = np.arctan2(xy[tail]@self.axis,-data[tail,1])
                    error = np.angle(np.exp(1j*(measured-self.angle-self.rate*elapsed)))
                    if (len(tail)>=4 and tail[0]>strong[-1][-1] and
                            np.max(np.abs(error))<.45 and t[tail[0]]-t[strong[-1][-1]]>2.):
                        groups = strong+[tail]
                good = xy[np.concatenate(groups)]
                axis = np.linalg.eigh(good.T@good)[1][:,-1]
                phi = np.arctan2(xy@axis,-data[:,1])
        if not groups or groups[-1][-1]!=len(t)-1 or sum(map(len,groups))<4:
            return
        centered = np.concatenate([t[g]-t[g].mean() for g in groups])
        idx = np.concatenate(groups)
        t,phi = t[idx],phi[idx]
        if centered@phi<0:
            axis,phi = -axis,-phi
        if len(groups)==1 and np.ptp(phi)<.26:
            return
        # A face points toward the eye once per revolution. Test alternate
        # turn counts as well, since a whole pass can be lost to occlusion.
        if len(groups)>1:
            period = np.median(np.diff([data[g,0].mean()*DT for g in groups]))
            minimum_period = .42 if self.fast else .65
            period = max(period,minimum_period)
            # Score nearby periods too. A partial appearance shifts the
            # measured midpoint, especially in the first and last arcs.
            turns = np.arange(1, min(8,int(period/minimum_period))+1)
            candidates = (turns[:,None]*math.tau/period *
                          np.linspace(.84,1.16,33)).flatten()
            residual = phi[None,:]-candidates[:,None]*t
            score = abs(np.exp(1j*residual).mean(axis=1))-.015*np.repeat(turns,33)
            rate = candidates[score.argmax()]
            offset = np.angle(np.exp(1j*(phi-rate*t)).mean())
            phi += math.tau*np.rint((rate*t+offset-phi)/math.tau)
        design = np.column_stack([np.ones_like(t),t])
        weights = np.ones_like(t)
        for _ in range(4):
            w = design.T*weights
            cov = np.linalg.inv(w@design)
            angle,rate = cov@w@phi
            error = phi-angle-rate*t
            weights = .10/np.maximum(.10,abs(error))
        rms = math.sqrt(np.average(error**2,weights=weights))
        limit = 14.5 if self.fast else 9.5
        if self.fast and self.burst and rate>=13.5:
            # A fast return can alias a slower rotation with missed glimpses.
            # Require agreement between motion within passes and across passes.
            gaps = np.diff(t)
            adjacent = gaps<1.5*DT
            slopes = np.diff(phi)[adjacent]/gaps[adjacent]
            if (len(groups)<3 or np.ptp(t)<.65 or np.sum(abs(slopes-rate)<4.)<3
                    or abs(np.median(slopes)-rate)>3. or rms>.15):
                return
            limit = 17.
        if not .15<rate<limit or rms>.22 or abs(error[-1])>.38:
            return
        self.angle,self.rate,self.axis = float(angle),float(rate),axis
        self.cov = cov*max(.065,rms)**2 + np.diag([.04**2,(.008*rate)**2])
        self.last = self.tick
