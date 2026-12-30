"""Sensor-only moving-mark factorial. Labels and scoring live in separate modules."""
import ctypes
from functools import lru_cache
import time

import numpy as np
from control_fast import library
from moving_contact import MovingContactAim
from rotating_contact import ContactAim,DT,HALF,NOSE,first_crossing,schedules,extrapolate,unit
from tilted_contact import correction

# L is the frozen tilted-timing pilot. Each controller occupies every
# position twice and follows every other controller equally often.
FACTORS = {'L':(False,False),'P':(True,False),'S':(False,True),'C':(True,True)}
ORDER = ('LPCS','PSLC','SCPL','CLSP','SCPL','CLSP','LPCS','PSLC')


@lru_cache(None)
def kernel():
    try:
        fn = library().swept_hull
    except AttributeError as exc:
        raise RuntimeError('Rebuild the native control library with build-control.cmd') from exc
    i,p = ctypes.c_int,ctypes.c_void_p
    fn.argtypes = [i,i,i,ctypes.c_double,p,p,p]
    fn.restype = None
    return fn


def sweep(poses,up,radius,ring):
    """Paths of [relative position, heading], including time zero."""
    a = np.ascontiguousarray(poses,dtype=np.float64)
    u = np.ascontiguousarray(up,dtype=np.float64).reshape(3)
    if a.ndim<2 or a.shape[-1]!=6 or a.shape[-2]<2 or radius<=0:
        raise ValueError('Expected time samples of hull centers and headings')
    result = np.empty((*a.shape[:-2],4),dtype=np.float64)
    kernel()(result.size//4,a.shape[-2]-1,int(ring),radius,u.ctypes.data,
             a.ctypes.data,result.ctypes.data)
    return result


def retime(reach,delay,raw,adjusted):
    """Warp only powered progress. Leave every pre-launch sample untouched."""
    steps = np.arange(1,reach.shape[1]+1)
    duration = np.maximum(DT,raw-delay*DT)
    scale = duration/np.maximum(DT,adjusted-delay*DT)
    clock = steps+(scale-1.)[:,None]*np.maximum(0,steps-delay[:,None])
    index = np.minimum(clock.astype(int),reach.shape[1]-1)
    extended = np.column_stack([np.zeros(len(reach)),reach])
    rows = np.arange(len(reach))[:,None]
    start = extended[rows,index]
    mapped = start+(extended[rows,index+1]-start)*(clock-index)
    return np.where(steps<=delay[:,None],reach,mapped)


def surface_lanes(aims,marks,radius,ring):
    """Center of paint, two inside-edge paths, lateral setup and a center fallback."""
    if ring:
        tangent = np.column_stack((np.zeros(len(marks)),-marks[:,2],marks[:,1]))
        middle = .78*radius*marks
        left,right = (.78*radius*(marks*np.cos(.21)+s*tangent*np.sin(.21)) for s in (-1,1))
        return np.stack([middle,left,right,.88*radius*marks,.68*radius*marks],axis=1)
    facing = -aims/np.maximum(.001,np.linalg.norm(aims,axis=1,keepdims=True))
    toward = facing-(marks*facing).sum(1,keepdims=True)*marks
    toward /= np.maximum(.001,np.linalg.norm(toward,axis=1,keepdims=True))
    side = np.cross(marks,toward)
    # Project onto the plane perpendicular to the approaching fish.
    def tangent(direction):
        return radius*(direction-(direction*facing).sum(1,keepdims=True)*facing)
    return np.stack([tangent(marks),tangent(.96*marks+.28*toward),
                     tangent(.97*marks-.23*side),tangent(.97*marks+.23*side),
                     np.zeros_like(marks)],axis=1)


def crossings(reach,turn,targets,direction,odom,drift,radius,ring,refine,fast=False):
    """Shared trajectory assumptions. Only the collision model changes here."""
    horizon = len(targets)-1
    times = DT*np.arange(1,horizon+1)
    if fast and refine:
        import launch_physics as native
        pose = native.paths(odom.R,reach,turn,direction,targets,times,drift)
        contact = native.sweep(pose,odom.R[:,2],radius,ring)
        return contact[...,0]*DT,contact[...,1:]
    a = np.minimum(1.,turn[...,None]/times)
    forward = odom.R[:,0]
    # Retain the pilot's delay approximation for position. The hull turns
    # toward the requested heading as the path sheds its initial lag.
    if refine:
        pose = np.empty((*turn.shape,horizon+1,6))
        pose[:,:,0,:3] = -targets[0]
        pose[:,:,0,3:] = forward
        turning = np.minimum(1.,times/np.maximum(.05,turn[...,None]*2.))
        for k in range(3):
            desired = direction[:,:,None,k]
            bearing = desired+a*(forward[k]-desired)
            pose[:,:,1:,k] = reach[:,None,:]*bearing+drift*odom.R[k,1]-targets[1:,k]
            pose[:,:,1:,3+k] = forward[k]+turning*(desired-forward[k])
        contact = sweep(pose,odom.R[:,2],radius,ring)
        return contact[...,0]*DT,contact[...,1:]
    def component(k):
        v = direction[:,:,None,k]
        return (reach[:,None,:]+NOSE)*(v+a*(forward[k]-v))+drift*odom.R[k,1]-targets[1:,k]
    x,y,z = (component(k) for k in range(3))
    distance = np.hypot(x,np.hypot(y,z)-(.78*radius if ring else 0.))
    tick = first_crossing(distance,radius*(.22 if ring else 1.),nose=0.)
    rows,cols = np.ogrid[:len(reach),:turn.shape[1]]
    xyz = np.stack([v[rows,cols,np.maximum(0,tick)] for v in (x,y,z)],axis=-1)
    return np.where(tick<0,-1.,(tick+1)*DT),xyz


class StudyAim(MovingContactAim):
    def __init__(self,arm,limit,timing):
        super().__init__(True,True,limit,timing)
        self.refine,self.steer = FACTORS[arm]
        self.profile = {}
        self.lane = 0
        self.selected = None
        self.last_offset = None

    def observe(self,c,odom,eyes):
        self.profile = {}
        begin = time.perf_counter()
        super().observe(c,odom,eyes)
        self.profile['surface_observe'] = (time.perf_counter()-begin)*1000
        c.meta['study_ms'] = self.profile

    def localize(self,p,odom):
        start = time.perf_counter()
        super().localize(p,odom)
        self.profile['center_fit'] = (time.perf_counter()-start)*1000

    def find_mark(self,eyes,boxes,odom):
        start = time.perf_counter()
        result = super().find_mark(eyes,boxes,odom)
        self.profile['mark_fit'] = (time.perf_counter()-start)*1000
        return result

    def guide(self,c,odom,passage):
        start = time.perf_counter()
        super().guide(c,odom,passage)
        self.profile['surface_guide'] = (time.perf_counter()-start)*1000
        if self.selected is not None and self.meet is not None:
            c.meta['selected_entry'] = self.selected

    def choose(self,odom,e,relative,radius,remaining,motion,p,margin):
        t = time.perf_counter()
        self.selected = None
        super().choose(odom,e,relative,radius,remaining,motion,p,margin)
        self.profile['schedule'] = (time.perf_counter()-t)*1000
        if self.meet is not None and 'impact_normal' in p:
            self.selected = dict(tick=odom.tick,normal=p['impact_normal'],mark=p['forecast_normal'],
                                 chance=p['contact_probability'],deadline=int(self.meet))
            if self.steer:
                self.lane = int(self.intent[0])
                self.intent = np.zeros(3)

    def proposals(self,odom,e,relative,radius,horizon,motion,locked):
        if not self.refine and not self.steer:
            return super().proposals(odom,e,relative,radius,horizon,motion,locked)
        n,w,sigma,rate_error = motion
        drive,delay,reach = schedules(e,horizon,locked)
        times = DT*np.arange(horizon+1)
        targets = self.path.at(odom.tick,times)-odom.x
        size = radius*(.22 if self.ring else 1.)
        initial = first_crossing(np.linalg.norm(relative)-reach,size)
        raw = (1+np.where(initial>=0,initial,horizon-1))*DT
        guess = np.maximum(DT,raw+correction(self.timing,raw-delay*DT,w,radius))
        aims = self.path.at(odom.tick,guess)-odom.x
        marks = extrapolate(n,w,guess)
        if self.steer:
            lanes = surface_lanes(aims,marks,radius,self.ring)
            offsets = np.zeros((lanes.shape[1],3))
            offsets[:,0] = np.arange(len(offsets))
        else:
            axis = unit(relative)
            right = unit(np.cross([0.,0.,1.],axis))
            up = np.cross(axis,right)
            offsets = np.array([np.zeros(3),.10*right,-.10*right,.10*up,-.10*up])
            lanes = offsets[None]
            if self.ring:
                aims += .78*radius*marks
        direction = aims[:,None]+lanes
        direction /= np.maximum(.001,np.linalg.norm(direction,axis=-1,keepdims=True))
        angle = np.arccos((direction@odom.R[:,0]).clip(-1,1))
        lag = e.delay*DT+.15+.5*angle/max(.25,e.yaw_limit)
        t = times[1:]
        drift = np.clip(e.side_current*t+(e.side-e.side_current)*np.minimum(.24,t),-.12,.12)
        if self.refine:
            reach = retime(reach,delay,raw,guess)
        eta,normal = crossings(reach,lag,targets,direction,odom,drift,radius,self.ring,self.refine,
                                    getattr(e,'fast_launch',False))
        valid = eta>delay[:,None]*DT
        eta = np.maximum(DT,eta)
        if not self.refine:
            eta = np.maximum(DT*(delay[:,None]+1),eta+correction(self.timing,eta-delay[:,None]*DT,w,radius))
        valid &= eta<=horizon*DT
        if self.ring:
            normal[:,:,0] = 0.
        normal /= np.maximum(.001,np.linalg.norm(normal,axis=-1,keepdims=True))
        marks = extrapolate(n,w,eta)
        error = np.arccos((marks*normal).sum(2).clip(-1.,1.))
        spread = np.sqrt(sigma**2+(rate_error*eta)**2+(.08*np.linalg.norm(w))**2+.105**2)
        if self.steer:
            # Short arcs and long blind extrapolations widen the center cone.
            age = (odom.tick-self.path.history[-1][0])*DT
            center = np.minimum(.35,.04+.025*eta+.05*age)
            spread = np.hypot(spread,center)
            valid &= eta>=lag
        chance = (1.-np.exp(-.5*(HALF/spread)**2))*np.exp(-.5*error**2/(spread**2+.08**2))
        score = chance-.025*eta-.13*error-.025*(np.arange(len(offsets))!=0)
        score[~valid] = -np.inf
        return score,eta,error,chance,offsets,drive,delay,marks,normal

    def issue(self,c,odom,passage,drive,name,offset,launch,meet):
        if not self.steer or meet is None or name=='wait':
            return super().issue(c,odom,passage,drive,name,offset,launch,meet)
        ahead = max(0.,min(9.,(meet-odom.tick)*DT))
        center = self.path.at(odom.tick,ahead)
        state = self.estimate(odom.tick)
        if state is not None:
            mark = extrapolate(*state[:2],ahead)
            lanes = surface_lanes((center-odom.x)[None],mark[None],self.size or c.radius,self.ring)
            self.last_offset = lanes[0,self.lane]
            c.meta.update(aim_lane=self.lane,aim_mark=mark.tolist(),aim_center=center.tolist())
        target = center-self.anchor
        if self.last_offset is not None:
            target += self.last_offset
        ContactAim.issue(self,c,odom,passage,drive,name,target,launch,meet)
