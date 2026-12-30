"""Sensor-only motion hypotheses and periodic contact scheduling. SI units."""
from collections import deque

import numpy as np


class Movement:
    modes = ('steady','accelerating','braking','turning')

    def __init__(self):
        self.prob = np.full(4,.25)
        self.history = deque(maxlen=24)
        self.position = self.velocity = np.zeros(3)
        self.variance = np.ones(3)
        self.accel = self.omega = 0.
        self.last = None

    def paths(self,horizons):
        h = np.asarray(horizons,dtype=float).reshape(-1,1)
        v = self.velocity
        speed = np.linalg.norm(v)
        axis = v/max(speed,.01)
        a = self.accel
        stop = np.minimum(h,speed/max(a,.01))
        straight = h*v
        turn = straight.copy()
        if abs(self.omega)>.001:
            w = self.omega
            turn[:,1:] = (np.sin(h*w)*v[1:]+(1-np.cos(h*w))*np.array([-v[2],v[1]]))/w
        return self.position+np.stack((straight,straight+.5*h*h*a*axis,
                                       stop*v-.5*stop*stop*a*axis,turn))

    def update(self,t,point,sigma):
        p = np.asarray(point,float)
        if not np.isfinite(p).all() or np.any(np.asarray(sigma)<=0):
            raise ValueError('Invalid stereo estimate')
        if self.last is not None:
            dt = t-self.last
            if dt<=0:
                raise ValueError('Expected newer observations')
            if dt>.8:
                self.history.clear()
                self.prob.fill(.25)
            else:
                pred = self.paths([dt])[:,0]
                var = self.variance+np.square(sigma)+(.035+dt*.45)**2
                errors = ((pred-p)**2/var).sum(1)
                if errors.min()>22 and dt<.35:
                    return False
                likelihood = np.exp(-.5*(errors-errors.min()))
                weights = (.90*self.prob+.025)*likelihood
                self.prob = weights/weights.sum()
        self.history.append((t,p,np.asarray(sigma)))
        self.last = t
        while t-self.history[0][0]>.85:
            self.history.popleft()
        times = np.array([a-t for a,_,_ in self.history])
        samples = np.array([q for _,q,_ in self.history])
        noise = np.array([s for _,_,s in self.history])
        X = np.stack((np.ones_like(times),times,.5*times**2),1)
        weights = np.exp(2.*times[:,None])/np.maximum(.04,noise)**2
        def fit(w):
            wx = X.T[None,:,:]*w.T[:,None,:]
            return np.linalg.solve(wx@X+np.diag([0.,1.,1.8]),(wx@samples.T[:,:,None]))[:,:,0].T
        coef = fit(weights)
        residual = samples-X@coef
        coef = fit(weights/np.maximum(1.,abs(residual)/(.05+noise)))
        self.position = coef[0]
        self.velocity = np.clip(coef[1],-1.7,1.7)
        self.variance = 1/weights.sum(0)+(residual**2*weights).sum(0)/weights.sum(0)
        v = self.velocity
        a = coef[2]
        speed = np.linalg.norm(v)
        along = float(a@v/max(speed,.05))
        self.accel = float(np.clip(abs(along),0,1.8))
        self.omega = float(np.clip((v[1]*a[2]-v[2]*a[1])/(v[1:]@v[1:]+.03),-2.,2.))
        evidence = np.array([.3,max(along,0.),max(-along,0.),abs(self.omega)*speed])
        self.prob *= .75+np.minimum(evidence,1.5)
        self.prob /= self.prob.sum()
        return True

    def describe(self,t):
        age = t-self.last
        speed = np.linalg.norm(self.velocity)
        span = max(.05,self.last-self.history[0][0])
        var = self.variance+(.35*age)**2
        direction = self.velocity/speed if speed>np.sqrt(var.sum())/span else None
        return dict(position=self.position.tolist(),velocity=self.velocity.tolist(),speed=float(speed),
                    direction=None if direction is None else direction.tolist(),
                    variance=var.tolist(),age=age,prob=self.prob.tolist(),
                    futures=self.paths(age+np.array([.1,.3,.6,1.2])).tolist())


class Pulse:
    def __init__(self):
        self.samples = deque(maxlen=110)
        self.period = None
        self.quality = 0.
        self.cycles = np.linspace(1.5,4.5,121)

    def observe(self,t,radius,confidence):
        if not .10<radius<.60:
            return
        self.samples.append((t,radius,confidence))
        while t-self.samples[0][0]>5.5:
            self.samples.popleft()
        if len(self.samples)<10 or t-self.samples[0][0]<.85:
            return
        times,y,w = np.asarray(self.samples).T
        angle = 2*np.pi*times[None,:]/self.cycles[:,None]
        X = np.stack((np.ones_like(angle),np.sin(angle),np.cos(angle)),2)
        wx = X.transpose(0,2,1)*w
        coef = np.linalg.solve(wx@X+np.eye(3)*.001,(wx@y)[...,None])[...,0]
        residual = (X@coef[...,None])[...,0]-y
        mse = (np.minimum(residual**2,.0064)*w).sum(1)/w.sum()
        amp = np.linalg.norm(coef[:,1:],axis=1)
        j = np.argmin(mse+.5*np.maximum(amp-.18,0.)**2)
        if amp[j]<.032:
            self.quality = 0.
            return
        self.period = float(self.cycles[j])
        self.center = float(coef[j,0])
        self.amplitude = float(amp[j])
        self.phase = float(np.arctan2(coef[j,2],coef[j,1]))
        self.quality = float(np.clip(1-np.sqrt(mse[j])/amp[j],0.,1.)*min(1.,np.ptp(times)/self.period))

    def windows(self,t,size):
        if self.period is None or self.quality<.22 or t-self.samples[-1][0]>.85:
            return []
        offset = .75 if size=='minimum' else 0.
        stride = self.period if size=='minimum' else self.period/2
        delay = ((offset-self.phase/(2*np.pi))*self.period-t)%stride
        return [delay,delay+stride]
