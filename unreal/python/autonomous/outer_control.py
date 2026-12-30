"""Opt-in bounded corrections around the frozen combined controller."""
import math
import numpy as np
from .general_control import General
from .outer_memory import AngularTrack,FixedMemory,normal_at
from .policy import DT
from .paint import RADIUS

SLOW=('surge','brake','no_wait','approach','windows','coordinated','recover','redirect','drift','counter','shallow')
ARMS=('reference','delay','short','fast','memory','fixed14','acquire','adaptive','expanded','baseline',*SLOW)


def controller(clock,name,path,mask=0):
    if name in SLOW:
        from .slow_control import Slow
        return Slow(clock,name,path,mask)
    return Outer(clock,name,path,mask)


class PaintMask:
    """Suppress the cap channel only after a verified glimpse. No actor cue."""
    def __init__(self,seconds,channel='paint'):
        self.channel=channel
        self.duration=round(seconds/DT)
        self.streak=0
        self.remaining=0
        self.started=False
        self.active=False

    def apply(self,normal):
        self.active=self.remaining>0
        if self.active:
            self.remaining-=1
            return normal if self.channel=='outline' else None
        if not self.started:
            self.streak=self.streak+1 if normal is not None and normal[0]<-.62 else 0
            if self.streak>=12 and self.duration:
                self.remaining=self.duration
                self.started=True
        return normal


def project(gap,closing,desired,delay,motor,pending,acceleration,crossing):
    """Approximate time to the nose with a delayed, accelerating first-order drive."""
    v=max(.03,closing)
    lag=.18+delay*DT
    a=np.clip(acceleration+.7*(pending-motor),-2.5,1.8)
    coast=max(.02,v+.5*a*lag)
    target=max(.08,desired)
    def distance_time(d):
        t=d/max(.12,v)
        for _ in range(4):
            lost=lag*(1-math.exp(-t/lag))
            t=d/max(.12,target+(coast-target)*lost/max(t,.001))
        return float(t)
    eta=distance_time(gap)
    normal=np.array([-1.,0.,0.])
    side=0.
    if crossing is not None:
        offsets,lateral,gyro,_=crossing
        horizon=min(3.,eta)*2
        i=min(5,int(horizon))
        future=(offsets[:,i]+(horizon-i)*(offsets[:,i+1]-offsets[:,i])).numpy()
        drift=lateral.numpy()
        side=float(np.linalg.norm(future-offsets[:,0].numpy())/max(eta,.1))
        # Pursuit continuously cancels a portion of the current bearing error.
        miss=(drift*eta+.08*gyro.numpy()*eta-future)*math.exp(-2.8*eta)
        miss*=min(1.,.24/max(.001,np.linalg.norm(miss)))
        depth=math.sqrt(RADIUS**2-miss@miss)
        normal=np.array([-depth,miss[1],miss[0]])/RADIUS
        eta=distance_time(gap+RADIUS-depth)
    return eta,normal,lag,float(coast),side


def opportunity(track,normal,eta):
    """Nearest passage of the predicted contact normal, including oblique approaches."""
    rate=track.rate
    projection=normal[1:]@track.axis
    radius=math.hypot(normal[0],projection)
    aim=math.atan2(projection,-normal[0])
    phase=math.atan2(track.phase[1],track.phase[0])
    desired=eta+math.remainder(aim-phase-rate*eta,math.tau)/rate
    width=math.acos(min(1.,math.cos(math.pi/7)/max(.001,radius)))/rate
    return desired,width


class Outer(General):
    def __init__(self,clock,name,path,mask=0):
        if name not in ARMS:
            raise ValueError(name)
        super().__init__(clock,'baseline' if name=='baseline' else 'combined',path)
        self.variant=name
        self.mask=PaintMask(mask)
        self.trace=[]
        self.seen=False
        self.wait=0.
        self.previous=None
        if name=='fixed14':
            self.memory=FixedMemory()
        elif name in ('short','fast','memory','adaptive','expanded'):
            self.memory=AngularTrack(short=name!='memory',long=name not in ('short','fast'))
        self.remaining=0.
        self.motor=self.queued_thrust=0.
        self.delay=0

    def body_state(self,sensors,envelope,remaining):
        self.remaining=remaining*DT
        self.motor=float(sensors[11])
        self.delay=envelope.delay
        self.queued_thrust=float(envelope.commands[-1])

    def request(self,pace,forecast,feedback):
        request,curve=super().request(pace,forecast,feedback)
        original=float(request)
        m=self.memory
        self.seen |= pace.normal is not None and pace.normal[0]<-.62
        gap=float(pace.gap)
        closing=float(pace.crossing[3]) if pace.crossing else float(pace.speed)
        accel=(closing-self.previous)/DT if self.previous is not None else 0.
        self.previous=closing
        eta,normal,lag,coast,side=project(gap,closing,original,self.delay,self.motor,self.queued_thrust,accel,pace.crossing)
        speed=original
        when=width=mark=sigma=None
        if m is not None and m.rate is not None and m.confidence>.02:
            mark=normal_at(m,eta).tolist()
            when,width=opportunity(m,normal,eta)
            sigma=float(m.sigma(eta)) if isinstance(m,AngularTrack) else float(m.noise*(eta+(m.tick-m.last)*DT))
            fast=m.rate>2.8
            slow=m.rate<.72
            correct=(self.variant in ('delay','fast','adaptive','expanded') and fast
                     or self.variant in ('adaptive','expanded') and slow)
            if correct and width>0 and .035<gap<2.9 and m.confidence>.22:
                brake=max(0.,closing)*lag+max(0.,closing)**2/4.
                earliest=gap/1.5
                if when+width<earliest and gap>brake+.1 and when+math.tau/m.rate<self.remaining-.4:
                    when+=math.tau/m.rate
                if earliest-width<when<self.remaining-.15 and when>.03:
                    inertia=lag*(1-math.exp(-when/lag))
                    needed=(gap-coast*inertia)/max(.025,when-inertia)
                    # Do not drift to a stop on a crossing. Leave time to
                    # accelerate if the mark becomes visible again.
                    floor=min(.48,.12+.4*side)
                    desired=max(floor,min(1.45,needed))
                    trust=m.confidence*min(1.,.65/max(.1,sigma))
                    blend=trust*min(1.,max(0.,(2.9-gap)/.8))
                    speed+=float(np.clip((desired-speed)*blend,-.55,.55))
        if (self.variant in ('acquire','adaptive','expanded') and not self.seen and pace.box is not None
                and self.wait<4.5 and self.remaining>gap/.8+2. and .9<gap<3.5
                and gap>closing*lag+max(0.,closing)**2/4.+.25):
            cap=.29+min(.35,.45*side)
            if speed>cap:
                speed=max(speed-.55,cap)
                self.wait+=DT
        self.trace.append(dict(eta=eta,normal=normal.tolist(),mark=mark,window_s=when,width_s=width,
                               sigma=sigma,masked=self.mask.active,outline=pace.box is not None,
                               delay_ticks=int(self.delay),queued=self.queued_thrust,closing=closing,
                               base_speed=original,wait=self.wait,rate=m.rate if m else None,
                               confidence=float(m.confidence) if m else 0.))
        return request.new_tensor(speed),curve
