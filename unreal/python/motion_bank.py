"""Causal motion hypotheses in the two transverse coordinates, metres and seconds."""
from collections import deque
import numpy as np


class MotionBank:
    names = ('still','velocity','acceleration','turn')

    def __init__(self):
        self.history = deque(maxlen=24)
        self.cost = np.zeros(4)
        self.p = self.v = self.a = np.zeros(2)
        self.omega = 0.

    def candidates(self,h):
        if not self.history or not 0<=h<=1.:
            raise ValueError('Need an observation and a horizon up to one second')
        linear = self.p+h*self.v
        turn = linear
        w = self.omega
        if abs(w)>1.e-5:
            perp = np.array([-self.v[1],self.v[0]])
            turn = self.p+(np.sin(w*h)*self.v+(1.-np.cos(w*h))*perp)/w
        return np.stack((self.p,linear,linear+.5*h*h*self.a,turn))

    @property
    def weights(self):
        w = np.exp(-self.cost)
        return w/w.sum()

    def predict(self,h):
        return self.weights@self.candidates(h)

    def update(self,t,point):
        point = np.asarray(point,dtype=float)
        if point.shape!=(2,) or not np.isfinite(point).all() or not np.isfinite(t):
            raise ValueError('Expected finite time and position')
        if self.history:
            gap = t-self.history[-1][0]
            if gap<=0:
                raise ValueError('Observations must advance in time')
            if gap>.75:
                self.history.clear()
                self.cost.fill(0.)
            else:
                errors = np.linalg.norm(self.candidates(gap)-point,axis=1)
                self.cost = .85*self.cost+np.minimum(errors/.08,4.)
        self.history.append((t,point.copy()))
        while t-self.history[0][0]>1.:
            self.history.popleft()
        dt = np.array([time-t for time,_ in self.history])
        y = np.stack([p for _,p in self.history])
        # Recency-weighted fit with regularization on velocity and acceleration.
        X = np.stack((np.ones_like(dt),dt,.5*dt**2),1)
        WX = np.exp(3.*dt[:,None])*X
        coef = np.linalg.solve(WX.T@X+np.diag([0.,.009,.008]),WX.T@y)
        self.p,self.v,self.a = coef
        self.v = np.clip(self.v,-1.6,1.6)
        self.a = np.clip(self.a,-2.,2.)
        cross = self.v[0]*self.a[1]-self.v[1]*self.a[0]
        self.omega = float(np.clip(cross/(self.v@self.v+.05),-2.,2.))
