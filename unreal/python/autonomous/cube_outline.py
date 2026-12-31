"""Fit a constant spin and shared depth to successive stereo silhouettes."""
from collections import deque
from dataclasses import dataclass
import numpy as np

from .hull_rollout import cube_rotation


CORNERS = np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)])*.425
ANGLES = np.arange(32)*np.pi/16
RAYS = np.array([np.cos(ANGLES),np.sin(ANGLES)])


def outline(pair,scale=.25,exponent=3.):
    """Outer contrast transitions along rows and columns in rectilinear pixels."""
    edges = []
    for trans in (False,True):
        a = pair.transpose(0,2,1) if trans else pair
        gradient = np.abs(np.diff(a.astype(np.int16),axis=2))
        for sign in (1,-1):
            mask = gradient[:,:,::sign]>3
            eye,y = np.nonzero(mask.any(2))
            x = mask.argmax(2)[eye,y]+.5
            if sign<0:
                x = 255-x
            edges.append(np.array([eye,x,y] if not trans else [eye,y,x]).T)
    points = np.vstack(edges)
    v = (points[:,1:]-127.5)/128
    xy = v*(scale+(1.-scale)*np.max(abs(v),1,keepdims=True)**(exponent-1))*128
    result = []
    for eye in range(2):
        p = xy[points[:,0]==eye]
        if len(p)<80:
            return None
        result.append((p@RAYS).max(0))
    return np.stack(result)


def project(center,rotation,axis,phase,focal,baseline):
    points = CORNERS@cube_rotation(axis,phase).swapaxes(-1,-2)
    local = (points+center[:,None])@rotation
    cameras = np.array([[.12,-baseline,.02],[.12,baseline,.02]])
    view = local[:,None]-cameras[:,None]
    uv = view[...,1:]*[focal,-focal]/view[...,:1].clip(.1)
    return (uv@RAYS).max(2)


def fit(frames,depth,axis,phase,rate,focal,baseline):
    """Solve for range, spin angle, spin rate and tangent, plus per-frame YZ."""
    time,origin,rot,yz,obs = map(np.stack,zip(*frames))
    n = len(time)
    time = time-time[-1]
    center = np.column_stack([depth+origin[-1,0]-origin[:,0],yz])
    azimuth = np.arctan2(axis[1],axis[0])
    param = np.array([depth,azimuth,phase,rate])
    initial = param.copy()
    for iteration in range(6):
        center[:,0] = param[0]+origin[-1,0]-origin[:,0]
        def render(offset=0.,angle=0.,turn=0.):
            theta = param[1]+angle
            return project(center+offset,rot,[np.cos(theta),np.sin(theta)],
                           param[2]+turn+time*param[3],focal,baseline).reshape(n,-1)
        base = render()
        epsilon = .0002
        jac = [(render(v)-base)/epsilon for v in np.eye(3)*epsilon]
        spin = (render(turn=epsilon)-base)/epsilon
        tilt = (render(angle=epsilon)-base)/epsilon
        shared = np.stack((jac[0],tilt,spin,spin*time[:,None]),axis=2)
        per = np.stack(jac[1:],axis=2)
        residual = obs.reshape(n,-1)-base
        weight = 1./(1.+(residual/max(.7,4.*.6**iteration))**2)
        # Eliminate the two transverse coordinates for each exposure.
        a = per.transpose(0,2,1)*weight[:,None]
        b = shared.transpose(0,2,1)*weight[:,None]
        local = np.linalg.inv(a@per+np.eye(2)*.1)@a
        reduced = b-(b@per)@local
        mat = (reduced@shared).sum(0)
        rhs = (reduced@residual[...,None]).sum(0)[:,0]
        step = np.linalg.solve(mat+np.diag([20.,20.,20.,30.]),rhs)
        step = step.clip(-.08,.08)
        param += step
        change = local@(residual-shared@step)[...,None]
        center[:,1:] += np.clip(change[:,:,0],-.12,.12)
    err = float(np.median(abs(residual)))
    if not np.isfinite(err) or not np.isfinite(param).all():
        return None
    if err>1.2 or np.any(abs(param-initial)>[.2,.26,.35,.18]):
        return None
    return param,center[:,1:]+origin[:,1:]-origin[-1,1:],err


def harmonic(time,center,*,refine=False):
    """Fit a shared frequency to the observed YZ track, trimming bad edges."""
    omega = np.linspace(.62,1.45,90)[:,None]
    coarse = _fit_motion(time,center,omega)
    if not refine:
        return coarse
    step = float(omega[1,0]-omega[0,0])
    fine = coarse[0]+step*np.linspace(-1.,1.,21)[:,None]
    return _fit_motion(time,center,fine.clip(.62,1.45))


def _fit_motion(time,center,omega):
    angle = omega*time
    X = np.stack([np.ones_like(angle),np.sin(angle),np.cos(angle)],-1)
    co = np.linalg.pinv(X)@center
    for _ in range(3):
        residual = np.linalg.norm(X@co-center,axis=-1)
        weight = 1/(1+(residual/.008)**2)
        W = X.transpose(0,2,1)*weight[:,None]
        co = np.linalg.solve(W@X,W@center)
    residual = np.minimum(.025,np.linalg.norm(X@co-center,axis=-1))
    best = np.argmin(np.mean(residual**2,axis=1))
    return float(omega[best,0]),co[best],float(np.median(residual[best]))


@dataclass
class Track:
    depth: float
    axis: np.ndarray
    phase: float
    rate: float
    frequency: float
    coefficients: np.ndarray
    pixels: float
    residual: float

    def predict(self,t):
        angle = self.frequency*t
        yz = np.column_stack((np.ones_like(t),np.sin(angle),np.cos(angle)))@self.coefficients
        return (np.column_stack((np.full_like(t,self.depth,dtype=float),yz)),
                cube_rotation(self.axis,self.phase+self.rate*t))


class Outline:
    def __init__(self,correction=None,*,extended=False):
        self.correction = correction
        self.extended = extended
        self.frames = deque(maxlen=50 if extended else 30)
        self.tick = -1

    def observe(self,eyes,body,origin,motion,commit,calibration):
        self.tick += 1
        if (self.tick%3 and not commit) or motion is None or calibration.toe!=0:
            return
        edge = outline(eyes,calibration.scale,calibration.exponent)
        if edge is not None:
            dilation = .30 if self.correction is None else self.correction(edge)
            # Correct the outer edge's subpixel dilation and end-sampled IMU integration.
            self.frames.append((self.tick*.05,origin.copy()-body.velocity/48,body.R.copy(),
                                motion[:,0].numpy()[::-1]-origin[1:],edge-dilation))

    def estimate(self,depth,axis,phase,rate,calibration,*,min_rate=11.5):
        extended = self.extended and rate>min_rate
        horizon = 7.001 if extended else 4.201
        frames = [f for f in self.frames if self.tick*.05-f[0]<=horizon]
        if len(frames)<16 or frames[-1][0]!=self.tick*.05 or frames[-1][0]-frames[0][0]<3.:
            return None
        focal = 128/np.tan(np.radians(calibration.fov/2))
        result = fit(frames,depth,axis,phase,rate,focal,calibration.baseline_cm/200)
        if result is None:
            return None
        params,center,err = result
        depth,angle,phase,rate = map(float,params)
        time = np.array([f[0] for f in frames])-frames[-1][0]
        frequency,co,residual = harmonic(time,center,refine=extended)
        if residual>.014 or not np.isfinite(co).all():
            return None
        return Track(depth,np.array([np.cos(angle),np.sin(angle)]),phase,rate,frequency,co,err,residual)
