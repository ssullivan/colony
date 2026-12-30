"""Binocular angular measurements and bounded two-track memory for a painted rim."""
from collections import deque
import math
import numpy as np

from surface_aim import DT

TAU = 2*math.pi
ANGLES = np.arange(96)*TAU/96
CIRCLE = np.stack([0*ANGLES,np.cos(ANGLES),np.sin(ANGLES)],axis=1)
SAMPLES = np.array([.64,.70,.76,.82,.88])[:,None]
OFFSETS = np.arange(96)[None,:]+np.array([-11,-10,-9,-8,-6,-5,-4,-2,0,2,4,5,6,8,9,10,11])[:,None]
RATES = np.linspace(-2.6,2.6,105)[:,None]
BINS = 48
CENTERS = np.arange(BINS)*TAU/BINS


def wrap(a):
    return (a+math.pi)%TAU-math.pi


def contrast(image,box,R,focal):
    # Project the same IMU-frame (+Y, +Z) sector into each camera. Correct
    # foreshortening and depth change around an off-axis disc. A clipped
    # support region gives no evidence for that angle.
    cx,cy,r = box
    if r<7 or r>170:
        return None
    x,y,z = (CIRCLE@R).T
    a = r*SAMPLES
    scale = 1.+x*a/focal
    u = np.rint(127.5+(cx-127.5+y*a)/scale).astype(int)
    v = np.rint(127.5+(cy-127.5-z*a)/scale).astype(int)
    ok = ((u>=0)&(u<256)&(v>=0)&(v<256)).all(axis=0)
    band = np.mean(image[v.clip(0,255),u.clip(0,255)],axis=0)
    ix = OFFSETS%len(ANGLES)
    windows = band[ix]
    # A moving transition can remain visible on just one edge where the
    # other enters a shadow. A broad gradient has no sharp boundary.
    left = windows[:4].mean(0)-windows[4:7].mean(0)
    right = windows[-4:].mean(0)-windows[-7:-4].mean(0)
    level = windows[5:-5].mean(0)
    inside = windows[4:-4].max(0)-level
    scores = .75*np.maximum(left,right)+.65*np.minimum(left,right)-.4*inside
    return np.where(ok[ix].all(axis=0),scores,0.)


def candidates(eyes,boxes,odom):
    if boxes is None or len(boxes)!=2:
        return []
    signals = []
    for side,eye,box in zip((-1,1),eyes,boxes):
        R = odom.R@odom.rig.camera(odom.pose,side).numpy()
        s = contrast(eye,box,R,odom.rig.focal)
        if s is None:
            return []
        signals.append(s)
    # Preserve two distinct peaks when both have support.
    a,b = signals
    score = np.minimum(a,b)
    out = []
    for _ in range(2):
        top = int(score.argmax())
        if score[top]<19.:
            break
        neighborhood = (top+np.arange(-4,5))%len(ANGLES)
        weights = (score[neighborhood]-max(12.,score[top]-25.)).clip(0)
        if weights.sum()<=0:
            break
        _,y,z = weights@CIRCLE[neighborhood]
        quality = min(1.,score[top]/58.)
        out.append((math.atan2(z,y),float(quality)))
        score[(top+np.arange(-9,10))%len(ANGLES)] = 0.
    return out


class SectorTracker:
    """Robust signed angular fits in the fish's inertial frame."""
    def __init__(self):
        self.observations = deque(maxlen=130)
        self.tracks = []
        self.last = None

    def add(self,tick,observations):
        if not observations or (self.last is not None and tick<=self.last):
            return
        if self.last is not None and tick-self.last>120:
            self.__init__()
        self.last = tick
        while self.observations and tick-self.observations[0][0]>110:
            self.observations.popleft()
        for angle,q in observations[:2]:
            if np.isfinite(angle) and np.isfinite(q) and q>0:
                self.observations.append((tick,angle,min(1.,q)))
        if len(self.observations)<5:
            return
        ticks,phi,quality = np.asarray(self.observations).T
        t = (ticks-tick)*DT
        if -t[0]<.35:
            return
        weight = quality*np.exp(.15*t)
        phases = phi-RATES*t
        bins = np.rint(phases*(BINS/TAU)).astype(int)%BINS
        bins += BINS*np.arange(len(RATES))[:,None]
        votes = np.bincount(bins.ravel(),np.broadcast_to(weight,bins.shape).ravel(),
                            minlength=BINS*len(RATES)).reshape(-1,BINS)
        support = votes+.65*(np.roll(votes,1,1)+np.roll(votes,-1,1))
        # Discount static lighting gradients. Preserve slowly moving
        # observations when no moving fit is supported.
        support *= .30+.70*np.minimum(1.,abs(RATES)/.6)
        tracks = []
        for _ in range(4):
            i,j = np.unravel_index(support.argmax(),support.shape)
            if support[i,j]<1.5:
                break
            rate,angle = float(RATES[i,0]),float(CENTERS[j])
            for _ in range(3):
                residual = wrap(phi-angle-rate*t)
                w = weight*np.maximum(0.,1.-(residual/.32)**2)**2
                mass = w.sum()
                if mass<1.:
                    break
                avg = w@t/mass
                variance = w@((t-avg)**2)
                change = (w*(t-avg))@residual/(variance+.002)
                rate += change
                angle += w@residual/mass-avg*change
            # Suppress nearby fits to the same arc, retaining opposite signs
            # and separated phase hypotheses across a gap.
            local = (np.abs(wrap(CENTERS-angle))<.48)&(np.abs(RATES-rate)<.48)
            support[local] = 0
            support[i,j] = 0
            residual = wrap(phi-angle-rate*t)
            mask = abs(residual)<.26
            if mask.sum()<4 or np.ptp(t[mask])<.3 or abs(rate)>3.:
                continue
            w = weight[mask]
            rms = math.sqrt(float(w@(residual[mask]**2)/w.sum()))
            width = max(.05,rms)
            spread = math.sqrt(float(w@((t[mask]-np.average(t[mask],weights=w))**2)))
            rate_error = .012+width/max(.1,spread)
            last = int(ticks[mask][-1])
            quality = float(w.sum()*math.exp(-rms*4.-(tick-last)*DT*.9))
            quality *= .30+.70*min(1.,abs(rate)/.6)
            if any(abs(wrap(h[2]-angle))<.35 and abs(h[3]-rate)<.32 for h in tracks):
                continue
            tracks.append((quality,tick,angle,rate,width,rate_error,last))
            if len(tracks)==2:
                break
        if tracks:
            self.tracks = sorted(tracks,reverse=True)

    def state(self,tick,ahead):
        if not self.tracks:
            return None
        score,origin,phase,rate,width,dr,last = self.tracks[0]
        elapsed = (tick-origin)*DT
        age = (tick-last)*DT
        angle = phase+rate*elapsed
        sigma = math.hypot(width,(elapsed+ahead)*dr,.04*age)
        if len(self.tracks)==2:
            rival,t0,a,v,*_ = self.tracks[1]
            distance = abs(wrap(angle+rate*ahead-a-v*((tick-t0)*DT+ahead)))
            if rival>.68*score:
                sigma = math.hypot(sigma,.6*distance)
        if score<1.55 or age>4. or sigma>.42:
            return None
        return dict(mark=[0.,math.cos(angle),math.sin(angle)],omega=[float(rate),0.,0.],
                    sigma=float(sigma),age=age,tracks=len(self.tracks))


def guidance(t,tracker,ahead):
    """Only the bounded post-launch correction gets the alternative estimate."""
    alt = tracker.state(t['tick'],ahead)
    if alt is not None:
        return dict(source='sector',**alt)
    if t['mark'] is not None and t['sigma']<=.5:
        return dict(source='original',mark=t['mark'],omega=t['omega'],sigma=t['sigma'])
    return dict(source='abstain',mark=None,omega=None,sigma=None)
