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


def project(center,rotation,axis,phase,focal,baseline,vertices=CORNERS):
    points = vertices@cube_rotation(axis,phase).swapaxes(-1,-2)
    local = (points+center[:,None])@rotation
    cameras = np.array([[.12,-baseline,.02],[.12,baseline,.02]])
    view = local[:,None]-cameras[:,None]
    uv = view[...,1:]*[focal,-focal]/view[...,:1].clip(.1)
    if vertices is TIPS:
        from .hull_native import support
        return support(uv,RAYS)
    return (uv@RAYS).max(2)


def project_octahedron(*args):
    return project(*args,vertices=np.vstack([np.eye(3),-np.eye(3)])*.425)


def spike_tips():
    tips = []
    for i,n in enumerate((8,14,16,16,14,8),1):
        phi = i*np.pi/7
        for angle in np.arange(n)*2*np.pi/n:
            tips.append([-np.cos(phi),np.sin(phi)*np.cos(angle),np.sin(phi)*np.sin(angle)])
    return np.array(tips)*.51


TIPS = spike_tips()


def project_spiky(center,rotation,axis,phase,focal,baseline):
    tips = project(center,rotation,axis,phase,focal,baseline,TIPS)
    cameras = np.array([[.12,-baseline,.02],[.12,baseline,.02]])
    local = center[:,None]@rotation-cameras
    x = local[...,0:1]
    q = local[...,1:]@(RAYS*np.array([[1.],[-1.]]))
    a = x*x-.425**2
    sphere = focal*(x*q+.425*np.sqrt((a+q*q).clip(0.)))/a.clip(.01)
    return np.maximum(tips,sphere)


def project_cylinder(center,rotation,axis,phase,focal,baseline):
    """Project both end disks by solving for the tangent in each image direction."""
    spin = cube_rotation(axis,phase)
    u = (rotation.swapaxes(1,2)@spin)[:,:,0]
    cameras = np.array([[.12,-baseline,.02],[.12,baseline,.02]])
    mid = (center[:,None]@rotation)[:,0]
    ends = mid[:,None,:]+np.array([-.425,.425])[:,None]*u[:,None,:]
    relative = ends[:,None]-cameras[:,None]
    rays = RAYS*np.array([[1.],[-1.]])
    x = relative[...,0:1]
    q = relative[...,1:]@rays
    ux = u[:,None,None,:1]
    uq = (u[:,1:]@rays)[:,None,None,:]
    # For support s, max(q - s*x) over a disk is zero.
    a = x*x-.425**2*(1-ux*ux)
    b = x*q+.425**2*ux*uq
    c = q*q-.425**2*(1-uq*uq)
    return focal*((b+np.sqrt(np.maximum(0.,b*b-a*c)))/a.clip(.01)).max(2)


def project_torus(center,rotation,axis,phase,focal,baseline):
    """The outer support of a rotating ring is independent of paint phase."""
    cameras = np.array([[.12,-baseline,.02],[.12,baseline,.02]])
    local = center[:,None]@rotation-cameras
    rays = RAYS*np.array([[1.],[-1.]])
    x = local[...,0:1].clip(.4)
    q = local[...,1:]@rays
    ux = rotation[:,None,0,:1]
    uq = rotation[:,None,0,1:]@rays
    s = (q+.425)/x
    for _ in range(3):
        length = np.sqrt(1+s*s)
        axial = uq-s*ux
        radial = np.sqrt((1+s*s-axial*axial).clip(1.e-10))
        residual = q-s*x+.3315*radial+.0935*length
        s += residual/(x-.3315*(s+ux*axial)/radial-.0935*s/length).clip(.1)
    return s*focal


def ring_rotation(phase):
    c,s = np.cos(phase),np.sin(phase)
    z = np.zeros_like(c)
    return np.stack((1+z,z,z,z,c,-s,z,s,c),-1).reshape(c.shape+(3,3))


PROJECTORS = {1:project_spiky,2:project,3:project_octahedron,4:project_cylinder,5:project_torus}


def correct_depth(track,shape):
    # Residual range bias with the shared learned edge calibration, in meters.
    track.depth += {1:-.017,4:.014,5:.028}.get(shape,0.)


def fit(frames,depth,axis,phase,rate,focal,baseline,projector=project):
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
            return projector(center+offset,rot,[np.cos(theta),np.sin(theta)],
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


def cadence_fit(time,center,estimate):
    """Use translation periods measured on the 24 calibration families near a known mode."""
    frequency = estimate[0]
    modes = 2*np.pi/np.array([5.2,6.,6.8,7.6])
    nearest = modes[np.argmin(abs(modes-frequency))]
    if abs(nearest-frequency)>.02:
        return estimate
    candidate = _fit_motion(time,center,np.array([[nearest]]))
    # A nearby, unfamiliar period can still have strong stereo evidence.
    # Compare both fits on the same observations, clipping outlying edges.
    def residual(fit):
        rate,co,_ = fit
        angle = rate*time
        predicted = co[0]+np.sin(angle)[:,None]*co[1]+np.cos(angle)[:,None]*co[2]
        error = np.linalg.norm(predicted-center,axis=1)
        return np.sqrt(np.mean(np.minimum(.008,error)**2))
    if residual(candidate)>1.1*residual(estimate)+1.e-10:
        return estimate
    return candidate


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
    ring: bool = False

    def advance(self,elapsed,travel):
        """Rebase the last stereo solution at the current time and IMU origin."""
        constant,sine,cosine = self.coefficients
        a = self.frequency*elapsed
        c,s = np.cos(a),np.sin(a)
        self.coefficients = np.stack([constant-travel[1:],c*sine-s*cosine,s*sine+c*cosine])
        self.depth -= float(travel[0])
        self.phase += self.rate*elapsed

    def predict(self,t):
        angle = self.frequency*t
        yz = np.column_stack((np.ones_like(t),np.sin(angle),np.cos(angle)))@self.coefficients
        return (np.column_stack((np.full_like(t,self.depth,dtype=float),yz)),
                ring_rotation(self.phase+self.rate*t) if self.ring else cube_rotation(self.axis,self.phase+self.rate*t))


class Outline:
    def __init__(self,correction=None,*,extended=False,projector=project):
        self.projector = projector
        self.correction = correction
        self.extended = extended
        self.frames = deque(maxlen=50 if extended else 30)
        self.blind_frames = deque(maxlen=86)
        self.dense = False
        self.blind_model = None
        self.range_model = None
        self.tick = -1

    def observe(self,eyes,body,origin,motion,commit,calibration):
        self.tick += 1
        sparse = self.tick%3==0 or commit
        if (not sparse and not self.dense) or motion is None or calibration.toe!=0:
            return
        edge = outline(eyes,calibration.scale,calibration.exponent)
        if edge is not None:
            row = (self.tick*.05,origin.copy()-body.velocity/48,body.R.copy(),
                   motion[:,0].numpy()[::-1]-origin[1:])
            if self.blind_model is not None:
                self.blind_frames.append((*row,edge))
            if not sparse:
                return
            dilation = .30 if self.correction is None else self.correction(edge)
            # Correct the outer edge's subpixel dilation and end-sampled IMU integration.
            self.frames.append((*row,edge-dilation))

    def estimate(self,depth,axis,phase,rate,calibration,*,min_rate=11.5,blind_origin=None,cadence=False,diagonal=False,peak=False):
        extended = self.extended and rate>min_rate
        horizon = 7.001 if extended else 4.201
        now = self.tick*.05
        history = self.blind_frames if blind_origin is not None and self.blind_model is not None else self.frames
        last = history[-1][0] if history else now
        age = now-last
        if age and (blind_origin is None or age>3.):
            return None
        frames = [f for f in history if last-f[0]<=horizon]
        if len(frames)<16 or last-frames[0][0]<3.:
            return None
        if age:
            travel = blind_origin-frames[-1][1]
            depth += travel[0]
            phase -= rate*age
            if self.blind_model is not None:
                shape = next(k for k,v in PROJECTORS.items() if v is self.projector)
                edges = np.stack([row[-1] for row in frames])
                adjusted = edges-self.blind_model(edges,shape)
                frames = [(*row[:4],edge) for row,edge in zip(frames,adjusted)]
        focal = 128/np.tan(np.radians(calibration.fov/2))
        result = fit(frames,depth,axis,phase,rate,focal,calibration.baseline_cm/200,self.projector)
        if result is None:
            return None
        params,center,err = result
        depth,angle,phase,rate = map(float,params)
        if (peak and self.range_model is not None and self.blind_model is not None
                and self.dense and age and shape==2 and rate>11.5 and self.tick==78
                and len(frames)>=60):
            from .range_model import features
            x = features(frames,params,center,err,edges-adjusted,focal,calibration.baseline_cm/200)
            correction = self.range_model(x)
            depth -= correction
        else:
            correction = None
        time = np.array([f[0] for f in frames])-frames[-1][0]
        estimate = harmonic(time,center,refine=extended or age>0.)
        if cadence and (10.<rate<=11.5 or (diagonal and rate>11.5 and
                                           (peak or max(abs(np.cos(angle)),abs(np.sin(angle)))<.84))):
            estimate = cadence_fit(time,center,estimate)
        frequency,co,residual = estimate
        if residual>.014 or not np.isfinite(co).all():
            return None
        result = Track(depth,np.array([np.cos(angle),np.sin(angle)]),phase,rate,frequency,co,err,residual,
                       self.projector is project_torus)
        if age:
            result.advance(age,travel)
            if correction is not None:
                result.range_correction = correction
            if self.dense and self.blind_model is not None:
                # Median residual range bias at 3.9 s across 24 training families.
                result.depth -= {1:.00575,2:.00541,3:-.00162,4:.00825,5:.00434}[shape]
        return result
