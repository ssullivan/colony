"""Causal super-resolution of the outer limb of a tracked circular object."""
from collections import deque
import numpy as np
from projection import retinal_uv_to_rectilinear_uv


N = 64
ANGLES = np.arange(N)*2*np.pi/N
NORMAL = np.column_stack((np.cos(ANGLES), np.sin(ANGLES)))
# Radial offsets in 1/64 of the current proposal radius.
OFF = np.arange(-28, 29)


def splat(image, box, grid):
    """Deposit native G8 samples into an object-relative polar strip."""
    x, y, r = box
    dx, dy = grid[0]-x, grid[1]-y
    d2 = dx*dx+dy*dy
    mask = (d2 > (.55*r)**2) & (d2 < (1.45*r)**2)
    a = np.rint(np.arctan2(dy[mask], dx[mask])*(N/(2*np.pi))).astype(int)%N
    t = (np.sqrt(d2[mask])/r-1)*64-OFF[0]
    j = np.floor(t).astype(int)
    f = t-j
    idx = (a*len(OFF)+np.clip(j, 0, len(OFF)-1))
    idx = np.concatenate((idx, a*len(OFF)+np.clip(j+1, 0, len(OFF)-1)))
    w = np.concatenate((1-f, f))
    def bins(v):
        return np.bincount(idx, weights=v, minlength=N*len(OFF)).reshape(N,-1)
    return np.stack((bins(w*np.tile(image[mask], 2)), bins(w)))


def fit(strip, box, *, evidence=False):
    """Find fractional gradient peaks and robustly fit the visible circle."""
    x, y, r = box
    # Smooth sample sums and support together so holes are not dark edges.
    s = np.pad(strip, ((0,0),(0,0),(2,2)))
    total, weight = s[...,:-4]+2*s[...,1:-3]+3*s[...,2:-2]+2*s[...,3:-1]+s[...,4:]
    intensity = total/np.maximum(weight, 1.e-8)
    g = abs(intensity[:,2:]-intensity[:,:-2])
    g[(weight[:,2:]<.5)|(weight[:,:-2]<.5)] = 0
    # The strongest transition may be paint or the hole. Search inward
    # for the first substantial local peak near the proposed limb.
    i = np.arange(N)
    peaks = (g[:,1:-1]>=g[:,:-2]) & (g[:,1:-1]>g[:,2:])
    peaks &= g[:,1:-1] > np.maximum(10.,.22*g.max(1,keepdims=True))
    peaks &= abs(OFF[2:-2])<=20
    k = g.shape[1]-2-peaks[:,::-1].argmax(1)
    l, m, h = g[i,k-1], g[i,k], g[i,k+1]
    valid = peaks.any(1)&(l+h>0)
    shift = .5*(h-l)/np.maximum(2*m-l-h, 1.e-8)
    radius = r*(1+(OFF[k+1]+shift.clip(-.5,.5))/64)
    points = NORMAL*radius[:,None]
    center = np.zeros(2)
    size = r
    for cutoff in (.36,.18,.09):
        delta = points-center
        dist = np.linalg.norm(delta,axis=1)
        use = valid & (abs(dist-size)<max(.6,cutoff*r))
        if use.sum()<32 or np.ptp(NORMAL[use],axis=0).min()<1.6:
            return None
        design = np.column_stack((delta[use]/dist[use,None],np.ones(use.sum())))
        step = np.linalg.lstsq(design,dist[use]-size,rcond=None)[0]
        center += step[:2]
        size += step[2]
    if abs(size-r)>.3*r or np.linalg.norm(center)>.3*r:
        return None
    disk = np.array([x+center[0],y+center[1],size])
    if not evidence:
        return disk
    residual = abs(np.linalg.norm(points-center,axis=1)-size)
    # Fraction of directions with a strong transition close to the limb.
    support = valid & (m>=16.) & (residual<=max(.4,.04*size))
    return disk,float(support.mean())


def stereo_fit(strips, boxes):
    fits = [fit(s,b,evidence=True) for s,b in zip(strips,boxes)]
    if any(f is None for f in fits):
        return None,0.
    disks = np.stack([f[0] for f in fits])
    gap = abs(disks[0,2]-disks[1,2])
    limit = max(1.,.1*boxes[:,2].mean())
    if gap>limit:
        return None,0.
    return disks,float(min(f[1] for f in fits)*(1-.5*gap/limit))


class ObjectSR:
    """One instance per target. Call every tick, passing None on loss."""
    def __init__(self, cfg, history=8, *, hybrid=False):
        if history<1:
            raise ValueError('History must include the current exposure')
        y,x = np.mgrid[:256,:256]
        uv = (np.stack((x,y),-1)+.5)/256
        if cfg.mode=='warped':
            uv = retinal_uv_to_rectilinear_uv(uv,cfg)
        self.grid = (256*uv-.5).transpose(2,0,1).astype(np.float32).copy()
        self.history = deque(maxlen=history)
        self.hybrid = hybrid

    def update(self, eyes, boxes):
        self.method = 'fallback'
        self.confidence = 0.
        self.tried_history = False
        if boxes is None:
            self.history.clear()
            return None
        boxes = np.asarray(boxes,float)
        if boxes.shape!=(2,3) or np.shape(eyes)!=(2,256,256):
            raise ValueError('Expected stereo G8 and two x,y,r proposals')
        xy,r = boxes[:,:2],boxes[:,2]
        if (not np.isfinite(boxes).all() or min(r)<6 or max(r)>64 or
                np.any(np.minimum(xy,255-xy)<r[:,None])):
            self.history.clear()
            return boxes
        if self.history:
            prev = self.history[-1][0]
            if (np.any(abs(r/prev[:,2]-1)>.25) or
                    np.any(np.linalg.norm(xy-prev[:,:2],axis=1)>r)):
                self.history.clear()
        strips = np.stack([splat(im,b,self.grid) for im,b in zip(eyes,boxes)])
        self.history.append((boxes.copy(),strips))
        if self.hybrid:
            current,self.confidence = stereo_fit(strips,boxes)
            if current is not None:
                self.method = 'single'
            if self.confidence>=.70 or len(self.history)==1:
                return boxes if current is None else current
        self.tried_history = len(self.history)>1
        # Preserve current evidence at moving shadows and occlusions.
        # Reject stale samples where the observed brightness changed.
        level = strips[:,0]/np.maximum(strips[:,1],1.e-8)
        merged = strips.copy()
        for age,(_,old) in enumerate(reversed(self.history)):
            if age:
                diff = abs(old[:,0]-level*old[:,1])
                agree = (strips[:,1]<.5) | (diff<30*old[:,1])
                merged += (.65**age)*old*agree[:,None]
        out,quality = stereo_fit(merged,boxes)
        if self.hybrid and (quality<.35 or quality<self.confidence+.05):
            return boxes if current is None else current
        if out is None:
            return boxes
        self.method = 'temporal' if self.tried_history else 'single'
        return out
