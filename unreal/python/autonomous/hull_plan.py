"""Rank short motor sequences by predicted first contact on a spinning cube."""
import numpy as np

from .hull_rollout import STEP, SUBSTEPS, rollout, first_contact, forecast, cube_rotation
from .landing import axes


class Approach:
    def __init__(self,rounds=1,outline=False):
        from .hull_native import Native,DLL
        self.backend = Native() if DLL.is_file() else None
        self.rounds = rounds
        self.outline = None
        if outline:
            from .cube_outline import Outline
            self.outline = Outline()
        self.fin = 0.
        self.sequence = None
        self.cursor = 0

    def request(self,pace,motion,sensors,previous,eyes=None,prediction=None):
        from .hull_rollout import RESPONSE
        self.fin += (1.-(1.-RESPONSE)**SUBSTEPS)*(previous-self.fin)
        if self.sequence is None:
            drive = pace.correction
            ready = (getattr(pace,'initial_shape',None)==2 and getattr(pace,'crossing',None) is not None
                     and bool(getattr(drive,'trace',None)) and drive.trace[-1].get('mode_sync')=='neural'
                     and (drive.memory.rate or 0.)>5.4)
            if self.outline is not None:
                self.outline.observe(eyes,motion.track,motion.origin,prediction,ready,pace.optics.calibration)
            if not ready:
                return None
            trace = drive.trace[-1]
            memory = drive.memory
            body = motion.track
            state = body.R,body.velocity,body.gyro,np.r_[sensors[11:15],self.fin],motion.origin
            phase = np.arctan2(memory.phase[1],memory.phase[0])
            track = None
            if self.outline is not None:
                depth = pace.gap+.425+.15*body.R[0,0]-.04
                track = self.outline.estimate(depth,memory.axis,phase,memory.rate,pace.optics.calibration)
            self.sequence,info = plan(state,pace.crossing[0].numpy(),pace.gap,memory.axis,
                phase,memory.rate,trace['phase_time'],backend=self.backend,rounds=self.rounds,track=track)
            if track is not None:
                info.update(outline_px=track.pixels,depth_m=track.depth,axis=track.axis.tolist(),
                            phase=track.phase,rate=track.rate,center_error=track.residual)
            info.update(native=self.backend is not None,rounds=self.rounds)
            trace['hull_plan'] = info
        if self.cursor>=len(self.sequence):
            return None
        command = self.sequence[self.cursor]
        self.cursor += 1
        return command


def commands(params,ticks):
    # A continuous brake release time, followed by a powered approach.
    brake,pitch,yaw,sway,bend,turn = params.T[:,:,None]
    age = np.arange(ticks)[None,:]
    tail = 1.-2.*np.clip(brake-age,0.,1.)
    arc = np.clip((12.-age)/7.,-1.,1.)
    return np.stack([tail,np.zeros_like(tail),pitch+bend*arc,yaw+turn*arc,
                     sway*np.clip((24.-age)/6.,0.,1.)],-1).clip(-1.,1.)


def plan(state,offsets,gap,axis,phase,rate,eta,count=128,backend=None,rounds=1,track=None):
    if rounds<1 or count<8 or not .05<=eta<=2.:
        raise ValueError('Invalid search size or planning horizon')
    R,v,w,m,origin = state
    ticks = int(np.ceil((eta+.38)/.05))
    t = STEP*np.arange(ticks*SUBSTEPS)
    if track is None:
        target,cube = forecast(offsets,gap,R,axis,phase,rate,t)
        dx_m,rad = .025,.075
    else:
        axis,phase,rate = track.axis,track.phase,track.rate
        target,cube = track.predict(t)
        dx_m,rad = .009,.02
    at = int(round(eta/STEP))-1
    def simulate(params):
        integrate = rollout if backend is None else backend.rollout
        return integrate(R,v,w,m,commands(params,ticks),origin)
    # Estimate the local effect of braking and turning on nose position.
    reference = np.array([3.5,0.,0.,0.,0.,0.])
    steps = np.array([1.,.15,.15,.4,.2,.2])
    path,pose = simulate(np.vstack([reference,reference+np.diag(steps)]))
    nose = path[:,at]+.14*pose[:,at,:,0]
    jacobian = (nose[1:]-nose[0]).T
    inverse = np.linalg.pinv(jacobian)
    rng = np.random.default_rng(29517)
    basis = axes(axis)
    # Explore many paths through the same estimated arrival region.
    desired = rng.uniform([-.61,-.09,-.09],[-.46,.31,.17],(count,3))
    desired[:,1:] = (desired[:,1:]@basis)[:,::-1]
    delta = rng.standard_normal((count,6))*.8
    delta += (target[at]+desired-nose[0]-delta@jacobian.T)@inverse.T
    params = reference+delta*steps
    params[:,0] = np.clip(params[:,0],0.,8.)
    # Reject plans that hit a previous corner under small range and phase
    # perturbations. Misses cost more than any difference in arrival time.
    for generation in range(rounds):
        if generation:
            # Retain the best paths and refine timing and heading locally.
            elite = params[np.argsort(loss)[:8]]
            params = elite[np.arange(count)%len(elite)]
            noise = rng.standard_normal(params[8:].shape)
            params[8:] += noise*np.array([.24,.03,.03,.14,.06,.06])/generation
            params[:,0] = np.clip(params[:,0],0.,8.)
        path,pose = simulate(params)
        loss = np.zeros(count)
        nominal = None
        for dx,angle in ((0.,0.),(-dx_m,0.),(dx_m,0.),(0.,-rad),(0.,rad)):
            orientation = cube if not angle else cube_rotation(axis,phase+rate*t+angle)
            contact = first_contact if backend is None else backend.contact
            tick,error,_ = contact(path,pose,target+[dx,0.,0.],orientation)
            if nominal is None:
                nominal = tick,error
            loss += (error>180/7)+.4*np.minimum(error/30.,3.)**2+.08*np.where(tick<0,2.,tick*STEP)
    j = int(loss.argmin())
    return commands(params[j:j+1],ticks)[0],dict(seconds=float((nominal[0][j]+1)*STEP),
        angle=float(nominal[1][j]),cost=float(loss[j]/5),params=params[j].tolist())
