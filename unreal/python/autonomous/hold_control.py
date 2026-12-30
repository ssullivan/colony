"""Require an identified arc to commit, with bounded station keeping."""
import math
import numpy as np
from .sync_drive import Synchronizer,SyncMotion
from .policy import DT
from . import intercept_registry as registry

EXTRA=('commit','axial')


class Commit(Synchronizer):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'anchor',path,mask)
        self.axial=name=='axial'
        self.holding=False

    def request(self,pace,forecast,feedback):
        cmd,curve=super().request(pace,forecast,feedback)
        z=self.trace[-1]
        m=self.memory
        speed=float(cmd)
        gap=z['gap']
        # A glimpse of an outgoing mark does not establish its return.
        # Wait at an observable distance until the next usable arc.
        age=(m.tick-m.last)*DT
        unready=(m.rate is None or m.confidence<.22 or
                 (age>1. and m.sigma(1.)>.62 and m.rate<.8))
        self.holding=bool(unready and self.remaining>gap/.88+2. and gap>.35 and
                          (self.arrival is None or self.arrival-self.elapsed>.75 or m.confidence<.16))
        if self.holding:
            speed=float(np.clip(.78*(gap-1.72)-.24*z['closing'],-.08,1.08))
            self.feedback=0.
            self.arrival=None
        elif self.axial and z['mode_sync']=='synchronize' and m.rate>1.6 and gap<1.75:
            # Convert the forward target into a body-axis request during turns.
            loss=max(0.,pace.speed-z['closing'])
            speed=min(1.56,speed+min(.18,.65*loss+.04))
        if self.holding or speed!=float(cmd):
            self.last_speed=speed
        z.update(holding=self.holding)
        return cmd.new_tensor(speed),curve


def control(clock,name,path,mask=0):
    if name in EXTRA:
        return Commit(clock,name,path,mask)
    return registry.control(clock,name,path,mask)


def motion(name):
    return HoldMotion if name in EXTRA else registry.motion(name)


class HoldMotion(SyncMotion):
    def step(self,sight,pace):
        rates,pred=super().step(sight,pace)
        if not pace.correction.holding or pace.crossing is None or pace.gap>2.2:
            return rates,pred
        # While nearly stationary, point the eyes at the estimated center.
        # The learned steering head expects forward motion and may otherwise
        # turn away trying to chase a crossing at near-zero speed.
        offsets,_,gyro,_=pace.crossing
        f=self.track.R[:,0]
        angles=np.array([math.asin(np.clip(f[2],-1.,1.)),math.atan2(f[1],f[0])])
        aim=np.arctan2(offsets[:,0].numpy(),max(.5,pace.gap+.57))
        return rates.new_tensor(np.clip(2.8*(aim-angles)-.25*gyro.numpy(),-.9,.9)),pred
