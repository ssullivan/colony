"""Placement, motion and escape behavior. Only the curriculum sees outcomes."""
from collections import deque


# Paired studies interleave ordinary reefs, wider placement, moving spheres,
# stationary patterns and moving patterns without revealing task IDs to policy.
MIX = (1,5,8,3,6,9)


class Curriculum:
    def __init__(self,stage=0,recent=()):
        self.stage = stage
        self.recent = deque(recent,maxlen=20)

    def finish(self,stage,clean):
        # Other slots may still be finishing an older level.
        if stage != self.stage:
            return
        self.recent.append(int(clean))
        if len(self.recent)==20:
            wins = sum(self.recent)
            new = min(11,self.stage+1) if wins>=12 else (
                max(0,self.stage-1) if wins<=5 else self.stage)
            if new != self.stage:
                print("curriculum",self.stage,"->",new,"clean",wins,"/ 20",flush=True)
                self.stage = new
                self.recent.clear()

    @staticmethod
    def task(stage,seed):
        # Sphere-only placement, then moving sphere. Repeat motion ramp
        # after introducing patterned geometry.
        return (min(stage,4), max(0,stage-4) if stage<8 else stage-8,
                0 if stage<8 else 1+((seed*7919+53)%192))

    def state(self):
        return dict(stage=self.stage,recent=list(self.recent))


class Escape:
    """Brake, reverse for 1.8 seconds, turn away, then restore cruise."""
    def __init__(self):
        self.age = self.stall = self.phase = self.remaining = 0
        self.cooldown = self.count = 0
        self.direction = 1.

    def step(self,sensors,pilot,prefer_right):
        self.age += 1
        self.cooldown = max(0,self.cooldown-1)
        pushing = sensors[11]>.65 and self.age>16
        slow = abs(float(pilot.velocity[0]))<.24
        self.stall = self.stall+1 if pushing and slow else 0
        # Accelerometer specific force less the gravity estimate in body axes.
        impact = pushing and float(sensors[2]-pilot.gravity[0].item()) < -5.
        if not self.cooldown and (impact or self.stall>=6):
            self.count += 1
            self.remaining = 48
            self.direction = 1. if prefer_right else -1.
            self.cooldown = 76
            self.stall = 0
        if self.remaining:
            self.phase = 1 if self.remaining>12 else 2
            self.remaining -= 1
            if self.phase==1:
                return (-1.,0.,0.)
            return (0.,.32,.75*self.direction)
        self.phase = 0
        return None

    def guard(self,action):
        # Contact can upset inertial speed estimation. Keep the retreat signed
        # and coast during reorientation instead of pushing back into coral.
        if self.phase==1:
            action[0] = min(action[0],-.55)
        elif self.phase==2:
            action[0] = 0.
        return action
