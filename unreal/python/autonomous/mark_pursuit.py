"""Select a transverse aiming point on the projected cap, with bounded lead."""
import math
import numpy as np
from .intercept_models import HarmonicMotion
from .slow_control import Slow
from .policy import DT
from .paint import RADIUS


def aim(track,eta):
    if track.rate is None or track.confidence<.36 or eta>2.4 or eta<.02:
        return np.zeros(2)
    phi=math.remainder(math.atan2(track.phase[1],track.phase[0])+track.rate*eta,math.tau)
    if abs(phi)>1.05:
        return np.zeros(2)
    # Allow the nose to meet the patch after the central passage if
    # maximum thrust cannot get us there in time. Before passage this
    # also permits a smaller shortcut against the direction of rotation.
    margin=.10+.3*track.sigma(eta)
    needed=max(0.,abs(phi)-margin)
    offset=math.copysign(min(.14,RADIUS*math.sin(needed)),phi)
    return offset*track.axis[::-1]*min(1.,track.confidence*1.4)


class MarkMotion(HarmonicMotion):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self.bias=np.zeros(2)

    def step(self,sight,pace):
        rates,pred=super().step(sight,pace)
        c=pace.correction
        if pace.crossing is None or not c.trace:
            return rates,pred
        z=c.trace[-1]
        track=c.memory
        total_time=max(DT,z.get('projected_s',z['eta']))
        if pace.gap>.28:
            proposed=aim(track,total_time)
            self.bias+=np.clip(.22*(proposed-self.bias),-.025,.025)
        c.aim=self.bias.tolist()
        if np.linalg.norm(self.bias)<.004:
            return rates,pred
        offsets,lateral,gyro,closing=pace.crossing
        forward=self.track.R[:,0]
        heading=sight.new_tensor([math.asin(np.clip(forward[2],-1.,1.)),math.atan2(forward[1],forward[0])])
        desired=offsets+offsets.new_tensor(self.bias)[:,None]
        shifted=self.model.rates(desired,heading,gyro,lateral,
                                 sight.new_full((2,),pace.gap),sight.new_full((2,),pace.speed))
        return rates+(shifted-rates).clamp(-.25,.25),pred


class MarkControl(Slow):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'windows',path,mask)
        self.hold=name=='buffer'
        self.aim=[0.,0.]

    def request(self,pace,forecast,feedback):
        from .slow_bounds import travel
        command,curve=super().request(pace,forecast,feedback)
        z=self.trace[-1]
        gap=z['gap']
        if self.hold and not self.seen and self.remaining>gap/.8+1.8:
            # Leave room for the disk to move sideways across the eye.
            cap=max(-.12,min(1.16,1.05*(gap-1.45)-.14*z['closing']))
            command=command.new_tensor(cap)
        lag=.18+z['delay_ticks']*DT
        eta=travel(gap,z['coast'],lag,max(.08,float(command)))
        z.update(aim_m=self.aim,projected_s=eta)
        return command,curve
