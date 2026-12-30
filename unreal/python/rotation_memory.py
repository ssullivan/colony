"""Causal tracking of a visible circular surface mark from binocular images."""
from collections import deque
import math
import numpy as np
from surface_aim import unit,extrapolate
from strategic import DT

# Angular extent of the requested painted cap. No spin axis, speed, phase or
# world position is provided. Work in the tangent frame of the observed disk.
HALF = np.pi/7
ANGLE = np.arange(24)*(2*np.pi/24)
SPOKES = np.stack((np.cos(ANGLE),np.sin(ANGLE)),1).astype('f')
GRID = np.mgrid[-8:9,-8:9].reshape(2,-1).T.astype('f')*.105
GRID = GRID[np.linalg.norm(GRID,axis=1)<.855]


def rings(uv):
    x,y = uv.T
    z = np.sqrt(np.maximum(0.,1.-x*x-y*y))
    centers = np.stack((x,y,z),1)
    a = np.stack((1.-x*x/(1+z),-x*y/(1+z),-x),1)
    b = np.stack((-x*y/(1+z),1.-y*y/(1+z),-y),1)
    tangent = SPOKES[None,:,0:1]*a[:,None]+SPOKES[None,:,1:2]*b[:,None]
    return np.stack([np.cos(ang)*centers[:,None]+np.sin(ang)*tangent
                     for ang in (HALF-.095,HALF+.095)]).astype('f')


RINGS = rings(GRID)
SHIFT = np.mgrid[-2:3,-2:3].reshape(2,-1).T.astype('f')*.035


def contrast(image,box,f,table):
    cx,cy,r = box
    k = r/math.hypot(f,r)
    scale = r*math.sqrt(1.-k*k)/(1.-k*table[...,2])
    u = np.rint(cx+scale*table[...,0]).astype(np.int32).clip(0,255)
    v = np.rint(cy-scale*table[...,1]).astype(np.int32).clip(0,255)
    raw = image[v,u].astype('f')
    visible = table[1,:,:,2]>k
    edge = raw[1]-raw[0]
    # Prefer closed contours over shadow gradients. Reject hidden spokes.
    return ((edge.clip(-25.,62.)+20.*(edge>25.))*visible).mean(1)


def mark(image,box,f):
    cx,cy,r = box
    if r<7. or r>100. or min(cx,cy,255-cx,255-cy)<r:
        return None
    score = contrast(image,box,f,RINGS)
    i = score.argmax()
    if score[i]<22.:
        return None
    uv = SHIFT+GRID[i]
    score = contrast(image,box,f,rings(uv))
    j = score.argmax()
    if score[j]<26.:
        return None
    weight = np.maximum(0.,score-score[j]+12.)**2
    x,y = (weight@uv)/sum(weight)
    forward = unit(np.array([f,cx-127.5,127.5-cy]))
    right = unit(np.cross([0.,0.,1.],forward))
    up = np.cross(forward,right)
    n = x*right+y*up-math.sqrt(max(0.,1.-x*x-y*y))*forward
    return n,float(score[j])


def binocular_mark(eyes,boxes,rig,pose,R):
    pair = []
    for eye,box,side in zip(eyes,boxes,(-1,1)):
        found = mark(eye,box,rig.focal)
        if found is None:
            return None
        n,q = found
        pair.append((R@rig.camera(pose,side).numpy()@n,q))
    agreement = float(pair[0][0]@pair[1][0])
    if agreement<.974:
        return None
    return unit(pair[0][0]+pair[1][0]),min(1.,min(pair[0][1],pair[1][1])/60.)*max(.1,1.-25*(1.-agreement))


class RotationMemory:
    """Fit signed rates about a visual axis. Keep phase aliases across gaps."""
    def __init__(self):
        self.samples = deque(maxlen=100)
        self.hypotheses = []
        self.sigma = .8
        self.rate_error = 1.
        self.last = None
        self.rejected = 0
        self.surprises = []

    def reset(self):
        self.__init__()

    def update(self,tick,normal,quality):
        if not np.isfinite(quality) or quality<.84 or not np.isfinite(normal).all():
            self.rejected += 1
            return False
        if self.last is not None and tick<=self.last:
            return False
        if self.last is not None and tick-self.last>175:
            self.reset()
        # A short burst of incompatible fixes can be a change of direction.
        # A single inconsistent centroid should not displace the whole arc.
        if self.hypotheses:
            estimate,uncertainty = self.predict(tick)
            if uncertainty<.5 and normal@estimate<math.cos(max(.33,3.*uncertainty)):
                self.surprises.append((tick,normal,quality))
                self.surprises = [x for x in self.surprises if tick-x[0]<=7]
                if len(self.surprises)<3:
                    self.rejected += 1
                    return False
                fresh = self.surprises[:-1]
                self.reset()
                self.samples.extend(fresh)
        self.surprises.clear()
        self.samples.append((tick,unit(normal),quality))
        self.last = tick
        while tick-self.samples[0][0]>175:
            self.samples.popleft()
        self.fit()
        return True

    def fit(self):
        self.hypotheses = []
        if len(self.samples)<4:
            return
        ticks,normals,confidence = zip(*self.samples)
        t = (np.asarray(ticks)-self.last)*DT
        if -t[0]<.19:
            return
        n = np.stack(normals)
        weight = np.asarray(confidence)
        # A rotating equatorial mark traces a great circle, in the IMU frame.
        _,s,basis = np.linalg.svd(weight[:,None]*n,full_matrices=False)
        if s[1]<.09:
            if -t[0]>.55 and np.linalg.norm(n-n.mean(0),axis=1).max()<.08:
                self.hypotheses = [(unit(n.mean(0)),np.zeros(3),1.)]
                self.sigma,self.rate_error = .06,.12
            return
        u,v = basis[:2]
        axis = np.cross(u,v)
        phase = np.arctan2(n@v,n@u)
        # Seed the unwrapping from short arcs and competing whole turns.
        dt = np.diff(t)
        near = dt<.55
        if near.sum()<2:
            return
        speed = np.median(np.arctan2(np.sin(np.diff(phase)),np.cos(np.diff(phase)))[near]/dt[near])
        seeds = np.array([speed])
        if dt.max()>.75:
            seeds = speed+np.arange(-5,6)*(2*np.pi/-t[0])
        a = np.stack([np.ones_like(t),t],axis=1)
        fits = []
        for initial in seeds:
            if abs(initial)>4.:
                continue
            pred = phase[-1]+initial*t
            w = weight.copy()
            for _ in range(3):
                target = phase+2*np.pi*np.rint((pred-phase)/(2*np.pi))
                coeff = np.linalg.solve((a.T*w)@a,(a.T*w)@target)
                pred = a@coeff
                w = weight*np.minimum(1.,.075/(abs(target-pred)+1.e-6))
            offset,rate = coeff
            if abs(rate)>3.9 or any(abs(rate-y[1])<.025 for y in fits):
                continue
            error = np.linalg.norm(n-np.cos(pred)[:,None]*u-np.sin(pred)[:,None]*v,axis=1)
            rms = math.sqrt(float(np.average(error.clip(0,.35)**2,weights=w)))
            if rms<.18:
                fits.append((rms,rate,offset))
        if not fits:
            return
        fits.sort()
        rms = fits[0][0]
        scale = max(.028,rms)
        mass = np.exp(-np.array([(x[0]**2-rms**2)*min(len(t),16)/(2*scale**2) for x in fits]))
        for (_,rate,offset),prob in zip(fits,mass/mass.sum()):
            if prob>.01:
                self.hypotheses.append((u*np.cos(offset)+v*np.sin(offset),axis*rate,float(prob)))
        self.sigma = max(.045,1.25*rms)
        self.rate_error = max(.025,scale/max(.08,np.linalg.norm(t-t.mean()))+.012)

    def predict(self,tick):
        if not self.hypotheses:
            return None,float('inf')
        age = (tick-self.last)*DT
        normal,omega,_ = self.hypotheses[0]
        direction = extrapolate(normal,omega,age)
        variance = self.sigma**2+(age*self.rate_error)**2+.025**2*abs(age)
        for n,w,p in self.hypotheses[1:]:
            variance += p*np.linalg.norm(extrapolate(n,w,age)-direction)**2
        return direction,math.sqrt(variance)

    def state(self,tick):
        if self.last is None:
            return None
        age = (tick-self.last)*DT
        if not self.hypotheses:
            if age>.25:
                return None
            return self.samples[-1][1],np.zeros(3),.35,.9
        n,sigma = self.predict(tick)
        if age>7.5 or sigma>.85:
            return None
        return n,self.hypotheses[0][1],sigma,self.rate_error
