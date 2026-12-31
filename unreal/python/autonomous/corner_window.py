"""First-contact depth intervals for a point moving past a spinning cube."""
import math

import numpy as np

from .paint import RADIUS


def window(rate,side,along,across,forward=1.28,tangent_speed=0.,cross_speed=0.,dt=.001):
    """Largest continuous paint interval in face-on depth for straight tracks.

    Columns are separate approaches. The first row is well outside the
    circumscribed sphere for all tested starting depths. The return values
    are depth at the middle of the interval and its full width, in meters.
    """
    if not (rate>0 and 2**-.5-1.e-8<=side<=1 and forward>0 and dt>0):
        raise ValueError('Invalid approach geometry')
    other = math.sqrt(1-side*side)
    t = np.arange(-.5,.5,dt)[:,None]
    a = np.asarray(along)+t*tangent_speed
    b = np.asarray(across)+t*cross_speed
    c,s = np.cos(rate*t),np.sin(rate*t)
    # Transform a point at depth d into the three coordinates of the
    # spinning cube. Clip each ray against all three pairs of planes.
    lo,hi = -np.inf,np.inf
    for slope,offset in ((c,a*s),(-side*s,side*a*c+other*b),(-other*s,other*a*c-side*b)):
        parallel = abs(slope)<1.e-10
        inv = 1./np.where(parallel,1.,slope)
        center = -offset*inv
        half = RADIUS*abs(inv)
        lo = np.maximum(lo,np.where(parallel,-np.inf,center-half))
        hi = np.minimum(hi,np.where(parallel,np.where(abs(offset)<=RADIUS,np.inf,-np.inf),center+half))
    depth = np.where(hi>=lo,hi,0.)
    reach = np.where(hi>=lo,depth+forward*t,-np.inf)
    # Only a new maximum is accessible without hitting an earlier face.
    envelope = np.maximum.accumulate(reach,axis=0)
    paint = (depth*c+a*s >= math.cos(math.pi/7)*np.sqrt(depth**2+a*a+b*b))
    valid = paint[1:] & (reach[1:]>envelope[:-1]) & np.isfinite(envelope[:-1])
    index = np.arange(len(t)-1)[:,None]
    starts = np.maximum.accumulate(np.where(valid,0,index+1),axis=0)
    base = np.take_along_axis(envelope,starts,axis=0)
    widths = np.where(valid,envelope[1:]-np.where(valid,base,0.),0.)
    j = np.argmax(widths,axis=0)
    col = np.arange(len(j))
    width = widths[j,col]
    return np.where(width>0,base[j,col]+width/2,np.nan),width
