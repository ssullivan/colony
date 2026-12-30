"""An optional sensor-only interception layer for multi-opening school checkpoints."""
import time
import numpy as np
import torch

from dragonfly import projected_paths, attention, look_ahead
from intercept_motion import Movement, Pulse
from swim_timing import features, estimate, adjusted_lead, calibrated_windows
from rim_detector import prepare, peaks, disparity, load_detector


class EarlyOutline:
    """One detector job's optional fit. Association still uses all stereo pairs."""
    def __init__(self,eyes,peaks,net):
        from hybrid import candidates
        self.eyes = eyes
        self.peaks = peaks
        self.boxes = peaks[:,0,:3].copy()
        self.options = candidates(net,eyes,self.boxes)

    def matches(self,eyes,left,right):
        return (self.eyes is eyes and np.array_equal(self.boxes[0],left[:3])
                and np.array_equal(self.boxes[1],right[:3]))


def options(parser):
    parser.add_argument('--objective',choices=('pursuit','touch','timed-touch'),default='pursuit')
    parser.add_argument('--size',choices=('minimum','medium'))
    parser.add_argument('--interceptor',type=str)


def configure(state,objective,size,boundary=None,selector=None):
    if (objective=='timed-touch')!=(size is not None):
        raise ValueError('Use --size minimum or medium only with --objective timed-touch')
    if state is None:
        if objective!='pursuit':
            raise ValueError('A trained interceptor is required for contact objectives')
        return None
    weights = [p.numpy() for p in state.get('timing',())]
    config = load_detector(state),objective,size,state['drive'],weights,state.get('attention_mode','legacy')
    if 'swim_timing' in state:
        heads = {k:[p.numpy() for p in params] for k,params in state['swim_timing'].items()}
        config = (*config,heads)
    if boundary is None and 'boundary' in state:
        from boundary import frozen
        boundary = frozen(state['boundary'])
    if selector is None and 'hybrid' in state:
        from hybrid import Selector
        selector = Selector(state['hybrid'])
    if boundary is None:
        if selector is not None:
            raise ValueError('The hybrid selector requires a frozen boundary network')
        return config
    config = (*config,None,boundary) if len(config)==6 else (*config,boundary)
    return config if selector is None else (*config,selector)


class Interceptor:
    def __init__(self,config):
        self.detector,self.objective,self.size,self.drive,self.weights,self.mode = config[:6]
        self.timing = config[6] if len(config)>6 else None
        # 'shape' is the original combined checkpoint format.
        self.predictive = self.mode in ('predictive','shape')
        self.shape_aware = self.mode in ('stereo','shape')
        if self.mode not in ('legacy','predictive','stereo','shape'):
            raise ValueError('Unknown attention mode')
        self.boundary = config[7] if len(config)>7 else None
        self.selector = config[8] if len(config)>8 else None
        self.acquiring = True
        self.misses = 0
        self.track = Movement()
        self.pulse = Pulse()
        self.meta = {}
        self.radius = .32
        self.ring = False
        self.goal = self.cost = None
        self.confidence = 0.
        self.previous = None
        self.speed = 0.
        self.last_pixel = None

    def full_sampling(self):
        # On a long gap also probe the pooled scale in case a large
        # object reentered the view too close for the full-scale detector.
        return self.boundary is not None and self.acquiring and (self.misses+1)%5!=0

    def detect(self,eyes):
        return peaks(self.detector(prepare(eyes,self.full_sampling()))).numpy()

    def detect_and_fit(self,eyes):
        detected = self.detect(eyes)
        if (self.selector is None or self.boundary is None or not detected.shape[1]
                or min(detected[:,0,3])<.18):
            return detected
        return EarlyOutline(eyes,detected,self.boundary)

    def sample_next(self):
        if 'observation' not in self.meta:
            self.misses += 1
            if self.misses>=3:
                self.acquiring = True
            return
        self.misses = 0
        diameter = self.meta['diameter_px']
        if diameter>=36.:
            self.acquiring = False
        elif diameter<=26.:
            self.acquiring = True

    def measure(self,odom,eyes,t,candidates=None):
        rig = odom.rig
        if candidates is None:
            candidates = self.detect(eyes)
        early = candidates if isinstance(candidates,EarlyOutline) else None
        if early is not None:
            candidates = early.peaks
        self.meta['peaks'] = candidates.tolist()
        rotation = odom.R@rig.camera(odom.pose,0).numpy()
        origin = odom.x+odom.R@np.array([.12,0.,.02])
        field = projected_paths(self.track,odom,t) if self.predictive else None
        best = None
        for left in candidates[0]:
            for right in candidates[1]:
                x,y,r,c,ring = map(float,left)
                u,v,s,d,_ = map(float,right)
                if min(c,d)<.18 or abs(y-v)>max(6.,r*.32) or abs(np.log(r/s))>.65 or not -6<x-u<30:
                    continue
                ray = rotation@np.array([1.,((x+u)*.5-127.5)/rig.focal,(127.5-(y+v)*.5)/rig.focal])
                if ray[0]<.35:
                    continue
                score = (c*d)**.5*np.exp(-abs(y-v)/15.)
                if not self.predictive and self.track.last is not None and t-self.track.last<.5:
                    prior = self.track.position+(t-self.track.last)*self.track.velocity-origin
                    diff = np.linalg.norm(prior-ray*(prior@ray)/(ray@ray))
                    score /= 1.+(diff/.55)**2
                if score<.15:
                    continue
                gain = attention(field,left,right) if self.predictive else 1.
                rank = score*gain
                if self.shape_aware:
                    rank *= (1.-.35*abs(ring-float(right[4])))*np.exp(-.30*abs(np.log(r/s)))
                if best is None or rank>best[0]:
                    best = rank,left,right,ray,score,gain
        if best is None:
            return
        rank,left,right,ray,score,gain = best
        if self.boundary is not None:
            fit_start = time.perf_counter()
            from boundary import refine
            self.meta['coarse_boxes'] = [left[:3].tolist(),right[:3].tolist()]
            if self.selector is None:
                result = refine(self.boundary,eyes,(left,right))
            else:
                from hybrid import candidates as boundary_candidates
                if early is not None and early.matches(eyes,left,right):
                    options = early.options
                    self.meta['reused_outline'] = True
                else:
                    options = boundary_candidates(self.boundary,eyes,(left,right))
                result = self.selector.select(options,self.meta)
            if result is not None:
                disks,quality = result
                self.meta.update(boundary=disks.tolist(),boundary_support=quality)
                # Preserve the original association and class scores. Blend
                # centers conservatively to avoid a sudden bearing change.
                left,right = left.copy(),right.copy()
                for peak,disk in zip((left,right),disks):
                    peak[:2] += .5*(disk[:2]-peak[:2])
                    peak[2] = disk[2]
                u,v = (left[:2]+right[:2])*.5
                ray = rotation@np.array([1.,(float(u)-127.5)/rig.focal,(127.5-float(v))/rig.focal])
                if ray[0]<.35:
                    return
            self.boundary_ms = 1000*(time.perf_counter()-fit_start)
            self.meta['diameter_px'] = float(left[2]+right[2])
        if self.predictive:
            self.meta.update(attention_gain=gain,attention_active=field is not None)
        r = float(left[2]+right[2])*.5
        annular = self.shape_aware and float(left[4]+right[4])>1.
        estimate = disparity(eyes,left,right,annular=annular)
        if self.shape_aware:
            self.meta['stereo_support'] = 'rim' if annular else 'disk'
        prior,var = 6.8,.45**2
        if self.track.last is not None and t-self.track.last<.6:
            prior = self.track.position[0]+self.track.velocity[0]*(t-self.track.last)
            var = self.track.variance[0]+.12**2
        if estimate is not None:
            d,s = estimate
            z = rig.focal*rig.baseline/max(.3,d)
            depth = origin[0]+ray[0]*z
            uncertainty = max(.08,z*s/max(.3,d))
            if abs(depth-prior)<max(.85,2.5*np.sqrt(var+uncertainty**2)):
                gain = var/(var+uncertainty**2)
                prior += gain*(depth-prior)
                var *= 1-gain
            self.meta['disparity'] = estimate
        z = (prior-origin[0])/ray[0]
        point = origin+z*ray
        if z<.25 or abs(point[1])>2.3 or abs(point[2])>1.65:
            return
        sigma = np.sqrt(var)
        transverse = .045+.02*z+.12*(1-score)
        noise = np.hypot([0.,transverse,transverse],ray*sigma/ray[0])
        if not self.track.update(t,point,noise):
            return
        radius = r*z/rig.focal
        self.confidence = float(score)
        self.ring = float(left[4]+right[4])>1.
        self.last_pixel = (t,float((left[0]+right[0])/2),float((left[1]+right[1])/2))
        if .10<radius<.60:
            self.radius = .55*self.radius+.45*radius
            self.pulse.observe(t,radius,score)
        self.meta['shape_in_frame'] = all(min(x,y,255-x,255-y)>=r for x,y,r,*_ in (left.tolist(),right.tolist()))
        self.meta.update(observation=point.tolist(),observed_radius=radius,ring=self.ring,
                         ring_pair=[float(left[4]),float(right[4])])

    def gaze(self,odom,aim):
        if not self.predictive or self.goal is None:
            return aim
        return look_ahead(odom,self.track,odom.tick*.05,aim,self.confidence)

    def update(self,odom,eyes,gate,candidates=None):
        """Compatibility entry point for callers that want both steps."""
        self.observe(odom,eyes,gate,candidates)
        self.guide(odom,gate)

    def observe(self,odom,eyes,gate,candidates=None):
        """Update the measured track without choosing where to swim."""
        self.goal = self.cost = None
        t = odom.tick*.05
        self.meta = dict(time=t,objective=self.objective,size=self.size)
        if self.previous is not None:
            self.speed = .7*self.speed+.3*float((odom.x-self.previous)@odom.R[:,0]/.05)
        self.previous = odom.x.copy()
        if odom.x[0]<gate-1.8:
            return
        if self.boundary is not None:
            self.meta['detector_px'] = 256 if self.full_sampling() else 128
        self.measure(odom,eyes,t,candidates)
        if self.boundary is not None:
            self.sample_next()
        track = self.track
        if track.last is None:
            return
        self.meta.update(track.describe(t),confidence=self.confidence,radius=self.radius,
                         period=self.pulse.period,quality=self.pulse.quality)

    def guide(self,odom,gate):
        # A track can remain useful for learning even when it is too old
        # to steer toward. Keep that decision separate from measurement.
        track = self.track
        if track.last is None or odom.x[0] < gate-.25:
            return
        t = self.meta['time']
        age = t-track.last
        if age>.7:
            return
        dist = np.linalg.norm(track.position-odom.x)
        horizon = min(1.2,(dist-.35)/max(1.,self.speed))
        horizon = min(max(.0,horizon),.7 if self.meta['direction'] is not None else .15)
        if self.objective!='pursuit':
            horizon = .0
        elif self.timing:
            eta = estimate(self.timing['lead'],features(self.meta,odom.x,self.ring))
            self.meta.update(lead_original=horizon,approach_eta=eta)
            horizon = adjusted_lead(eta,horizon,self.meta)
        paths = track.paths([age+horizon])[:,0]
        # Choose a supported trajectory minimizing weighted miss distance.
        miss = np.linalg.norm(paths[:,None]-paths[None,:],axis=2)
        self.goal = paths[np.argmin(miss@track.prob)].copy()
        if self.ring and self.objective!='pursuit':
            radial = odom.x[1:]-self.goal[1:]
            self.goal[1:] += .76*self.radius*radial/max(.04,np.linalg.norm(radial))
        self.meta.update(goal=self.goal.tolist(),lead=horizon,omega=track.omega,accel=track.accel)
        if self.objective!='timed-touch' or odom.x[0]<gate+.35:
            return
        windows = self.pulse.windows(t,self.size)
        self.meta['windows'] = windows
        if not windows:
            return
        radius = self.pulse.center-(self.pulse.amplitude if self.size=='minimum' else 0.)
        gap = max(0.,dist-.14-radius*(.22 if self.ring else 1.))
        if self.timing:
            eta = estimate(self.timing['touch'],features(self.meta,odom.x,self.ring))
            windows,shift = calibrated_windows(windows,eta,gap,self.speed,self.drive,self.pulse.quality)
            self.meta.update(contact_eta=eta,clock_shift=shift)
        self.cost = schedule(gap,self.speed,windows,self.drive,self.weights)
        self.meta.update(cost=self.cost.tolist(),gap=gap)


def schedule(gap,speed,windows,drive,weights=None):
    """Model one short speed choice, then approach at cruise. Replan every tick."""
    retain,gain = drive
    v = np.full(4,float(speed))
    x = np.zeros(4)
    eta = np.full(4,np.inf)
    for i in range(12):
        cmd = np.array([1.6,.8,0.,-.9]) if i<8 else 1.6
        v = retain*v+gain*cmd
        x += v*.05
        first = (x>=gap)&np.isinf(eta)
        eta[first] = (i+1)*.05-(x[first]-gap)/np.maximum(.05,v[first])
    cruise = np.clip(1.6*gain/(1-retain),.85,1.6)
    eta = np.where(np.isfinite(eta),eta,.6+(gap-x)/cruise+(cruise-v)*.05/(1-retain)/cruise)
    feasible = [w for w in windows if w>=eta.min()-.10]
    target = feasible[0] if feasible else windows[-1]
    if weights:
        a,b,c,d,e,f = weights
        x = np.array([gap,speed,target])
        pred = e@np.tanh(c@np.tanh(a@x+b)+d)+f
        return np.clip(pred-pred.min(),0.,12.)
    return np.minimum(18.,26*abs(eta-target))+np.array([0.,.15,.5,2.5])
