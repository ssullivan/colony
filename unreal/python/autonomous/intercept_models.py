"""Alternative state estimators and arrival models for independent interception.
Only optical positions, body measurements and remaining time enter these models.
"""
from collections import deque
import math
import numpy as np
import torch
from .pursuit import Motion,FUTURE,INTERVAL
from .policy import DT
from .slow_control import Slow
from .outer_control import controller

MODELS=('harmonic','rendezvous','coupled')


class Harmonic:
    """Frequency bank with a common period for the two observed lateral axes."""
    def __init__(self):
        self.samples=deque(maxlen=200)
        self.tick=0
        self.fit=None
        self.omega=np.linspace(.65,1.45,81)
        self.error=None

    def update(self,center):
        self.tick+=1
        if center is not None:
            self.samples.append((self.tick,*center))
        if len(self.samples)<36 or (self.tick-self.samples[0][0])*DT<3.:
            return None
        if self.fit is None or (center is not None and self.tick%4==0):
            data=np.asarray(self.samples)
            t=(data[:,0]-self.tick)*DT
            y=data[:,1:]
            # Allow a small linear trend for inertial drift. Penalize it
            # strongly before an entire crossing cycle has been observed.
            phase=self.omega[:,None]*t
            a=np.stack((np.cos(phase),np.sin(phase),np.ones_like(phase),
                        np.broadcast_to(t,phase.shape)),axis=-1)
            at=a.transpose(0,2,1)
            reg=np.diag([.01,.01,.001,65.])
            w=np.linalg.solve(at@a+reg,at@y)
            residual=a@w-y
            cost=np.sum(residual**2,axis=(1,2))+65*np.sum(w[:,3]**2,axis=1)
            index=int(np.argmin(cost))
            self.error=float(np.sqrt(np.mean(residual[index]**2)))
            if np.linalg.norm(np.std(y,axis=0))<.045:
                self.fit=(self.tick,0.,np.vstack([np.zeros((2,2)),np.median(y[-30:],axis=0),np.zeros(2)]))
            else:
                self.fit=(self.tick,self.omega[index],w[index])
        if self.error>.09:
            return None
        return self.predict(np.arange(FUTURE)*INTERVAL)

    def predict(self,seconds):
        tick,omega,w=self.fit
        t=(self.tick-tick)*DT+np.asarray(seconds)
        return np.stack([np.cos(omega*t),np.sin(omega*t),np.ones_like(t),t],axis=-1)@w


class HarmonicMotion(Motion):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self.bank=Harmonic()

    def step(self,sight,pace):
        rates,learned=super().step(sight,pace)
        sample=self.history[self.cursor]
        forecast=self.bank.update(sample[:2].tolist() if sample[2] else None)
        if forecast is None:
            return rates,learned
        weight=min(1.,max(0.,((self.bank.tick-self.bank.samples[0][0])*DT-3.)/1.5))
        predicted=learned.lerp(learned.new_tensor(forecast.T),weight) if rates is not None else learned.new_tensor(forecast.T)
        offsets=predicted-sight.new_tensor(self.origin[[2,1]])[:,None]
        forward=self.track.R[:,0]
        heading=sight.new_tensor([math.asin(np.clip(forward[2],-1.,1.)),math.atan2(forward[1],forward[0])])
        gyro=sight.new_tensor([-self.track.gyro[1],self.track.gyro[2]])
        lateral=sight.new_tensor(self.track.velocity[[2,1]])
        pace.crossing=offsets,lateral,gyro,float(self.track.velocity[0])
        pace.correction.bank_error=self.bank.error
        rates=self.model.rates(offsets,heading,gyro,lateral,
                               sight.new_full((2,),pace.gap),sight.new_full((2,),pace.speed))
        return rates,predicted


class Rendezvous(Slow):
    """Reserve a final approach while the outline is still observable."""
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'windows',path,mask)
        self.structure=name
        self.bank_error=None
        self.meeting=None

    def request(self,pace,forecast,feedback):
        command,curve=super().request(pace,forecast,feedback)
        z=self.trace[-1]
        m=self.memory
        gap=z['gap']
        speed=float(command)
        now=self.elapsed-DT
        if self.structure!='harmonic' and gap>.15:
            if not self.seen and self.remaining>gap/.85+2.5 and gap<3.8:
                # Keep the disk small enough to see the first returning arc.
                speed=min(z['base_speed'],max(.08,min(.85,.6*(gap-1.75))))
            elif m.rate is not None and m.rate<1.45 and m.confidence>.32:
                phase=math.atan2(m.phase[1],m.phase[0])
                period=math.tau/m.rate
                center=(-phase%math.tau)/m.rate
                tolerance=.32/m.rate
                earliest=z['earliest']+.14*min(1.,gap)
                if center+tolerance<earliest:
                    center+=period
                if self.meeting is not None and abs(self.meeting-now-center)<.75:
                    center=.55*(self.meeting-now)+.45*center
                if earliest-tolerance<=center<self.remaining-.15 and center>.1:
                    self.meeting=now+center
                    # Pay for a braking transient now. Close the last two
                    # meters briskly to minimize time without the outline.
                    early=min(.15*tolerance,.085)
                    t=max(.10,center-early)
                    lag=.18+z['delay_ticks']*DT
                    loss=lag*(-math.expm1(-t/lag))
                    need=(gap-z['coast']*loss)/max(.01,t-loss)
                    if t>2.5 and gap>1.8:
                        need=min(need,max(.05,(gap-2.1)/(t-2.15)))
                    target=float(np.clip(need,.05,1.48))
                    strength=min(1.,gap/.65)*min(1.,m.confidence*1.6)
                    speed+=float(np.clip((target-speed)*strength,-.65,.75))
        z.update(bank_error=self.bank_error,meeting=self.meeting)
        return command.new_tensor(speed),curve


def build(clock,name,path,mask=0):
    if name in MODELS:
        return Rendezvous(clock,name,path,mask)
    return controller(clock,name,path,mask)


def motion_class(name):
    return HarmonicMotion if name in ('harmonic','coupled') else Motion
