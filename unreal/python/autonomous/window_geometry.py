"""Sample the final 1/6 second of constant-velocity cube approaches.

This diagnostic ignores motor reachability and all contact before the sample.
Speeds are relative to the target center. Each sampled pose places a hull
vertex 0.1 mm inside the painted face at the final tick. Check whether
another part of the cube would have touched the hull on an earlier tick.
"""
import argparse
from pathlib import Path

import numpy as np

from .hull_native import Native
from .hull_rollout import cube_rotation, HULL, STEP
from .outer_audit import write


def sample(rng,axis,n):
    # Sample bearing on the face, heading and bank, then relative velocity
    # within a cone around the heading. All quantities are in the final
    # cube frame and no swimming dynamics are used.
    lower = [-35,-23,20,-90,-20,-24]
    upper = [-10,23,85,90,20,24]
    a,b,heading,bank,slip,lat = rng.uniform(np.radians(lower),np.radians(upper),(n,6)).T[:,:,None]
    tangent = np.r_[0.,axis]
    across = np.r_[0.,-axis[1],axis[0]]
    side = np.cos(heading)*tangent-np.sin(heading)*[1,0,0]
    forward = np.sin(heading)*tangent+np.cos(heading)*[1,0,0]
    rot = np.stack([forward,np.cos(bank)*side+np.sin(bank)*across,
                    np.cos(bank)*across-np.sin(bank)*side],-1)
    vertex = HULL*np.where(rot[:,0,:]>=0,1.,-1.)
    point = [-.4249,0.,0.]+.425*np.tan(a)*tangent+.425*np.tan(b)*across
    error = np.degrees(np.arctan2(np.linalg.norm(point[:,1:],axis=1),-point[:,0]))
    direction = np.cos(lat)*(np.cos(slip)*forward+np.sin(slip)*side)+np.sin(lat)*across
    center = point-(rot@vertex[...,None])[...,0]
    return center,rot,direction,error


def sweep(period):
    backend = Native()
    time = np.arange(-20,1)*STEP
    target = np.zeros((len(time),3))
    speeds = (1.35,1.65,1.95)
    for tilt in (0,15,25,35,45):
        axis = np.array([np.cos(np.radians(tilt)),np.sin(np.radians(tilt))])
        cube = cube_rotation(axis,time*2*np.pi/period)
        for speed in speeds:
            # Pair the draws across all speeds and tilts.
            rng = np.random.default_rng(733)
            best = 180.
            reached = hits = painted = 0
            for _ in range(12):
                center,rot,direction,error = sample(rng,axis,10000)
                path = center[:,None]+speed*direction[:,None]*time[:,None]
                poses = np.broadcast_to(rot[:,None],(len(rot),len(time),3,3))
                first,_,_ = backend.contact(path,poses,target,cube)
                clear = first==len(time)-1
                best = min(best,error[clear].min(initial=180.))
                reached += clear.sum()
                painted += (error<=180/7).sum()
                hits += np.sum(clear & (error<=180/7))
            yield dict(period=period,tilt_deg=tilt,relative_mps=speed,samples=120000,
                       painted_endpoints=painted,clear_endpoints=reached,
                       clear_painted=hits,best_clear_deg=best)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    write(args.out,[r for period in (.5,.6) for r in sweep(period)])
