"""Optional surface-memory and first-contact controllers. No worker labels."""
from collections import deque
import math
import numpy as np

from strategic import DT,HORIZON
from surface_aim import SurfaceAim,extrapolate,unit,silhouette
from rotation_memory import HALF,RotationMemory,binocular_mark

ARMS = {'H':(False,False),'R':(True,False),'W':(False,True),'B':(True,True)}
# Balanced starting positions and predecessors, with the same frozen fish.
ORDER = ('HRBW','RWHB','WBRH','BHWR')
NAMES = ('launch','economy','wait','reverse','glide')
DRIVES = np.array([1.6,.8,0.,-.9,np.nan])
NOSE = .14


def first_crossing(distance,radius,nose=NOSE):
    """First overlapping hull sample, also valid for a moving surface."""
    mask = distance<=nose+np.asarray(radius)
    return np.where(mask.any(-1),mask.argmax(-1),-1)


def schedules(e,horizon,locked=None):
    if getattr(e,'fast_launch',False):
        from launch_physics import bank
        cache = bank(e)
        key = (horizon,locked)
        if key in cache.table:
            cache.hits += 1
            return cache.table[key]
        cache.table[key] = _schedules(e,horizon,locked,cache)
        return cache.table[key]
    return _schedules(e,horizon,locked)


def _schedules(e,horizon,locked,cache=None):
    # A hold uses active zero-speed control. Model the entire delay before
    # launch, including already-issued motor commands, even for long waits.
    delay = np.r_[0,8,8,16,6,np.arange(2,horizon-4,3)]
    drive = np.r_[0,1,4,4,3,np.full(len(delay)-5,2,dtype=int)]
    if locked is not None:
        mode,ticks = locked
        drive = np.r_[drive,mode]
        delay = np.r_[delay,ticks]
    # All holds have an identical prefix. After settling, extend a zero-speed
    # hold and reuse its full-thrust transient shifted to the candidate launch.
    length = min(horizon,70)
    if horizon<=length:
        speed = e.forecast(np.where(np.arange(horizon)<delay[:,None],DRIVES[drive,None],1.6))
        if cache is not None:
            cache.remember(drive,delay,speed)
    else:
        cutoff = 36
        short = np.minimum(delay,cutoff)
        # Long holds share the same forecast until we shift the launch.
        # Simulate each distinct (drive, short delay) just once.
        _,rows,index = np.unique(drive*(cutoff+1)+short,return_index=True,return_inverse=True)
        u = np.where(np.arange(length)<short[rows,None],DRIVES[drive[rows],None],1.6)
        v = e.forecast(u)
        if cache is not None:
            cache.remember(drive[rows],short[rows],v)
        tail_t = DT*np.arange(1,horizon-length+1)
        rate = (.55+1.4*abs(e.limit-e.current))*e.scale/.9
        v = np.column_stack((v,e.limit+(v[:,-1:]-e.limit)*np.exp(-rate*tail_t)))
        ticks = np.arange(horizon)
        shift = np.minimum((delay-short)[:,None],np.maximum(0,ticks-cutoff+1))
        speed = v[index[:,None],ticks-shift]
    reach = np.cumsum((speed+np.column_stack((np.full(len(speed),e.speed),speed[:,:-1])))*(.5*DT),1)
    return drive,delay,reach


def options(e,R,relative,radius,horizon,motion,locked=None,timing=None):
    """Compare center and tangential entries against the forecast at impact."""
    drive,delay,reach = schedules(e,horizon,locked)
    axis = unit(relative)
    right = unit(np.cross([0.,0.,1.],axis))
    up = np.cross(axis,right)
    offsets = np.stack([np.zeros(3),.13*right,-.13*right,.12*up,-.12*up])
    direction = relative+offsets
    direction /= np.linalg.norm(direction,axis=1,keepdims=True)
    # Initial heading persists during motor delay and turn-in. Lateral slip
    # comes from the measured IMU and the current estimate, in body axes.
    times = DT*np.arange(1,horizon+1)
    turn = np.arccos((direction@R[:,0]).clip(-1,1))
    lag = e.delay*DT+.15+.5*turn/max(.25,e.yaw_limit)
    drift = np.clip(e.side_current*times+(e.side-e.side_current)*np.minimum(.24,times),-.12,.12)
    blend = np.minimum(1.,lag[:,None]/times)
    # Compute one component at a time, retaining only scalar distances
    # until the first crossing identifies the required 3D points.
    forward = direction[:,None,:]+blend[:,:,None]*(R[:,0]-direction[:,None,:])
    slip = drift[:,None]*R[:,1]
    squared = 0.
    for k in range(3):
        delta = relative[k]-(reach[:,None,:]*forward[None,:,:,k]+slip[:,k])
        squared += delta*delta
    gap = np.sqrt(squared)
    tick = first_crossing(gap,radius)
    valid = (tick>=0)&(tick>=delay[:,None])
    idx = np.maximum(0,tick)
    prior = np.where(idx>0,np.take_along_axis(gap,np.maximum(0,idx-1)[...,None],axis=2)[...,0],
                     np.linalg.norm(relative))
    at = np.take_along_axis(gap,idx[...,None],axis=2)[...,0]
    step = np.maximum(1.e-6,prior-at)
    eta = DT*(idx+np.clip((prior-radius-NOSE)/step,0.,1.))
    a,b = np.ogrid[:len(drive),:len(offsets)]
    entry = reach[a,idx][...,None]*forward[b,idx]+slip[idx]-relative
    normal = entry/np.maximum(.001,np.linalg.norm(entry,axis=2,keepdims=True))
    n,w,sigma,rate_error = motion
    if timing is not None:
        from tilted_contact import correction
        eta = np.maximum(DT*(delay[:,None]+1),eta+correction(timing,eta-delay[:,None]*DT,w,radius))
        valid &= eta<=horizon*DT
    marks = extrapolate(n,w,eta)
    error = np.arccos((marks*normal).sum(2).clip(-1.,1.))
    # Approximate angular spread from rotation, launch delay and steering.
    spread = np.sqrt(sigma**2+(rate_error*eta)**2+(.08*np.linalg.norm(w))**2+.105**2)
    chance = (1.-np.exp(-.5*(HALF/spread)**2))*np.exp(-.5*error**2/(spread**2+.08**2))
    score = chance-.025*eta-.13*error-.025*(np.arange(len(offsets))!=0)
    score -= .015*(drive[:,None]==3)
    score[~valid] = -np.inf
    return score,eta,error,chance,offsets,drive,delay,marks,normal


class ContactAim(SurfaceAim):
    def __init__(self,memory,planning,limit,timing=None):
        super().__init__()
        self.memory = RotationMemory() if memory else None
        self.planning = planning
        self.limit = limit
        self.timing = timing
        self.centers = deque(maxlen=48)
        self.radii = deque(maxlen=45)
        self.anchor = None
        self.size = None
        self.launch = self.meet = self.drive = self.intent = None
        self.committed = False
        self.next_check = 0
        self.wait_start = None
        self.bad_center = 0

    def localize(self,p,odom):
        if 'observation' not in p:
            return
        x = np.asarray(p['observation'])
        if self.anchor is not None and np.linalg.norm(x-self.anchor)>.85:
            self.bad_center += 1
            if self.bad_center>=12 and p.get('shape_in_frame'):
                self.__init__(self.memory is not None,self.planning,self.limit,self.timing)
            return
        self.bad_center = 0
        # Near the sphere a clipped or misidentified rim often shrinks. Retain
        # the size and inertial center measured during the unobstructed approach.
        if p.get('shape_in_frame') and 'boundary' in p and .1<p.get('observed_radius',0)<.6:
            if self.size is None or abs(p['observed_radius']-self.size)<.15*self.size:
                self.radii.append(p['observed_radius'])
                self.size = float(np.median(self.radii))
        if len(self.centers)<8 or ('boundary' in p and p.get('shape_in_frame')
                                    and np.linalg.norm(x-odom.x)>2.6):
            self.centers.append(x)
            self.anchor = np.median(self.centers,axis=0)

    def locate_rim(self,odom,eyes):
        # Reacquire the stationary object at its remembered position. This
        # search uses only projected angular size, pose and observed edges.
        if self.anchor is None or self.size is None or len(self.radii)<3:
            return None
        pair = []
        f = odom.rig.focal
        for image,side in zip(eyes,(-1,1)):
            R = odom.R@odom.rig.camera(odom.pose,side).numpy()
            rel = (self.anchor-odom.x-odom.R@np.array([.12,side*odom.rig.baseline/2,.02]))@R
            if rel[0]<self.size*1.7:
                return None
            u,v,r = 127.5+f*rel[1]/rel[0],127.5-f*rel[2]/rel[0],f*self.size/math.sqrt(rel[0]**2-self.size**2)
            disk = silhouette(image,u,v,r)
            if disk is None or abs(disk[2]/r-1.)>.22:
                return None
            pair.append(disk)
        from boundary import stereo_ok
        return pair if stereo_ok(np.array(pair)) else None

    def observe(self,c,odom,eyes):
        p = c.meta
        self.localize(p,odom)
        if self.memory is None:
            super().observe(c,odom,eyes)
            return
        now = odom.tick
        self.center = self.anchor
        if 'observation' in p:
            self.last_center = now
        boxes = p.get('boundary')
        if boxes is None or (self.size and abs(p.get('observed_radius',0)-self.size)>.23*self.size):
            boxes = self.locate_rim(odom,eyes)
            if boxes:
                p['recovered_rim'] = np.asarray(boxes).tolist()
                self.last_center = now
        if boxes is not None:
            fix = self.find_mark(eyes,boxes,odom)
            if fix is not None:
                n,quality = fix
                p['mark_quality'] = quality
                if self.memory.update(now,n,quality):
                    p['patch_normal'] = n.tolist()
                    self.samples.append((now,n))
        state = self.memory.state(now)
        if state:
            n,w,sigma,rate = state
            p.update(memory_mark=n.tolist(),memory_sigma=float(sigma),
                     memory_rates=len(self.memory.hypotheses),memory_rate_error=rate)
            if self.center is not None:
                p['visible_prediction'] = float(n@unit(odom.x-self.center))

    def find_mark(self,eyes,boxes,odom):
        return binocular_mark(eyes,boxes,odom.rig,odom.pose,odom.R)

    def motion(self,tick):
        if self.memory is None:
            return super().motion(tick)
        state = self.memory.state(tick)
        if not state or self.center is None:
            return None
        n,w,_,_ = state
        age = (tick-self.memory.last)*DT
        return extrapolate(n,w,-age),w,age

    def estimate(self,now):
        if self.memory is not None:
            return self.memory.state(now)
        m = super().motion(now)
        if m is None:
            return None
        n,w,age = m
        return extrapolate(n,w,age),w,.11+.12*age,.13

    def guide(self,c,odom,passage):
        if not self.planning:
            return super().guide(c,odom,passage)
        if self.anchor is None or len(self.centers)<4:
            return
        now = odom.tick
        e = passage.pilot.envelope
        p = c.meta
        radius = self.size or c.radius
        relative = self.anchor-odom.x
        distance = np.linalg.norm(relative)
        axis = unit(relative)
        stop = e.measures['stop_m'] or 0.
        margin = distance-radius-NOSE-stop
        remaining = self.limit-now+1
        motion = self.estimate(now)
        if motion:
            n,w,sigma,rate = motion
            p.update(patch_omega=w.tolist(),patch_age_s=(now-self.samples[-1][0])*DT,
                     patch_sigma=float(sigma),predicted_mark=n.tolist())
        p.update(mark_center=self.anchor.tolist(),mark_radius=radius,stopping_margin=float(margin))
        if relative@odom.R[:,0]<-.05:
            return
        # Keep the entire sphere in view and decide before braking becomes
        # impossible. Use short feedback between more expensive schedule scans.
        if distance>3.4+stop and not self.committed:
            self.issue(c,odom,passage,0,'approach',np.zeros(3),None,None)
            return
        if now>=self.next_check and not self.committed:
            self.next_check = now+3
            self.choose(odom,e,relative,radius,remaining,motion,p,margin)
        if not self.committed and self.launch is not None and now>=self.launch:
            self.before_launch(c,odom,passage,remaining,margin)
        if self.launch is not None and now>=self.launch:
            self.committed = True
        if self.committed:
            # Steer continuously toward the selected entry, even if blind
            # during the last few body lengths. Keep the chosen launch time.
            if self.meet is not None and motion is not None:
                n,w,_,_ = motion
                future = extrapolate(n,w,max(0.,self.meet-now)*DT)
                if future@(-axis)>.8:
                    aim = radius*(future-axis*(future@axis))
                    self.intent = .86*self.intent+.14*aim
            self.issue(c,odom,passage,0,'launch',self.intent,self.launch,self.meet)
        else:
            drive = self.drive if self.launch is not None else 2
            self.issue(c,odom,passage,drive,NAMES[drive],self.intent if self.intent is not None
                       else np.zeros(3),self.launch,self.meet)

    def before_launch(self,c,odom,passage,remaining,margin):
        """Optional check on the actual release exposure, before thrust is issued."""
        pass

    def proposals(self,odom,e,relative,radius,horizon,motion,locked):
        return options(e,odom.R,relative,radius,horizon,motion,locked,self.timing)

    def choose(self,odom,e,relative,radius,remaining,motion,p,margin):
        now = odom.tick
        horizon = min(HORIZON,remaining)
        # Do not sacrifice the last possible approach to unlimited waiting.
        last_chance = horizon*DT<max(.1,np.linalg.norm(relative)-radius-NOSE)/max(.3,e.limit)+1.25
        if last_chance or margin<.09:
            self.launch,self.meet,self.intent = now,now+horizon,np.zeros(3)
            p['release_reason'] = 'time limit' if last_chance else 'inside stopping distance'
            return
        if motion is None or motion[2]>.58 or motion[3]>.65:
            self.launch = self.meet = self.drive = self.intent = None
            p['holding_reason'] = 'reacquire'
            return
        locked = (self.drive,self.launch-now) if self.launch is not None and self.launch>now else None
        score,eta,error,chance,offsets,drive,delay,marks,normals = self.proposals(
            odom,e,relative,radius,horizon,motion,locked)
        if not np.isfinite(score).any():
            self.launch = self.meet = self.drive = self.intent = None
            return
        j,k = np.unravel_index(score.argmax(),score.shape)
        if locked:
            m = int(score[-1].argmax())
            if score[-1,m]>=score[j,k]-.08 and chance[-1,m]>.25:
                j,k = -1,m
            else:
                p['release_revision'] = 'window shifted'
        p.update(contact_probability=float(chance[j,k]),contact_error=float(error[j,k]),
                 contact_tests=int(score.size),forecast_normal=marks[j,k].tolist(),
                 impact_normal=normals[j,k].tolist(),opportunities=dict(tested=int(score.size),
                 reachable=int(np.isfinite(score).sum())))
        if chance[j,k]<.24 or error[j,k]>HALF:
            self.launch = self.meet = self.drive = self.intent = None
            p['holding_reason'] = 'uncertain return'
            return
        if self.timing is not None:
            p['adjusted_touch_s'] = float(eta[j,k])
        self.drive = int(drive[j])
        self.launch = now+int(delay[j])
        self.meet = now+max(1,round(float(eta[j,k])/DT))
        self.intent = offsets[k].copy()

    def issue(self,c,odom,passage,drive,name,offset,launch,meet):
        # Replace the cruise prior. Leave collision, learned obstacle, spatial
        # memory and escape penalties in the existing trajectory competition.
        now = odom.tick
        e = passage.pilot.envelope
        point = self.anchor+offset
        c.goal = point
        c.cost = np.full(5,5.)
        c.cost[drive] = 0.
        eta = max(DT,(meet-now)*DT) if meet is not None else np.linalg.norm(point-odom.x)/max(.3,e.limit)
        passage.crossing = (name,(point-odom.x)@odom.R,eta,.95,eta,e.limit/e.nominal,drive,4.)
        p = c.meta
        for key in ('launch','deadline'):
            p.pop(key,None)
        p.update(strategy=name,goal=point.tolist(),meeting_point=point.tolist(),surface_drive=drive,
                 cost=c.cost.tolist(),surface_state='holding' if name=='wait' else name)
        if launch is not None:
            p.update(launch=int(launch),deadline=int(meet))
        if name=='wait':
            if self.wait_start is None:
                self.wait_start = now
            p['wait_elapsed'] = (now-self.wait_start+1)*DT
        else:
            self.wait_start = None
