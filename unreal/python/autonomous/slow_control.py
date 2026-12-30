"""Opt-in slow rotation experiments. No scenario labels or simulator positions."""
import math
import numpy as np
from .outer_control import Outer, project, opportunity
from .slow_bounds import interval
from .policy import DT
from .slow_pursuit import CenterTrack
from .slow_memory import DriftTrack
from .paint import RADIUS


def intercept(track,gap,closing,remaining,shallow=False):
    """Find an earlier near-side contact against the inferred spin direction."""
    if track.rate is None or track.rate>.67 or track.confidence<.57 or not .20<gap<4.:
        return None
    phase=math.atan2(track.phase[1],track.phase[0])+DT*track.rate
    front=(-phase%math.tau)/track.rate
    # Stay in the front hemisphere. Contact at angle -a advances time by
    # a/rate, but costs extra forward distance and transverse travel.
    for angle in ((.37,.26) if shallow else (.95,.78,.6,.42)):
        t=front-angle/track.rate
        if not .35<t<remaining-.25 or track.sigma(t)>.42:
            continue
        side=RADIUS*math.sin(angle)
        depth=gap+RADIUS*(1-math.cos(angle))
        if side>.45*t or math.hypot(side,depth)>1.28*t or depth<max(.14,.13*closing)*t:
            continue
        return t,angle,depth
    return None


def choose(track,lo,hi,normal_for,previous=None):
    """Return the earliest reliable overlap, keeping a reachable prior choice."""
    if hi<lo or lo<=0:
        return None
    period=math.tau/track.rate
    center,_=opportunity(track,normal_for(lo),lo)
    choices=[]
    for turn in range(-1,math.ceil((hi-lo)/period)+2):
        guess=center+turn*period
        t,width=opportunity(track,normal_for(max(lo,min(guess,hi))),guess)
        margin=track.sigma(max(0.,t))/track.rate
        radius=width-margin
        left,right=max(lo,t-radius),min(hi,t+radius)
        if left<=right:
            choices.append((min(right,max(left,t)),left,right))
    if previous is not None:
        for t,a,b in choices:
            if a-.12<=previous<=b+.12:
                return min(b,max(a,.65*previous+.35*t)),True
    if choices:
        return choices[0][0],True
    # No robust overlap. Compare the two attainable boundaries and
    # nearest nominal phase across all remaining turns.
    possible=[lo,hi]+[center+i*period for i in range(math.ceil((hi-lo)/period)+2)
                     if lo<center+i*period<hi]
    def cost(t):
        aim,width=opportunity(track,normal_for(t),t)
        return max(0.,abs(t-aim)-width)*track.rate+track.sigma(t)
    return min(possible,key=cost),False


class Slow(Outer):
    def __init__(self,clock,name,path,mask=0):
        super().__init__(clock,'adaptive',path,mask)
        self.experiment=name
        self.probe=None
        self.selected=None
        self.elapsed=0.
        self.first=None
        self.center_track=CenterTrack()
        self.counter_arc=None
        if name=='drift':
            self.memory=DriftTrack()

    def aim_offset(self,pace):
        if self.experiment not in ('counter','shallow'):
            return None
        if self.counter_arc is None and pace.box is not None and pace.crossing is not None:
            plan=intercept(self.memory,float(pace.gap),float(pace.crossing[3]),self.remaining,
                           self.experiment=='shallow')
            if plan:
                t,a,_=plan
                self.counter_arc=(self.elapsed+t,a,self.memory.axis.copy())
        if self.counter_arc is None:
            return None
        end,a,axis=self.counter_arc
        if (end<self.elapsed-.25 or self.memory.confidence<.35 or
                self.memory.axis@axis<.85 or self.center_track.age>2.):
            self.counter_arc=None
            return None
        return -axis[::-1]*RADIUS*math.sin(a)

    def redirect(self,rates):
        if (self.experiment=='redirect' and self.remaining>1. and
                self.memory.rate is not None and self.memory.rate<.72):
            return self.center_track.steer(rates)
        return rates

    def request(self,pace,forecast,feedback):
        old_wait=self.wait
        previous=self.previous
        command,curve=super().request(pace,forecast,feedback)
        z=self.trace[-1]
        gap=float(pace.gap)
        closing=z['closing']
        accel=(closing-previous)/DT if previous is not None else 0.
        _,_,lag,coast,side=project(gap,closing,z['base_speed'],self.delay,self.motor,
                                   self.queued_thrust,accel,pace.crossing)
        floor=min(.42,.12+.34*side)
        lo,hi=interval(gap,coast,lag,floor,self.remaining)
        speed=float(command)
        name=self.experiment
        if self.seen and self.first is None:
            self.first=self.elapsed
        if name in ('surge','brake'):
            if self.probe is None and gap<3.5 and pace.box is not None:
                self.probe=self.elapsed
            if self.probe is not None and self.elapsed-self.probe<1.:
                speed=1.45 if name=='surge' else .25
        if name in ('no_wait','approach','coordinated') and self.wait>old_wait:
            if name=='no_wait':
                self.wait=old_wait
                speed=z['base_speed']
            else:
                # Keep moving until we have room for a short final sprint.
                # Preserve the close-range hold if the mark still faces away.
                stop=max(0.,closing)*lag+max(0.,closing)**2/4.
                reserve=max(1.2,stop+.6)
                cap=.30+.53*min(1.,max(0.,(gap-reserve)/1.3))
                cap=max(cap,floor,gap/max(.2,self.remaining-2.))
                speed=min(z['base_speed'],max(speed,cap))
                if speed>=z['base_speed']:
                    self.wait=old_wait
        m=self.memory
        track=self.center_track
        slow=m.rate is not None and m.rate<.72
        plan=None
        if name in ('windows','coordinated') and slow and m.confidence>.32 and .05<gap<4.:
            def normal_for(t):
                if not pace.crossing or t>2.5:
                    return np.array([-1.,0.,0.])
                return project(gap,closing,gap/max(.04,t),self.delay,self.motor,
                               self.queued_thrust,accel,pace.crossing)[1]
            plan=choose(m,lo,hi,normal_for,None if self.selected is None else self.selected-self.elapsed)
            if plan is not None:
                target,robust=plan
                self.selected=self.elapsed+target if robust else None
                inertia=lag*(-math.expm1(-target/lag))
                desired=float(np.clip((gap-coast*inertia)/max(.005,target-inertia),floor,1.45))
                trust=m.confidence*min(1.,.55/max(.05,m.sigma(target)))
                speed+=float(np.clip((desired-speed)*trust,-.52,.72))
        if name=='recover' and slow and track.active and self.remaining>lo+1.:
            speed=min(speed,max(.35,speed-.28))
        if self.counter_arc is not None:
            end,a,_=self.counter_arc
            t=max(.08,end-self.elapsed)
            depth=gap+RADIUS*(1-math.cos(a))
            inertia=lag*(-math.expm1(-t/lag))
            desired=float(np.clip((depth-coast*inertia)/max(.02,t-inertia),floor,1.45))
            speed+=float(np.clip(desired-speed,-.5,.65))
            z.update(counter_angle=a,counter_time=t)
        z.update(selected_s=plan[0] if plan else None,robust=plan[1] if plan else None,
                 lost_s=track.age,center_error=float(track.error),closest_s=track.closest,
                 miss_m=track.miss,range_m=track.range,radial=track.radial,recovered=track.recovered,
                 rescue=track.active,gap=gap,earliest=lo,latest=hi,coast=coast,side=side,wait=self.wait,
                 first=self.first,probe=self.probe,deadline_margin=self.remaining-lo)
        self.elapsed+=DT
        return command.new_tensor(speed),curve
