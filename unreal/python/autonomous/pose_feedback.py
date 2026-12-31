"""Recheck a committed cube approach one second before predicted touch."""
from types import SimpleNamespace

import numpy as np


def protect_hit(current,proposed):
    return current<=180/7 and proposed+.25>=current


def adjust(backend,state,cmd,cursor,old,new,delta,*,guarded=False):
    """Score small changes only to commands the controller has yet to issue."""
    rng = np.random.default_rng(321)
    u = np.tile(cmd,(256,1,1))
    scale = rng.uniform(.02,.40,(255,1,1))**2
    perturb = rng.normal(size=(255,1,5))*scale*[.5,.4,1.,1.,1.5]
    u[1:,cursor:] += perturb
    u = u.clip(-1,1)
    path,pose = backend.rollout(*state[:4],u,state[-1])
    t = np.arange(path.shape[1])/120
    center,cube = old.predict(t)
    fresh,orient = new.predict(t-cursor*.05)
    fresh += delta
    shifts = np.vstack([np.zeros(3),np.eye(3),-np.eye(3)])*[.003,.006,.006]
    def risk(c,r):
        errors = np.array([backend.contact(path,pose,c+q,r,edges=True)[1] for q in shifts])
        return (errors>180/7).mean(0)+.007*errors.clip(max=60).mean(0),errors[0]
    prior,first = risk(center,cube)
    recent,last = risk(fresh,orient)
    score = .75*recent+.25*prior
    score[1:] += .04
    j = int(score.argmin())
    if guarded and protect_hit(last[0],last[j]):
        j = 0
    return u[j],dict(candidate=j,prior_deg=float(first[0]),updated_deg=float(last[0]),
                     revised_deg=float(last[j]),gain=float(score[0]-score[j]))


class Recheck:
    def __init__(self,backend,state,cmd,track,seconds,*,guarded=False):
        self.guarded = guarded
        self.backend = backend
        self.state = tuple(np.array(x,copy=True) for x in state)
        self.track = track
        self.at = max(1,int(seconds*20)-20)
        p,r = backend.rollout(*self.state[:4],cmd[None],self.state[-1])
        self.path,self.rotation = p[0],r[0]

    def observe(self,outline,cmd,cursor,eyes,motion,calibration):
        n = cursor*6-1
        delta = self.path[n]
        velocity = (delta-self.path[n-1])*120
        body = SimpleNamespace(velocity=velocity,R=self.rotation[n])
        # Outline subtracts the end-sampled velocity correction. Use the
        # integrated motor path relative to the last corrected position.
        origin = self.state[-1]+delta+(velocity-self.state[1])/48
        outline.observe(eyes,body,origin,motion,cursor==self.at,calibration)
        if cursor!=self.at:
            return None
        tr = self.track
        fresh = outline.estimate(tr.depth-delta[0],tr.axis,tr.phase+tr.rate*cursor*.05,
                                 tr.rate,calibration)
        if fresh is None:
            return cmd,dict(candidate=-1)
        return adjust(self.backend,self.state,cmd,cursor,tr,fresh,delta,guarded=self.guarded)
