"""Arrival-first and joint nose/paint interception candidates."""
import math
import numpy as np
from .intercept_models import HarmonicMotion,motion_class,build
from .slow_control import Slow
from .paint import RADIUS,NOSE
from .policy import DT

PLANNERS=('station','joint')


def appointment(track,remaining,earliest,prior):
    """First front passage with room for motor and angular error."""
    if remaining-.08<earliest:
        return None
    phase=math.atan2(track.phase[1],track.phase[0])
    period=math.tau/track.rate
    center=-phase/track.rate
    while center+.29/track.rate<earliest:
        center+=period
    if center>remaining+.15:
        return None
    if prior is not None and abs(center-prior)<.6:
        center=.6*prior+.4*center
    return min(remaining-.08,max(earliest,center))


def joint_time(track,gap,coast,lag,offsets,velocity,heading,remaining):
    """Evaluate candidate contact times with the same transverse trajectory.

    Use the freely coasting nose for imminent touches. For later ones,
    include the expected correction from visual pursuit. Penalize grazing
    contacts, insufficient drive authority and uncertain future phase.
    """
    ts=np.arange(.04,min(2.55,remaining),.025)
    if not len(ts):
        return None
    future=np.stack([np.interp(ts,np.arange(7)*.5,x) for x in offsets],axis=1)
    miss=(velocity*ts[:,None]+NOSE*heading-future)*np.exp(-2.25*ts[:,None]**1.35)
    r2=np.sum(miss**2,axis=1)
    depth=np.sqrt(np.maximum(0.,RADIUS**2-r2))
    distance=gap+RADIUS-depth
    lagged=-lag*np.expm1(-ts/lag)
    request=(distance-coast*lagged)/(ts-lagged)
    phase=math.atan2(track.phase[1],track.phase[0])+track.rate*ts
    alignment=(depth*np.cos(phase)+(miss@track.axis[::-1])*np.sin(phase))/RADIUS
    angular=np.arccos(np.clip(alignment,-1.,1.))
    penalty=angular+.032*ts+.04*(request-1.)**2
    allowed=(request>.12)&(request<1.5)&(r2<.88*RADIUS**2)
    if not allowed.any():
        return None
    index=int(np.argmin(np.where(allowed,penalty,np.inf)))
    if angular[index]>.48:
        return None
    return float(ts[index]),float(request[index]),float(angular[index])


class FinalMotion(HarmonicMotion):
    def step(self,sight,pace):
        rates,pred=super().step(sight,pace)
        pace.correction.heading=self.track.R[[2,1],0].copy()
        return rates,pred


class Station(Slow):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'windows',path,mask)
        self.joint=name=='joint'
        self.target=None
        self.heading=np.zeros(2)

    def request(self,pace,forecast,feedback):
        command,curve=super().request(pace,forecast,feedback)
        m=self.memory
        now=self.elapsed-DT
        gap=float(pace.gap)
        z=self.trace[-1]
        v=z['coast']
        lag=.18+DT*z['delay_ticks']
        requested=float(command)
        state='parent'
        target=None
        correction=None
        if not self.seen and self.remaining>gap/.9+2. and gap>0:
            # Move immediately into optical range, then maintain a buffer
            # until the first arc. Compensate for measured forward drift.
            speed=.94*(gap-1.22)-.16*z['closing']
            requested=float(np.clip(speed,-.16,1.29))
            state='acquire'
        elif m.rate is not None and m.confidence>.23 and m.rate<1.55 and gap>.025:
            earliest=z['earliest']+.19*min(1.,gap)
            target=appointment(m,self.remaining,earliest,None if self.target is None else self.target-now)
            if target is not None and target>.08:
                self.target=now+target
                loss=lag*(-math.expm1(-target/lag))
                speed=(gap-v*loss)/max(.01,target-loss)
                # Keep the outline measurable while a distant window
                # approaches. Reserve a brisk, short terminal run.
                if target>2.1 and self.remaining>3.:
                    speed=min(speed,max(-.1,(gap-1.9)/max(.5,target-1.7)))
                requested=float(np.clip(speed,-.1,1.5))
                state='pace'
            elif self.target is not None and now-self.target<.3:
                requested=max(.45,requested)
                state='finish'
        if self.joint and m.rate is not None and m.confidence>.5 and pace.crossing and .06<gap<2.4:
            offsets,lateral,_,_=pace.crossing
            correction=joint_time(m,gap,v,lag,offsets.numpy(),lateral.numpy(),self.heading,self.remaining)
            if correction and (target is None or abs(correction[0]-target)<.6):
                requested+=float(np.clip(correction[1]-requested,-.48,.48))
                state='joint'
        z.update(appointment=target,stage=state,joint=correction)
        return command.new_tensor(requested),curve


def make_control(clock,name,path,mask=0):
    if name in PLANNERS:
        return Station(clock,name,path,mask)
    return build(clock,name,path,mask)


def make_motion(name):
    return FinalMotion if name in PLANNERS else motion_class(name)
