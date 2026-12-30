"""Track a visible polar marking using a pair of rectified monochrome eyes."""
from collections import deque
import numpy as np
from capable_planner import OPTIONS,progress
from strategic import DT


def unit(x):
    return x/max(1.e-9,np.linalg.norm(x))


ANGLES = np.arange(48)*np.pi/24
DIRECTIONS = np.stack((np.cos(ANGLES),np.sin(ANGLES)),axis=1)


def silhouette(image,cx,cy,r,*,evidence=False):
    """Refine the detector box by fitting the outer limb, away from paint."""
    if r<6. or r>115. or min(cx,cy,255-cx,255-cy)<.85*r:
        return None
    # Replay can sample the same field more or less densely. Report all
    # coordinates in the original calibrated 256-pixel reference frame.
    width = image.shape[1]
    step = 256./width
    radius = np.arange(1.65*r,.28*r,-step)
    xy = np.array([cx,cy])+DIRECTIONS[:,None]*radius[None,:,None]
    grid = xy if width==256 else (xy+.5)/step-.5
    a,b = np.rint(grid).astype(int).clip(0,width-1).transpose(2,0,1)
    contrast = np.abs(np.diff(image[b,a].astype(float),axis=1))
    strong = contrast>6.
    ok = strong.any(1)
    if ok.sum()<28:
        return None
    rim = xy[ok,strong[ok].argmax(1)]-.5*step*DIRECTIONS[ok]
    # Outermost edges can include the reef. Trim inconsistent samples and
    # require coverage around the full circumference before changing scale.
    for _ in range(2):
        if len(rim)<26:
            return None
        a,b,k = np.linalg.lstsq(np.column_stack((2*rim,np.ones(len(rim)))),
                                 (rim**2).sum(1),rcond=None)[0]
        size = np.sqrt(max(0.,k+a*a+b*b))
        d = np.linalg.norm(rim-[a,b],axis=1)
        rim = rim[abs(d-size)<max(2.,.1*size)]
    if (len(rim)<26 or not .55*r<size<1.55*r or np.hypot(a-cx,b-cy)>.7*r
            or min(a,b,255-a,255-b)<size or np.ptp(rim,axis=0).min()<1.65*size):
        return None
    disk = float(a),float(b),float(size)
    if evidence:
        residual = abs(np.linalg.norm(rim-[a,b],axis=1)-size).mean()
        return disk,float(len(rim)/len(DIRECTIONS)*np.exp(-residual/max(1.,.08*size)))
    return disk


def dark_center(image,cx,cy,r):
    """Normalized disk coordinates. Reject clipped, flat and implausible patches."""
    if r<7. or r>115. or min(cx,cy,255-cx,255-cy)<.9*r:
        return None
    y,x = np.mgrid[int(cy-.89*r):int(cy+.89*r)+1,int(cx-.89*r):int(cx+.89*r)+1]
    values = image[y,x]
    x,y = (x-cx)/r,(cy-y)/r
    mask = x*x+y*y<.79
    low,high = np.percentile(values[mask],[6,65])
    if high-low<45.:
        return None
    region = mask & (values<low+.36*(high-low))
    fraction = region.sum()/mask.sum()
    if not .075<fraction<.38:
        return None
    points = np.array([x[region],y[region]])
    center = points.mean(1)
    points = points[:,np.sum((points-center[:,None])**2,axis=0)<.56**2]
    if points.shape[1]<.075*mask.sum():
        return None
    center = points.mean(1)
    spread = np.mean(np.sum((points-center[:,None])**2,axis=0))
    # A shadow along the edge can be dark and binocularly consistent.
    # Reject long crescents and spots without a bright surrounding annulus.
    if spread>.137 or np.linalg.norm(center)>.77:
        return None
    dist = (x-center[0])**2+(y-center[1])**2
    annulus = values[(dist>.25)&(dist<.42)&mask]
    if not len(annulus) or np.median(annulus)-values[region].mean()<33.:
        return None
    # Paint has a sharp, closed rim. A self-shadow has a broad gradient
    # toward the lit side even when its area and contrast match the mark.
    rays = DIRECTIONS[:,None]*np.arange(0,.65*r,.75)[None,:,None]
    pixels = [cx,cy]+center*[r,-r]+rays
    u,v = np.rint(pixels).astype(int).clip(0,255).transpose(2,0,1)
    profile = image[v,u].astype(float)
    edge = np.diff(profile,axis=1).max(1)
    contrast = profile.max(1)-profile[:,0]
    if np.mean((edge>17.) & (contrast>36.))<.6:
        return None
    return center


def rotation(history):
    """Fit angular velocity on an observed arc. Do not assume a spin axis."""
    if len(history)<5:
        return None
    times = np.array([t for t,_ in history])
    normals = np.stack([v for _,v in history])
    i,j = np.where(np.triu(np.ones((len(history),len(history))),1))
    dt = (times[j]-times[i])*DT
    keep = (dt>=.15)&(dt<.85)
    if keep.sum()<4:
        return None
    a,b = normals[i[keep]],normals[j[keep]]
    cross = np.cross(a,b)
    sine = np.linalg.norm(cross,axis=1)
    radians = np.arctan2(sine,(a*b).sum(1))
    vectors = cross*(radians/(np.maximum(.001,sine)*dt[keep]))[:,None]
    w = np.median(vectors,axis=0)
    if not .25<np.linalg.norm(w)<3.2:
        return None
    return w


def extrapolate(v,w,t):
    axis = unit(w)
    base = (v@axis)*axis
    a = np.asarray(t)[...,None]*np.linalg.norm(w)
    return base+(v-base)*np.cos(a)+np.cross(axis,v)*np.sin(a)


class SurfaceAim:
    def __init__(self):
        self.samples = deque(maxlen=20)
        self.omega = None
        self.center = None
        self.last_center = 0

    def observe(self,c,odom,eyes):
        p = c.meta
        if 'observation' not in p:
            return
        center = np.array(p['observation'])
        self.center = center if self.center is None else .85*self.center+.15*center
        self.last_center = odom.tick
        if p.get('boundary_method')=='coarse':
            # A rejected fit cannot establish a reliable patch normal.
            return
        normals = []
        for image,side in zip(eyes,(-1,1)):
            R = odom.R@odom.rig.camera(odom.pose,side).numpy()
            origin = odom.x+odom.R@np.array([.12,side*odom.rig.baseline/2,.02])
            rel = (center-origin)@R
            f = odom.rig.focal
            if rel[0]<=c.radius:
                return
            cx,cy = 127.5+rel[1]*f/rel[0],127.5-rel[2]*f/rel[0]
            radius = c.radius*f/np.sqrt(rel[0]**2-c.radius**2)
            # Use the validated paired outline when available. Otherwise
            # keep the original silhouette and normalized mark estimator.
            disk = (p['boundary'][int(side>0)] if 'boundary' in p
                    else silhouette(image,cx,cy,radius))
            if disk is not None:
                cx,cy,radius = disk
                center_ray = unit(np.array([f,cx-127.5,127.5-cy]))
                rel = center_ray*c.radius*np.sqrt(1.+(f/radius)**2)
            spot = dark_center(image,cx,cy,radius)
            if spot is None:
                return
            # Front ray/sphere intersection. Normalize by radius so that
            # calibration uncertainty in absolute scale cancels to first order.
            ray = unit(np.array([f,cx-127.5+radius*spot[0],127.5-cy+radius*spot[1]]))
            near = rel@ray
            disc = c.radius**2-rel@rel+near**2
            if disc<=0:
                return
            normals.append(unit(R@((near-np.sqrt(disc))*ray-rel)))
        if normals[0]@normals[1]<.92:
            return
        normal = unit(normals[0]+normals[1])
        if self.samples and odom.tick-self.samples[-1][0]>5:
            self.samples.clear()
        self.samples.append((odom.tick,normal))
        p['patch_normal'] = normal.tolist()
        w = rotation(self.samples)
        if w is not None:
            self.omega = w if self.omega is None else .8*self.omega+.2*w

    def motion(self,tick):
        if self.center is None or tick-self.last_center>12 or not self.samples:
            return None
        last,normal = self.samples[-1]
        age = (tick-last)*DT
        if age>2.5 or (self.omega is None and age>.25):
            return None
        return normal,self.omega if self.omega is not None else np.zeros(3),age

    def guide(self,c,odom,passage):
        if self.center is None or not self.samples:
            return
        motion = self.motion(odom.tick)
        if motion is None:
            return
        normal,omega,age = motion
        e = passage.pilot.envelope
        toward = unit(odom.x-self.center)
        gap = np.linalg.norm(self.center-odom.x)-.14-c.radius
        reach = progress(e)
        hits = reach>=gap
        valid = hits.any(1)
        if not valid.any():
            return
        eta = (hits.argmax(1)+1)*DT
        marks = extrapolate(normal,omega,age+eta)
        alignment = marks@toward
        cost = 1.-alignment+.045*eta
        cost[~valid] = np.inf
        j = int(cost.argmin())
        name,drive,delay = OPTIONS[j]
        # A blind-side patch requires a later opportunity. Do not drive
        # through the sphere in pursuit of a hidden point.
        if alignment[j]<.45 and gap>max(.12,e.measures['stop_m'] or 0.) and gap<1.6:
            name,drive,delay = 'wait',2,8
        aim = self.center+c.radius*(marks[j] if alignment[j]>.35 else toward)
        c.goal = aim
        p = c.meta
        p.update(strategy=name,goal=aim.tolist(),patch_omega=omega.tolist(),
                 meeting_point=aim.tolist(),patch_age_s=age,patch_alignment=float(alignment[j]),
                 deadline=int(odom.tick+round(eta[j]/DT)),launch=int(odom.tick+delay))
        passage.crossing = (name,(aim-odom.x)@odom.R,eta[j],.85,eta[j],
                            e.limit/e.nominal,drive,6.)
