"""Bounded terminal visual guidance using only tracked optical bearings."""
import torch
from trials import PROFILES


class Pursuit:
    def __init__(self,extended=False,level=False):
        self.level = level
        self.extended = extended
        self.visual_lock = 0
        self.integral = torch.zeros(2)
        self.last = None
        self.streak = 0
        self.rate = torch.zeros(2)
        self.limits = torch.tensor([.22,.30])

    def guide(self,route,t,climb,track,escaping):
        # Aim only once the nominal route has committed its final turn.
        self.rate.zero_()
        if escaping or t<PROFILES[climb][2]+6:
            self.last = None
            self.streak = 0
            return route
        point = track[:2]
        if track[4]<.4 or track[5]>0 or point.norm()>(.98 if self.visual_lock>=4 else .68):
            self.last = None
            self.streak = 0
            return route
        if self.last is not None and (point-self.last).norm()<.12:
            self.streak += 1
        else:
            self.streak = 1
        self.last = point.clone()
        if self.streak<3:
            return route
        # Turn toward the observed patch with a small velocity lead.
        # Observation is yaw,pitch while motor commands are pitch,yaw.
        error = (point+.12*track[2:4]).flip(0)
        desired = 1.7*error*track[4]
        desired = desired.clamp(-.52,.52)
        if self.visual_lock >= 4 and track[4] >= .85 and self.streak >= 3:
            # Require a fresh close-view confirmation for every extra command.
            # More yaw authority as the object expands. Keep vertical authority bounded.
            error = (point+.27*track[2:4]).flip(0)
            desired = (2.4*error).clamp(-.86,.86)
            desired[0].clamp_(-.52,.52)
            self.limits = torch.tensor([.38,1.12])
        if self.level:
            desired[0] = 0.  # Leave depth control to the normal route and planner.
        # Budget the change separately from the planner's drift corrections.
        if self.extended and self.streak>=8 and track[4]>.75:
            # Unlock extra rotation only along axes with persistent error.
            self.limits = torch.where(error.abs()>.16,route.new_tensor([.38,.58]),self.limits)
        limits = self.limits
        rate_limits = route.new_tensor([650/420,820/440])
        requested = (route[0]+desired).clamp(-rate_limits,rate_limits)-route[0]
        # Never snap back to the old budget after a break in visual lock.
        if not self.extended and self.visual_lock < 4:
            limits = torch.maximum(torch.tensor([.22,.30]),self.integral.abs())
        new_angle = (self.integral+.05*requested).clamp(-limits,limits)
        self.rate = (new_angle-self.integral)/.05
        # Each step is replanned, so taper the imagined command to zero.
        weights = (1.-torch.arange(len(route),dtype=route.dtype)/6.).clamp_min(0.)
        total = self.integral+.05*weights.cumsum(0)[:,None]*self.rate
        bounded = total.clamp(-limits,limits)
        increments = torch.diff(bounded,dim=0,prepend=self.integral[None])/.05
        return (route+increments).clamp(-rate_limits,rate_limits)

    def commit(self,escaped):
        if escaped:
            self.streak = 0
            self.last = None
            self.rate.zero_()
        else:
            self.integral += .05*self.rate
