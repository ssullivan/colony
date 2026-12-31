"""Adaptive arrival-time feedback synchronized to a measured revolution."""
import math
import numpy as np
from .slow_control import Slow
from .arc_bank import PlaneTrack
from .policy import DT
from .paint import RADIUS,NOSE
from .intercept_models import HarmonicMotion


def stale_arrival(old,center,period,gap,max_rate=8.5):
    """A false slow spin can leave the approach locked many turns too late."""
    return gap>2. and 4.<math.tau/period<max_rate and old-center>2.*period


class Synchronizer(Slow):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'windows',path,mask)
        self.memory=PlaneTrack()
        self.arrival=None
        self.feedback=0.
        self.last_speed=None
        self.direction=np.zeros(2)
        self.early=name=='sprint'
        self.anchored=name in ('anchor','vector')
        self.vector=name=='vector'

    def request(self,pace,forecast,feedback):
        cmd,curve=super().request(pace,forecast,feedback)
        z=self.trace[-1]
        m=self.memory
        now=self.elapsed-DT
        gap=z['gap']
        speed=float(cmd)
        v=z['closing']
        tau=.20+DT*z['delay_ticks']
        if self.last_speed is not None and .3<self.last_speed<1.5:
            self.feedback=float(np.clip(.94*self.feedback+.06*(self.last_speed-v),-.18,.28))
        elif self.anchored:
            self.feedback*=.80
        period=math.tau/m.rate if m.rate else None
        until=None
        mode='prior'
        if not self.seen and self.remaining>gap+2.:
            speed=float(np.clip(.9*(gap-1.22)-.2*v,-.1,1.33 if self.early else 1.08))
            mode='find'
        elif period is not None and m.confidence>.14 and gap>.015:
            # Lock the date to the same revolution while refining its phase.
            angle=math.atan2(m.phase[1],m.phase[0])
            phase_goal=0.
            extra=0.
            if pace.crossing is not None and gap<1.1:
                offsets,lat,gyro,_=pace.crossing
                eta=max(.025,min(1.4,self.arrival-now if self.arrival is not None else gap/max(.3,v)))
                future=np.array([np.interp(eta,np.arange(7)*.5,r) for r in offsets.numpy()])
                residual=(eta*lat.numpy()+NOSE*self.direction-future)*math.exp(-2.3*eta)
                side=min(.2,float(np.linalg.norm(residual)))
                extra=RADIUS-math.sqrt(RADIUS**2-side**2)
                phase_goal=float(np.clip(residual@m.axis[::-1]/RADIUS,-.24,.24))
            center=(phase_goal-angle)/m.rate
            nominal=1.17 if self.early else .99
            minimum=gap/nominal+tau*max(0.,1-v/nominal)
            tolerance=.19/m.rate
            center+=period*math.ceil((minimum-center-tolerance)/period)
            if self.anchored and period>6. and center-period+.33/m.rate>z['earliest']+.12:
                center-=period
                center=max(center,z['earliest']+.06)
            if self.arrival is not None:
                old=self.arrival-now
                aligned=center+period*round((old-center)/period)
                attainable=aligned+tolerance>=z['earliest'] or gap<.55
                if getattr(pace,'refresh_arrival',False) and stale_arrival(
                        old,center,period,gap,getattr(pace,'surface_max_rate',8.5)):
                    z['discarded_arrival_s']=old
                elif attainable and abs(old-aligned)<.30*period:
                    center=aligned+.20*(old-aligned)
            if .02<center<self.remaining-.04:
                until=center
                self.arrival=now+center
                coast=max(.0,v)
                loss=-tau*math.expm1(-center/tau)
                need=(gap+extra-coast*loss)/max(.012,center-loss)
                if center>2.8 and period>6. and gap<3.5:
                    need=min(need,max(-.04,(gap-2.15)/(center-2.25)))
                speed=float(np.clip(need+self.feedback,.02,1.56))
                if self.anchored and period>6. and center>2.65:
                    # Cancel residual drift during the hold instead of carrying
                    # a high-thrust compensation into a near-zero request.
                    reserve=min(2.2,.86*(center-.25))
                    speed=float(np.clip((gap-reserve)/max(.65,center-2.5)-.22*v,-.22,.95))
                    if gap<reserve:
                        speed=max(-.24,.52*(gap-reserve)-.18*v)
                    self.feedback=0.
                mode='synchronize'
            elif self.arrival is not None and now-self.arrival<.4 and gap<.3:
                speed=max(speed,.7)
                mode='finish'
        self.last_speed=speed
        z.update(phase_time=until,speed_bias=self.feedback,mode_sync=mode)
        return cmd.new_tensor(speed),curve


class SyncMotion(HarmonicMotion):
    def step(self,sight,pace):
        pace.correction.direction=self.track.R[[2,1],0].copy()
        rates,pred=super().step(sight,pace)
        c=pace.correction
        if not c.vector or rates is None or pace.crossing is None:
            return rates,pred
        if not hasattr(self,'shift'):
            self.shift=np.zeros(2)
        if c.arrival is not None and c.memory.rate is not None and pace.gap>.22:
            from .mark_pursuit import aim
            eta=max(.08,c.arrival-c.elapsed,pace.gap/1.25)
            self.shift+=.20*(aim(c.memory,eta+DT)-self.shift)
        if np.linalg.norm(self.shift)<.004:
            return rates,pred
        offsets,lat,gyro,_=pace.crossing
        f=self.track.R[:,0]
        h=sight.new_tensor([math.asin(np.clip(f[2],-1.,1.)),math.atan2(f[1],f[0])])
        shifted=self.model.rates(offsets+offsets.new_tensor(self.shift)[:,None],h,gyro,lat,
                                 sight.new_full((2,),pace.gap),sight.new_full((2,),pace.speed))
        return rates+(shifted-rates).clamp(-.24,.24),pred
