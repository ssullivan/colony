"""Sensor-only first-contact decisions on top of the adaptive fish."""
from collections import deque
import numpy as np
import torch
from arrival import encounters,norm,unit,DT
from intercept_motion import Pulse
from strategic import orbit
from surface_aim import extrapolate,silhouette

# One row per schedule. Each suffix launches at maximum available effort.
DRIVE = np.array([0,1,1,1,2,2,2,2,3,3,4,4,4])
DELAY = np.array([0,6,16,32,5,10,18,30,5,11,5,11,22])
LABEL = ('launch','economy','brake','reverse','glide')
SCHEDULES = np.where(np.arange(50)<DELAY[:,None],
                     np.array([1.6,.8,0.,-.9,np.nan])[DRIVE,None],1.6)


def distances(e,horizon,shortfall=0.):
    v = e.forecast(SCHEDULES[:,:horizon])
    if horizon>50:
        t = np.arange(1,horizon-49)*DT
        decay = (.55+1.4*abs(e.limit-e.current))*e.scale/.9
        v = np.column_stack((v,e.limit+(v[:,-1:]-e.limit)*np.exp(-decay*t)))
    if shortfall:
        # A launch competes with clearance, braking and heading choices at
        # every replan. Discount only future powered travel after motor lag.
        powered = np.arange(horizon)-DELAY[:,None]-e.delay
        blend = 1.-np.exp(-np.maximum(0,powered)*DT/.45)
        v -= np.maximum(0.,v)*blend*shortfall
    return (.5*DT*(v+np.column_stack((np.full(len(v),e.speed),v[:,:-1])))).cumsum(1)


def fit_disk(c,odom,eyes):
    """Estimate physical radius with calibrated stereo range and angular extent."""
    p = c.meta
    if 'observation' not in p or not p.get('shape_in_frame'):
        return None
    f = odom.rig.focal
    estimates = []
    boxes = []
    for eye,side in zip(eyes,(-1,1)):
        origin = odom.x+odom.R@np.array([.12,side*odom.rig.baseline/2,.02])
        rotation = odom.R@odom.rig.camera(odom.pose,side).numpy()
        u = (p['observation']-origin)@rotation
        if u[0]<=.2:
            return None
        cx,cy = 127.5+f*u[1]/u[0],127.5-f*u[2]/u[0]
        guess = p['observed_radius']*f/u[0]
        boxes.append([float(cx),float(cy),float(guess),float(u[0])])
        disk = silhouette(eye,cx,cy,guess)
        if disk is None:
            continue
        r = disk[2]
        estimates.append(r*u[0]/np.hypot(f,r))
    # Retain the search windows for paired optical replay.
    p['outline_boxes'] = boxes
    if len(estimates)!=2 or abs(estimates[0]-estimates[1])>.035:
        return None
    return float(np.mean(estimates))


def clock_forecast(clock,now,t,size):
    if clock.period is None or clock.quality<.28 or now-clock.samples[-1][0]>min(clock.period,1.6):
        return None
    angle = (2*np.pi/clock.period)*(now+t)+clock.phase
    radius = (clock.center+clock.amplitude*np.sin(angle)).clip(.08,.65)
    cycle = clock.period if size=='minimum' else clock.period/2.
    target = 1.5*np.pi if size=='minimum' else 0.
    delay = ((target-angle)*clock.period/(2*np.pi)+.5*cycle)%cycle-.5*cycle
    return radius,delay


def size_forecast(primary,tracker,now,t,size):
    # The outer limb fit can fail against textured coral. The existing
    # stereo tracker has a noisier box-based radius. Require stronger
    # periodicity and a fresh fix before using it as a fallback.
    for clock,source in ((primary,'outline'),(tracker,'tracker')):
        if source=='tracker' and (clock.quality<.5 or not clock.samples or now-clock.samples[-1][0]>.75):
            continue
        curve = clock_forecast(clock,now,t,size)
        if curve is not None:
            return curve,source,clock
    return None


def paths(e,forward,centers,radii,ring,marks,shortfall=0.):
    """Predict launches with delayed steering and alternative aiming points."""
    dist = distances(e,len(centers),shortfall)
    ranges = norm(centers)
    # Start with a near-surface meeting time and compare early, centered
    # and leading aims. The swept hull below decides when contact occurs.
    feasible = dist>=ranges-.12-radii*(.22 if ring else .82)
    arrival = np.where(feasible.any(1),feasible.argmax(1),len(centers)-1)
    aim_tick = np.clip(arrival[:,None]+[-3,1,5],0,len(centers)-1).ravel()
    direction = centers[aim_tick].copy()
    if ring:
        side = direction[:,1:]
        side -= unit(side)*(.78*radii[aim_tick,None])
    if marks is not None:
        visible = (unit(-direction)*marks[aim_tick]).sum(1)>.4
        direction[visible] += marks[aim_tick[visible]]*radii[aim_tick[visible],None]
    course = unit(direction)
    turn = np.arccos((course@forward).clip(-1.,1.))
    t = (np.arange(len(centers))+1)*DT
    slip = np.minimum(t,.16+e.delay*DT+.5*turn[:,None]/e.yaw_limit)*max(0.,e.speed)
    raw = np.repeat(dist,3,axis=0)
    fish = raw[:,:,None]*course[:,None]+slip[:,:,None]*(forward-course)[:,None]
    return fish,direction,aim_tick


def window(target_normal,marks,omega):
    speed = np.linalg.norm(omega)
    if speed<.1:
        return np.zeros(len(marks)),.2
    axis = omega/speed
    perpendicular = np.cross(marks,target_normal)@axis
    parallel = (marks*target_normal).sum(1)-(marks@axis)*(target_normal@axis)
    return np.arctan2(perpendicular,parallel)/speed,np.clip(.34/speed,.08,.28)


def at_entry(delay,tick,eta):
    # The desired absolute time is (tick+1)*DT + delay. Entry is
    # interpolated inside that step, so an earlier entry leaves more time.
    return delay+((tick+1)*DT-eta)


def wait_budget(gap,speed,limit,ticks):
    # Reserve enough time for the final approach at a conservative
    # fraction of calibrated full speed and at least one more replan.
    pace = max(.1,min(limit,.5*limit+.25*max(0.,speed)))
    return float(max(0.,ticks*DT-max(0.,gap)/pace-.25))


class ArrivalDecision:
    def __init__(self,net):
        self.net = net
        self.clock = Pulse()
        self.centers = deque(maxlen=40)
        self.arc = None
        self.last_launch = -1000
        self.shortfall = .0
        self.sizes = deque(maxlen=36)
        self.armed = False
        self.last = -1000
        self.ring = deque(maxlen=15)

    def execution(self,e,now):
        # Compare requested launches with the tail command actually sent.
        # A tight size or angle window is sensitive to launch delays.
        if self.last_launch==now-1:
            loss = np.clip(1.-e.commands[-1],0.,1.)
            self.shortfall = .85*self.shortfall+.15*.45*loss
        else:
            self.shortfall *= .96
        return self.shortfall

    def moving(self,c,odom,strategy,n):
        p = c.meta
        now = odom.tick
        if 'observation' in p:
            self.ring.append(c.ring)
        if now%4==0 and len(strategy.obs)>=12:
            fit = orbit(strategy.obs,now)
            if fit and fit[1]>.48:
                self.last,self.arc = now,fit[0]
        lag = now-self.last
        if self.arc is not None and lag<=12:
            return self.arc[lag:lag+n]-odom.x
        if 'target_knots' not in p or p.get('age',1.)>.35:
            return None
        knots = np.vstack((p['position'],p['target_knots']))-odom.x
        return np.stack([np.interp(np.arange(1,min(n,50)+1),np.arange(11)*5,y)
                         for y in knots.T],1)

    @torch.inference_mode()
    def guide(self,c,odom,passage,eyes,strategy):
        e = passage.pilot.envelope
        p = c.meta
        spin = getattr(strategy,'surface',None)
        pulse = c.objective=='timed-touch'
        now = odom.tick
        if 'observation' in p:
            self.centers.append((now,p['observation']))
        if pulse or spin is not None:
            size = fit_disk(c,odom,eyes)
            if size is not None and .1<size<.6:
                if pulse:
                    self.clock.observe(now*DT,size,p['confidence'])
                else:
                    self.sizes.append(size)
                p['disk_radius'] = size
        if not self.centers or now-self.centers[-1][0]>16 or len(self.centers)<4:
            return
        remaining = getattr(strategy,'max_ticks',215)-now
        horizon = min(80,remaining)
        self.armed |= c.goal is not None
        if horizon<3 or not self.armed:
            return
        marks = phase = None
        ring = False
        if pulse or spin is not None:
            center = np.median([v for _,v in self.centers],axis=0)
            centers = np.tile(center-odom.x,(horizon,1))
            times = DT*np.arange(1,horizon+1)
            if pulse:
                forecast = size_forecast(self.clock,c.pulse,now*DT,times,c.size)
                if forecast is None:
                    return
                (radii,phase),source,clock = forecast
                p.update(disk_period=clock.period,disk_quality=clock.quality,clock_source=source)
            else:
                if not spin.samples or spin.omega is None:
                    return
                last,normal = spin.samples[-1]
                age = (now-last)*DT
                if age>2.5:
                    return
                marks = extrapolate(normal,spin.omega,age+times)
                # A rotating sphere has a constant size. Reliable full limbs
                # are preferable to clipped detections on final approach.
                radius = float(np.median(self.sizes)) if len(self.sizes)>=5 else c.radius
                radii = np.full(horizon,radius)
        else:
            centers = self.moving(c,odom,strategy,horizon)
            if centers is None:
                return
            ring = bool(self.ring and sum(self.ring)>len(self.ring)/2)
            radii = np.full(len(centers),c.radius)
        if norm(centers[0])>4.4 or centers[0,0]<-.15:
            return
        timed = pulse or marks is not None
        shortfall = self.execution(e,now) if timed else 0.
        fish,aim,at = paths(e,odom.R[:,0],centers,radii,ring,marks,shortfall)
        sigma = np.sqrt(sum(p.get('variance',[.2])))
        z,tick,normal = encounters(fish,centers,radii,ring,p.get('age',.8),sigma)
        x = torch.from_numpy(z)
        logits,offset = self.net(x)
        eta = np.maximum(DT,z[:,9]+offset.numpy())
        probability = logits.sigmoid().numpy()
        score = probability-.65*np.maximum(0.,z[:,8])-.05*eta
        quality = np.ones_like(score)
        if timed:
            if pulse:
                delay,width = at_entry(phase[tick],tick,z[:,9]),.055
            else:
                delay,width = window(normal,marks[tick],spin.omega)
                delay = at_entry(delay,tick,z[:,9])
                alignment = (marks[tick]*normal).sum(1).clip(-1.,1.)
                score -= .38*(1.-alignment)
            quality = self.net.utility(x,offset,x.new_tensor(delay),
                                       torch.full_like(offset,float(width))).sigmoid().numpy()
            score += probability*(1.6*quality-.55)
            score -= .35*np.minimum(1.,abs(delay-offset.numpy()))
            if pulse:
                # Do not wait for a phase outside the remaining swim. A
                # near miss at the horizon should not outscore a true entry.
                desired = delay+z[:,9]
                possible = (desired>0.) & (desired<=remaining*DT)
                score -= .85*(~possible)+.48*(1.-z[:,13])
                score -= .4*np.minimum(1.,abs(delay-offset.numpy()))
                # Reserve travel time to the requested radius at the next
                # feasible opportunity. Require progress before the last
                # window even if future full-effort travel looks achievable.
                radius = clock.center-(clock.amplitude if c.size=='minimum' else 0.)
                gap = norm(centers[0])-radius-.14
                wait = wait_budget(gap,e.speed,e.limit,remaining)
                p['wait_budget_s'] = wait
                hold = DT*np.repeat(DELAY,3)
                score -= 2.*np.maximum(0.,hold-wait)
                score -= np.maximum(0.,eta-remaining*DT)
            else:
                # A later pass of the mark only helps if we can still
                # reach it. Allow for slower travel after replanning.
                gap = norm(centers[0])-radii[0]-.14
                wait = wait_budget(gap,e.speed,e.limit,remaining)
                hold = DT*np.repeat(DELAY,3)
                score -= 2.*np.maximum(0.,hold-wait)
                score -= .9*(1.-z[:,13])
                score -= np.maximum(0.,eta-remaining*DT)
                p.update(wait_budget_s=wait,mark_radius=float(radii[0]))
        # Keep a trajectory gradient for near misses. Do not choose a
        # late launch after its predicted first impact or beyond the trial.
        score -= .035*abs(at-tick)*DT
        score -= .025*np.repeat(DELAY>0,3)
        score[np.repeat(DELAY,3)>tick] -= 1.5
        k = int(score.argmax())
        if z[k,8]>.7 or eta[k]<.055:
            return
        drive = int(DRIVE[k//3])
        delay_ticks = int(DELAY[k//3])
        per_drive = np.array([score.reshape(-1,3)[DRIVE==i].max() for i in range(5)])
        # Replace the nominal cruise prior. Obstacle and map checks still
        # score every heading after these bounded drive preferences.
        scale = 7.
        if timed:
            p['launch_shortfall'] = float(shortfall)
            if drive==0:
                self.last_launch = now
            scale += 5.*shortfall
        c.cost = np.clip(scale*(per_drive.max()-per_drive),0.,7.)
        strength = float(np.clip(1.-max(0.,z[k,8]),.35,1.))
        point = odom.x+aim[k]
        c.goal = point if c.goal is None else c.goal+strength*(point-c.goal)
        passage.crossing = (LABEL[drive],aim[k]@odom.R,float(eta[k]),strength,
                            float(eta[k]),e.limit/e.nominal,drive,4.)
        p.update(goal=c.goal.tolist(),meeting_point=point.tolist(),strategy=LABEL[drive],
                 launch=int(now+delay_ticks),deadline=int(now+round(eta[k]/DT)),
                 cost=c.cost.tolist(),fish_knots=(fish[k,4::5]+odom.x).tolist(),
                 target_knots=(centers[4::5]+odom.x).tolist(),
                 arrival=dict(probability=float(probability[k]),quality=float(quality[k]),
                              first_s=float(eta[k]),offset_s=float(offset[k]),
                              drive=drive,margin=float(z[k,8]),candidates=len(score)))
