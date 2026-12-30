"""Batched sensor-frame forecasts. No episode or simulator fields."""
import numpy as np

from contact_study import DT,HALF,first_crossing,sweep,surface_lanes,retime,extrapolate
from rotating_contact import schedules,HORIZON
from tilted_contact import correction


def norm(v):
    return np.linalg.norm(v,axis=-1)


def normalize(v):
    return v/np.maximum(1.e-8,norm(v)[...,None])


def angles(x,y,ring):
    if ring:
        x,y = x[...,1:],y[...,1:]
    return np.arccos((normalize(x)*normalize(y)).sum(-1).clip(-1.,1.))


def rollout(aim,odom,e,radius,remaining,motion,preview,locked,cache=None):
    """Reintegrate the powered part for each putative delay. Use five
    joint perturbations of closing speed, drift and target center fit."""
    h = min(remaining,HORIZON)
    if h<3 or motion is None or preview is None:
        return []
    now = odom.tick
    n,w,sigma,rate = motion
    ring = aim.ring
    drive,delay,reach = schedules(e,h,locked)
    keep = ((drive==0)|(drive==4)|((drive==2)&(delay>=5)&(delay%6==5)))&(delay<h-2)
    if locked and locked[0] in (2,4):
        keep[-1] = True
    drive,delay,reach = drive[keep],delay[keep],reach[keep]
    t = np.arange(h+1)*DT
    target = aim.path.at(now,t)-odom.x
    f = odom.R[:,0]
    size = radius*(.22 if ring else 1.)
    first = first_crossing(norm(target[0])-reach,size)
    raw = (1+np.where(first>=0,first,h-1))*DT
    eta = np.maximum(DT,raw+correction(aim.timing,raw-delay*DT,w,radius))
    reach = retime(reach,delay,raw,eta)
    eta[0] = max(DT,(aim.meet-now)*DT)
    # Rank lanes after finding FIRST contact. A later intersection cannot
    # overwrite an earlier unpainted strike during the coast.
    drift = np.clip(e.side_current*t[1:]+(e.side-e.side_current)*np.minimum(.24,t[1:]),-.12,.12)
    future = aim.path.at(now,eta)-odom.x
    lanes = surface_lanes(future,extrapolate(n,w,eta),radius,ring)
    correction_m = np.asarray(preview['correction'])
    lanes[0,aim.lane] += correction_m*(.45 if preview['valid'] else .18)
    bearing = normalize(future[:,None]+lanes)
    turn = angles(bearing,f,False)
    lag = e.delay*DT+.15+.5*turn/max(.25,e.yaw_limit)
    u = t[None,None,1:]
    a = np.minimum(1.,lag[...,None]/u)
    b = np.minimum(1.,u/(2.*lag[...,None]))
    # During a hold steer toward the current center, then turn toward
    # the selected projected lane on release.
    wait = np.where(drive==2,delay,0)[:,None,None]*DT
    blend = np.clip((u-wait)/.35,0,1)
    blend[drive!=2] = 1.
    center = normalize(target[1:])
    spread = (.025+.03*t[1:])*np.minimum(t[1:]/.5,1.)
    tangent = normalize(np.cross(f,normalize(lanes)))
    fast = getattr(e,'fast_launch',False)
    if fast:
        from launch_physics import paths
        samples = paths(odom.R,reach,lag,bearing,target,t[1:],drift,center,blend,spread,tangent)
        pose = samples[0]
    else:
        pose = np.empty((len(drive),5,h+1,6))
        pose[:,:,0,:3] = -target[0]
        pose[:,:,0,3:] = f
        for k in range(3):
            d = bearing[:,:,None,k]
            desired = d+(1-blend)*(center[None,None,:,k]-d)
            pose[:,:,1:,k] = (reach[:,None,:]*(desired+a*(f[k]-desired))
                               +drift*odom.R[k,1]-target[1:,k])
            pose[:,:,1:,k+3] = f[k]+b*(desired-f[k])
        samples = np.broadcast_to(pose,(5,*pose.shape)).copy()
        samples[1:3,:,:,1:,:3] += (np.array([-1.,1.])[:,None,None,None,None]*
                                   .06*reach[None,:,None,:,None]*f)
        samples[3:,:,:,1:,:3] += (np.array([-1.,1.])[:,None,None,None,None]*
                                    spread[None,None,None,:,None]*tangent[None,:,:,None,:])
    if cache is not None:
        cache.update(fast=fast,samples=samples,up=odom.R[:,2],motion=motion,forward=f,lag=lag,
                     direction=bearing,center=center,blend=blend,persistence=a)
    impact,points,marks,error,width,chance,prob,early,unsafe = assess(
        samples,odom.R[:,2],radius,ring,motion,preview,delay,lag,fast)
    score = prob-.018*impact[0]-.015*(np.arange(5)!=0)
    idx = np.where(unsafe,-np.inf,score).argmax(1)
    idx[0] = aim.lane
    out = []
    for i,j in enumerate(idx):
        seconds = float(impact[0,i,j])
        valid = seconds>=0
        mode = int(drive[i])
        d = int(delay[i])
        launch_speed = e.speed if not d else (reach[i,d-1]-reach[i,max(d-2,0)])/DT
        heading = normalize(pose[i,j,min(h,d+10),3:])
        out.append(dict(drive=mode,delay=d,lane=int(j),eta=seconds if valid else None,
                        deadline=int(now+round(eta[i]/DT)),feasible=bool(not unsafe[i,j]),
                        early=bool(early[:,i,j].any()),heading=heading.tolist(),
                        speed=float(launch_speed),turn=float(turn[i,j]),
                        point=points[0,i,j].tolist() if valid else None,
                        paint=marks[0,i,j].tolist() if valid else None,
                        gap=float(error[0,i,j]) if valid else None,
                        raw=float(prob[i,j]),sigma=float(width[0,i,j]),
                        support=float((impact[:,i,j]>=0).mean()),
                        uncertainty=float(chance[:,i,j].std())))
    return out


def assess(samples,up,radius,ring,motion,preview,delay,lag,fast=False):
    """Shared first-contact scoring for nominal and corrected hull paths."""
    n,w,sigma,rate = motion
    if fast:
        import launch_physics
        hits = launch_physics.sweep(samples,up,radius,ring)
    else:
        hits = sweep(samples,up,radius,ring)
    impact = hits[...,0]*DT
    points = hits[...,1:]
    # A no-contact row from the kernel has no point.
    points[impact<0] = 0.
    marks = extrapolate(n,w,np.maximum(impact,0.))
    error = angles(points,marks,ring)
    width = np.sqrt(sigma**2+(rate*np.maximum(impact,0.))**2+.14**2)
    if not preview['valid']:
        width = np.hypot(width,.16)
    # Integrate angular uncertainty at each crossing, zero mass on a miss.
    chance = np.where(impact<0,0.,(1-np.exp(-.5*(HALF/width)**2))*
                       np.exp(-.5*error**2/(width**2+.12**2)))
    prob = .5*chance[0]+.125*chance[1:].sum(0)
    early = (impact>=0)&(impact<=delay[None,:,None]*DT)
    unsafe = (impact[0]<0)|early.any(0)|(impact[0]<lag)
    return impact,points,marks,error,width,chance,prob,early,unsafe
