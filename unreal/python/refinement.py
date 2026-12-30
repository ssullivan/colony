"""Sparse octants and motion-based reinspection, in the odometry frame."""
from collections import deque
import numpy as np
import control_fast as fast

CORNERS = np.array([[i,j,k] for i in (-1,1) for j in (-1,1) for k in (-1,1)])*.25


def subdivide(parents,sizes,history):
    """Fuse independent ray hits and traversals. Never copy a parent vote."""
    centres = (parents[:,None]+sizes[:,None,None]*CORNERS).reshape(-1,3)
    side = np.repeat(sizes*.5,8)
    if fast.enabled('map'):
        return fast.octants(centres,side,history)
    hits,free = [],[]
    for origin,points in history:
        rays = points-origin
        if not len(rays):
            hits.append(np.zeros(len(side),bool))
            free.append(hits[-1])
            continue
        delta = centres[:,None]-origin
        half = side[:,None,None]*.5
        # Slab intersection on the observed segment, stopping short of the
        # surface. Missed octants remain unknown even inside a split cell.
        inv = 1/np.where(abs(rays)<1.e-9,1.e-9,rays)
        a,b = (delta-half)*inv,(delta+half)*inv
        enter = np.maximum(0,np.minimum(a,b).max(2))
        end = 1-side[:,None]*.75/np.maximum(.001,np.linalg.norm(rays,axis=1))
        leave = np.minimum(end,np.maximum(a,b).min(2))
        hit = ((abs(rays-delta)<half).all(2)).any(1)
        hits.append(hit)
        free.append((enter<leave).any(1)&~hit)
    hit,clear = np.sum(hits,0),np.sum(free,0)
    weight = np.clip(hit-.45*clear,-3,4)
    return centres,side,weight,hit+clear


class Sidestep:
    """Move the stereo rig laterally while the pilot retains heading control."""
    def __init__(self):
        self.start = -100
        self.side = 0
        self.motor = self.speed = self.demand = 0.
        self.stats = None

    @staticmethod
    def clear(points,side):
        x,y,z = points.T
        # Include stationary lateral strokes and a widening forward corridor.
        return not np.any((x>-.28)&(x<1.5)&(side*y>-.22)&(side*y<.43)&(abs(z)<.32))

    def steer(self,f):
        o = f.odom
        inspect = f.spatial.inspect
        self.stats = None
        self.demand = 0.
        safe = inspect.ray is not None and not f.focus.pursue and not f.escape.phase
        fix = getattr(inspect,"fix",None)
        if fix is not None:
            safe = safe and fix.ready
        age = o.tick-self.start
        if safe:
            points = np.concatenate((f.spatial.points.numpy(),f.map.points.numpy()))
            if age>=24 and o.tick>=18 and o.tick%3==0:
                prefer = -1 if inspect.ray[1]>=0 else 1
                for side in (prefer,-prefer):
                    if self.clear(points,side):
                        self.side = side
                        self.start = o.tick
                        if fix is not None:
                            fix.stroke = o.tick
                            fix.stats.update(phase="stroke",age=0,baseline=0.)
                        self.project = inspect.projects
                        self.right = o.R[:,1].copy()
                        self.origin = o.x.copy()
                        age = 0
                        break
        if self.side and age<18:
            offset = float((o.x-self.origin)@self.right)
            # Cut thrust before coasting past the 14 cm baseline.
            if (safe and self.project==inspect.projects and age<10
                    and self.clear(points,self.side)):
                remaining = .14-self.side*(offset+.24*float(o.v@self.right))
                self.demand = self.side*min(1.,max(0.,remaining/.055))
            self.stats = dict(start=self.start,side=self.side,offset=offset,
                              demand=self.demand)
        f.map.sway = (self.motor,self.speed,self.demand,max(0,10-age))

    def send(self,env,escape,course=None,sensors=None,yaw=0.):
        env.sway = 0. if escape else self.demand
        if course is not None:
            env.sway = course.step(sensors,yaw,escape=escape,inspect=self.stats is not None,
                                   demand=self.demand)
        if escape and self.stats:
            self.stats["demand"] = 0.
        self.motor,self.speed = fin_step(self.motor,self.speed,env.sway)


def fin_step(motor,speed,demand):
    # Same 90 ms actuator and lateral drag as the rigid hull, in SI units.
    motor = .57375*motor+.42625*demand
    return motor,speed+.05*(1.55*motor-speed*(3.+1.8*abs(speed)))/.9


class Inspect:
    def __init__(self):
        self.history = deque(maxlen=8)
        self.target = None
        self.until = self.cooldown = 0
        self.detail = np.empty((0,5))
        self.projects = self.views = self.confirmations = 0
        self.angle = 0.
        self.ray = None
        self.aim = None
        self.parent = None

    def scan(self,m,origin,points):
        self.history.append((origin.copy(),points.copy()))
        candidates = []
        for (xyz,w,age),size in zip(m.cells[1:],(.15,.5)):
            # Low-confidence surface calls and conflicting evidence near a
            # return are worth checking. Ignore weak rays into empty water.
            ids = np.where((age<=12)&(w>0)&(w<1.35))[0]
            if len(ids):
                body = (xyz[ids]-origin)@m.R
                radial = np.linalg.norm(body[:,1:],axis=1)
                valid = (body[:,0]>.6)&(body[:,0]<7)&(radial<.76*body[:,0])
                quality = abs(w[ids])+.04*age[ids]+.45*radial+.08*body[:,0]
                for i in np.argsort(quality)[:12]:
                    if valid[i]:
                        candidates.append((quality[i],xyz[ids[i]],size))
        candidates.sort(key=lambda v:v[0])
        self.candidates = candidates[:6]
        if self.target is not None:
            self.candidates = [self.parent]+[c for c in self.candidates if not np.array_equal(c[1],self.target)]
        self.detail = np.empty((0,5))
        if self.candidates:
            _,parents,sizes = zip(*self.candidates)
            c,s,w,count = subdivide(np.stack(parents),np.array(sizes),self.history)
            self.detail = np.column_stack((c,s,w))[count>0]

    def direct(self,o,protected,pursue,stats):
        origin = o.x+o.R@o.mount
        self.ray = self.aim = None
        if protected:
            self.target = None
            if stats is not None:
                stats.update(details=len(self.detail),investigations=self.projects,
                             viewpoints=self.views,supported=self.confirmations,angle=self.angle)
            return
        if o.tick%3==0 and self.target is not None:
            v = self.target-origin
            ray = v/max(1.e-6,np.linalg.norm(v))
            self.angle = float(np.degrees(np.arccos(np.clip(ray@self.first,-1,1))))
            if np.linalg.norm(origin-self.origin)>=.12 and self.angle>=3:
                self.views += 1
                # Record only a geometrically supported revisit as confirmed.
                points = self.history[-1][1]
                if np.any(np.linalg.norm(points-self.target,axis=1)<self.parent[2]):
                    self.confirmations += 1
                self.target = None
            elif o.tick>=self.until:
                self.target = None
        if self.target is None and o.tick%3==0 and o.tick>=self.cooldown and not pursue:
            for c in self.candidates:
                v = c[1]-origin
                if np.linalg.norm((v@o.R)[1:])<.22:
                    continue
                self.target = c[1].copy()
                self.parent = c
                self.origin = origin.copy()
                self.first = v/np.linalg.norm(v)
                self.angle = 0.
                self.until,self.cooldown = o.tick+12,o.tick+21
                self.projects += 1
                break
        if self.target is not None:
            v = (self.target-origin)@o.R
            if v[0]<.3 or np.linalg.norm(v[1:])>.85*v[0]:
                self.target = None
            else:
                self.ray = v/v[0]
                self.aim = np.degrees(np.arctan2(v[1:],v[0]))
        if stats is not None:
            stats.update(details=len(self.detail),investigations=self.projects,
                         viewpoints=self.views,supported=self.confirmations,angle=self.angle)
