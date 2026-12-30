"""Limit blind commitment when a short arc gives a noisy arrival prediction."""
import math
import numpy as np
from . import lead_control
from .hold_control import Commit
from .policy import DT

EXTRA=('guard','coast','reserve','repeat','finish','stride','centered','inertia','turnlag','intercept')


def reserve_speed(gap,closing,eta):
    """Retain a roughly two-second final run when a window slips a turn."""
    distance=gap-1.85
    return float(np.clip(distance/max(.65,eta-2.)-.22*closing,-.18,1.06))


class Guard(Commit):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'axial',path,mask)
        self.blend=False
        self.reserve=1.1 if name=='coast' else 1.8
        self.strategy=name
        self.coast_lag={'inertia':.16,'turnlag':.32,'intercept':.16}.get(name)

    def request(self,pace,forecast,feedback):
        cmd,curve=super().request(pace,forecast,feedback)
        m=self.memory
        gap=float(pace.gap)
        eta=self.arrival-self.elapsed if self.arrival is not None else 0.
        # Only the rate uncertainty from the measured arc is relevant here.
        # A separate process noise term governs reacquisition in Commit.
        age=(m.tick-m.last)*DT
        span=age+max(eta,0.)
        variance=m.cov[0,0]+2*span*m.cov[0,1]+span*span*m.cov[1,1]
        z=self.trace[-1]
        # If the rate depends on just one short visible arc, the uncertainty
        # from a biased optical edge can exceed the fitted covariance.
        second=(self.strategy=='repeat' and m.rate and .85<m.rate<1.85
                and m.history and (m.history[-1][0]-m.history[0][0])*DT<2.
                and age>.6 and eta>1.2)
        if (m.rate and (second or (m.rate<1. and age>.65 and variance>.25**2))
                and self.remaining>gap+.5+math.tau/m.rate and gap>.45):
            self.holding=True
            self.arrival=None
            self.feedback=0.
            self.last_speed=float(np.clip(.82*(gap-self.reserve)-.25*z['closing'],-.12,1.08))
            z.update(holding=True,mode_sync='uncertain')
            cmd=cmd.new_tensor(self.last_speed)
        elif ((self.strategy in ('reserve','repeat','finish','stride','centered')
               or (self.strategy=='intercept' and m.rate and m.rate>.85)) and not self.holding
              and z['mode_sync']=='synchronize' and eta>2.4 and gap<3.4 and m.rate<2.):
            self.last_speed=reserve_speed(gap,z['closing'],eta)
            self.feedback=0.
            self.holding=gap<2.05 and eta>2.8
            z.update(holding=self.holding,mode_sync='reserve')
            cmd=cmd.new_tensor(self.last_speed)
        elif (self.strategy in ('finish','stride','centered') and m.rate and m.rate<.95
              and (self.strategy!='centered' or m.phase[0]>math.cos(math.pi/14))
              and not self.holding and self.arrival is not None
              and -.3<eta<.4 and gap<.24 and z['closing']>.08):
            # A small angular correction near the pole can move the desired
            # date past the lateral crossing. Keep enough forward momentum
            # for physical contact if the paint is already approaching.
            floor=.88 if self.strategy=='stride' else .65
            self.last_speed=max(float(cmd),floor)
            z.update(mode_sync='follow_through')
            cmd=cmd.new_tensor(self.last_speed)
        return cmd,curve


def control(clock,name,path,mask=0):
    if name in EXTRA:
        return Guard(clock,name,path,mask)
    return lead_control.control(clock,name,path,mask)


def motion(name):
    return lead_control.LeadMotion if name in EXTRA else lead_control.motion(name)
