"""Moving painted targets. Use observed stereo positions, gaze and inertial pose only."""
from collections import deque
import numpy as np

from rotating_contact import ContactAim,NOSE,HALF,DT,schedules,first_crossing,unit,extrapolate
from tilted_contact import correction

# A small bank of candidate temporal frequencies. Each axis is fit separately
# with the same phase basis. No axis, period or phase is supplied by the worker.
RATES = 2.*np.pi/np.linspace(4.,10.,19)


class CenterMotion:
    def __init__(self):
        self.history = deque(maxlen=125)
        self.coeff = self.depth = None
        self.rate = 0.
        self.tick = None

    def add(self,tick,point):
        if self.history and tick-self.history[-1][0]>100:
            self.__init__()
        self.history.append((tick,np.asarray(point)))
        dates,x = zip(*self.history)
        x = np.asarray(x)
        self.depth = float(np.median(x[:,0]))
        if self.coeff is not None and tick-self.tick<3:
            return
        self.tick = tick
        t = DT*(np.asarray(dates)-tick)
        y = x[:,1:]
        if -t[0]<1.4 or len(x)<14:
            self.rate = 0.
            self.coeff = np.stack([np.median(y[-5:],0),np.zeros(2),np.zeros(2)])
            return
        phase = RATES[:,None]*t
        a = np.stack([np.ones_like(phase),np.sin(phase),np.cos(phase)],2)
        # Robust ridge fit discounts wild stereo outliers. During short arcs,
        # penalize implausible excursions and abrupt changes of frequency.
        wt = np.ones_like(phase)
        for _ in range(2):
            at = (a*wt[:,:,None]).transpose(0,2,1)
            beta = np.linalg.solve(at@a+np.diag([.001,.07,.07]),at@y)
            err = np.linalg.norm(a@beta-y,axis=-1)
            wt = np.minimum(1.,.12/np.maximum(.001,err))
        cost = np.mean(np.minimum(err,.2)**2,axis=1)
        cost += .08*np.maximum(0.,np.linalg.norm(beta[:,1:],axis=(1,2))-.98)**2
        if self.rate:
            cost += .0006*(RATES-self.rate)**2
        j = int(cost.argmin())
        self.rate,self.coeff = RATES[j],beta[j]

    def at(self,tick,seconds=0.):
        phase = self.rate*((tick-self.tick)*DT+np.asarray(seconds))
        basis = np.stack([np.ones_like(phase),np.sin(phase),np.cos(phase)],-1)
        return np.concatenate([np.full(phase.shape+(1,),self.depth),basis@self.coeff],-1)


AZ = np.arange(112)*(2*np.pi/112)
RADIAL = np.stack((np.cos(AZ),-np.sin(AZ)),1)
BAND = RADIAL[None,:,:]*np.array([.70,.78,.86])[:,None,None]


def sector(image,box):
    cx,cy,r = box
    if r<7. or min(cx,cy,255-cx,255-cy)<.92*r:
        return None
    x,y = np.rint(BAND*r+[cx,cy]).astype(int).clip(0,255).transpose(2,0,1)
    signal = np.median(image[y,x],axis=0)
    # A shadow often covers most of one side. A painted sector has two
    # localized transitions of opposite sign and a dark interior.
    inside = np.mean([np.roll(signal,i) for i in range(-5,6)],axis=0)
    sides = np.minimum(np.roll(signal,11),np.roll(signal,-11))
    contrast = sides-inside
    best = int(contrast.argmax())
    if contrast[best]<32.:
        return None
    ix = (best+np.arange(-4,5))%len(AZ)
    weights = np.maximum(contrast[ix]-contrast[best]+40.,0.)
    vec = unit(weights@RADIAL[ix])
    return np.array([0.,vec[0],-vec[1]]),float(contrast[best])


def painted_sector(eyes,boxes,odom):
    found = []
    for side,image,box in zip((-1,1),eyes,boxes):
        obs = sector(image,box)
        if obs is None:
            return None
        local,q = obs
        n = odom.R@odom.rig.camera(odom.pose,side).numpy()@local
        n[0] = 0.
        found.append((unit(n),q))
    agreement = found[0][0]@found[1][0]
    if agreement<.973:
        return None
    return unit(found[0][0]+found[1][0]),min(1.,min(x[1] for x in found)/54.)*agreement


class MovingContactAim(ContactAim):
    """Same controller for both shapes and directions. Classify from the eyes."""
    def __init__(self,memory,planning,limit,timing=None):
        super().__init__(memory,planning,limit,timing)
        self.path = CenterMotion()
        self.ring_votes = deque(maxlen=45)
        self.ring = False

    def localize(self,p,odom):
        if 'observation' in p:
            x = np.asarray(p['observation'])
            self.ring_votes.append(float(p.get('ring',False)))
            if len(self.ring_votes)>=6:
                rate = np.mean(self.ring_votes)
                # Hysteresis avoids flipping between a painted disk and a
                # ring when one of the two contours clips the frame.
                if (rate>.63 and not self.ring) or (rate<.22 and self.ring):
                    self.ring = not self.ring
                    self.samples.clear()
                    self.memory.reset()
            fully = p.get('shape_in_frame',False)
            if fully or len(self.centers)<6:
                self.centers.append(x)
                self.path.add(odom.tick,x)
            radius = p.get('observed_radius',0)
            if fully and 'boundary' in p and .16<radius<.60:
                self.radii.append(radius)
                self.size = float(np.median(self.radii))
        if self.path.coeff is not None:
            self.anchor = self.path.at(odom.tick)
            p.update(center_rate=float(self.path.rate),ring_vote=self.ring,
                     center_prediction=self.path.at(odom.tick,1.).tolist())

    def find_mark(self,eyes,boxes,odom):
        if self.ring:
            return painted_sector(eyes,boxes,odom)
        return super().find_mark(eyes,boxes,odom)

    def proposals(self,odom,e,relative,radius,horizon,motion,locked):
        n,w,sigma,rate_error = motion
        drive,delay,reach = schedules(e,horizon,locked)
        times = DT*np.arange(1,horizon+1)
        targets = self.path.at(odom.tick,times)-odom.x
        axis = unit(relative)
        right = unit(np.cross([0.,0.,1.],axis))
        up = np.cross(axis,right)
        offsets = np.array([np.zeros(3),.10*right,-.10*right,.10*up,-.10*up])
        # Use the expected arrival to pick the aim point, then test every
        # earlier pose against the moving surface, including while braking.
        size = radius*(.22 if self.ring else 1.)
        initial = first_crossing(np.linalg.norm(relative)-reach,size)
        guess = (1+np.where(initial>=0,initial,horizon-1))*DT
        if self.timing is not None:
            guess = np.maximum(DT,guess+correction(self.timing,guess-delay*DT,w,radius))
        aims = self.path.at(odom.tick,guess)-odom.x
        if self.ring:
            aims += .78*radius*extrapolate(n,w,guess)
        direction = aims[:,None]+offsets
        direction /= np.maximum(.001,np.linalg.norm(direction,axis=-1,keepdims=True))
        lag = e.delay*DT+.15+.5*np.arccos((direction@odom.R[:,0]).clip(-1,1))/max(.25,e.yaw_limit)
        blend = np.minimum(1.,lag[:,:,None]/times)
        drift = np.clip(e.side_current*times+(e.side-e.side_current)*np.minimum(.24,times),-.12,.12)
        def component(k):
            a = direction[:,:,None,k]
            heading = a+blend*(odom.R[k,0]-a)
            return (reach[:,None,:]+NOSE)*heading+drift*odom.R[k,1]-targets[:,k]
        x,y,z = (component(k) for k in range(3))
        transverse = np.hypot(y,z)
        gap = np.hypot(x,transverse-(radius*.78 if self.ring else 0.))
        tick = first_crossing(gap,size,nose=0.)
        valid = (tick>=0)&(tick>=delay[:,None])
        i = np.maximum(tick,0)
        rows,cols = np.ogrid[:len(drive),:len(offsets)]
        eta = (i+1)*DT
        if self.timing is not None:
            eta = np.maximum(DT*(delay[:,None]+1),eta+correction(self.timing,eta-delay[:,None]*DT,w,radius))
        valid &= eta<=horizon*DT
        normal = np.stack([a[rows,cols,i] for a in (x,y,z)],axis=-1)
        if self.ring:
            normal[:,:,0] = 0.
        normal /= np.maximum(.001,np.linalg.norm(normal,axis=-1,keepdims=True))
        marks = extrapolate(n,w,eta)
        error = np.arccos((marks*normal).sum(2).clip(-1.,1.))
        spread = np.sqrt(sigma**2+(rate_error*eta)**2+(.08*np.linalg.norm(w))**2+.105**2)
        chance = (1.-np.exp(-.5*(HALF/spread)**2))*np.exp(-.5*error**2/(spread**2+.08**2))
        score = chance-.025*eta-.13*error-.025*(np.arange(len(offsets))!=0)
        score[~valid] = -np.inf
        return score,eta,error,chance,offsets,drive,delay,marks,normal

    def issue(self,c,odom,passage,drive,name,offset,launch,meet):
        if meet is not None:
            ahead = max(0.,min(9.,(meet-odom.tick)*DT))
            # Hold a view of the current disk while waiting. Lead the center
            # and, for a ring, aim at the moving tube instead of the hole.
            if name!='wait':
                offset = offset+self.path.at(odom.tick,ahead)-self.anchor
                state = self.estimate(odom.tick)
                if self.ring and state is not None:
                    offset = offset+.78*(self.size or c.radius)*extrapolate(*state[:2],ahead)
        super().issue(c,odom,passage,drive,name,offset,launch,meet)
