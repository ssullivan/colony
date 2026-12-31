"""Batched 120 Hz free-swimming model for the neutral-water cube trials."""
import numpy as np

STEP = 1./120
SUBSTEPS = 6
RESPONSE = 1.-np.exp(-STEP/.09)
HULL = np.array([.14,.036,.045])
INERTIA = .9/3*(np.sum((HULL*100)**2)-(HULL*100)**2)
DRAG = np.array([.55,3.,3.])
SQUARED = np.array([.7,1.8,1.8])
TORQUE = np.array([-120.,-650.,820.])
DAMPING = np.array([58.,420.,440.])


def motor_state(sensors,previous):
    """The fin has the same low-pass response as the sensed motors."""
    fin = 0.
    for demand in previous:
        fin += (1.-np.exp(-STEP*SUBSTEPS/.09))*(demand-fin)
    return np.r_[sensors[11:15],fin]


def rollout(rotation,velocity,gyro,motors,commands,origin):
    """Return displacements and hull orientations after every physics step."""
    commands = np.asarray(commands,dtype=float)
    if commands.ndim!=3 or commands.shape[-1]!=5 or not np.isfinite(commands).all():
        raise ValueError('Expected finite batch x exposures x five motor demands')
    n,ticks,_ = commands.shape
    pos = np.zeros((n,3))
    R,v,w,m = [np.broadcast_to(x,(n,*np.shape(x))).copy().astype(float)
               for x in (rotation,velocity,gyro,motors)]
    path = np.empty((ticks*SUBSTEPS,n,3))
    poses = np.empty((ticks*SUBSTEPS,n,3,3))
    skew = np.zeros_like(R)
    for i,u in enumerate(commands.clip(-1.,1.).transpose(1,0,2)):
        for k in range(SUBSTEPS):
            m += RESPONSE*(u-m)
            water = v.copy()
            water[:,0] -= .04*np.sin((pos[:,2]+origin[2]+4.5)/3.)
            water[:,1] -= .05*np.cos((pos[:,0]+origin[0])/5.)
            local = np.einsum('nji,nj->ni',R,water)
            force = -(DRAG+SQUARED*abs(local))*local
            force[:,0] += 2.10*m[:,0]
            force[:,1] += 1.55*m[:,4]
            v += STEP/.9*np.einsum('nij,nj->ni',R,force)
            pos += STEP*v
            w += STEP*(TORQUE*m[:,1:4]-DAMPING*w)/INERTIA
            # Body-frame incremental rotation through third order.
            x,y,z = (STEP*w).T
            skew[:,0,1],skew[:,0,2],skew[:,1,2] = -z,y,-x
            skew[:,1,0],skew[:,2,0],skew[:,2,1] = z,-y,x
            second = skew@skew
            R += R@(skew+.5*second+(second@skew)/6.)
            j = i*SUBSTEPS+k
            path[j],poses[j] = pos,R
    return path.transpose(1,0,2),poses.transpose(1,0,2,3)


def forecast(offsets,gap,rotation,axis,phase,rate,t):
    """Estimate translating center and rotating axes from the sensor prefix."""
    along = gap+.425+.15*rotation[0,0]-.04
    yz = [np.interp(t,np.arange(7)*.5,row) for row in offsets[::-1]]
    center = np.column_stack((np.full_like(t,along),*yz))
    return center,cube_rotation(axis,phase+t*rate)


def cube_rotation(axis,phase):
    """World coordinates of the cube's local axes given the spin tangent."""
    right,up = axis
    K = np.array([[0.,right,up],[-right,0.,0.],[-up,0.,0.]])
    phase = np.asarray(phase)[...,None,None]
    return np.eye(3)+np.sin(phase)*K+(1.-np.cos(phase))*(K@K)


def clipped_contact(path,poses,target,cube,first,angle,corner):
    """For edge-only overlaps, locate the intersection instead of a distant vertex."""
    ids = np.flatnonzero(first>=0)
    if not len(ids):
        return first,angle,corner
    at = first[ids]
    inv = cube[at].swapaxes(-1,-2)
    centers = (inv@(path[ids,at]-target[at])[...,None])[...,0]
    axes = inv@poses[ids,at]
    signs = np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)])
    vertices = centers[:,None]+(signs*HULL)@axes.swapaxes(-1,-2)
    mask = (abs(vertices).max(-1)>.425).all(-1)
    if not mask.any():
        return first,angle,corner
    ids,centers,axes = ids[mask],centers[mask],axes[mask]
    # Clip each of the twelve edges against the opposite box's six planes.
    # Test both directions to cover a cube corner entering a broad hull face.
    start,dim = np.nonzero(signs<0)
    end = start+(4>>dim)
    def clip(points,extent):
        a = points[:,start]
        d = points[:,end]-a
        parallel = abs(d)<1.e-12
        outside = (parallel & (abs(a)>extent)).any(-1)
        denom = np.where(parallel,1.,d)
        lo,hi = (-extent-a)/denom,(extent-a)/denom
        lower = np.maximum(0.,np.where(parallel,0.,np.minimum(lo,hi)).max(-1))
        upper = np.minimum(1.,np.where(parallel,1.,np.maximum(lo,hi)).min(-1))
        length = np.linalg.norm(d,axis=-1)*(upper-lower)
        return a+.5*(lower+upper)[...,None]*d,np.where(outside,-1.,length)
    on_cube,d1 = clip(vertices[mask],.425)
    on_hull,d2 = clip((signs*.425-centers[:,None])@axes,HULL)
    points = np.concatenate((on_cube,centers[:,None]+on_hull@axes.swapaxes(-1,-2)),1)
    spans = np.concatenate((d1,d2),1)
    # Treat equal spans as a tie regardless of matrix multiplication order.
    j = np.round(spans,10).argmax(1)
    valid = spans.max(1)>=0
    contact = points[np.arange(len(ids)),j]
    angle[ids[valid]] = np.degrees(np.arctan2(np.linalg.norm(contact[valid,1:],axis=1),-contact[valid,0]))
    if corner is not None:
        local = ((contact-centers)[:,None]@axes)[:,0]
        corner[ids[valid]] = local[valid]
    return first,angle,corner


def first_contact(path,poses,target,cube):
    """First overlapping oriented boxes. Approximate impact by nearest vertex."""
    # Keep all three face normals from each box and nine edge cross products.
    p = np.einsum('...ji,...j->...i',cube,path-target)
    R = cube.swapaxes(-1,-2)@poses
    width = abs(R)
    inside = (abs(p)<=.425+width@HULL).all(-1)
    q = np.einsum('...ji,...j->...i',R,p)
    inside &= (abs(q)<=HULL+.425*width.sum(-2)).all(-1)
    batch,tick = np.nonzero(inside)
    U = R[batch,tick]
    v = p[batch,tick]
    for i in range(3):
        j,k = (i+1)%3,(i+2)%3
        edge = abs(v[:,j,None]*U[:,k]-v[:,k,None]*U[:,j])
        # On axis e_i x U_l, the remaining two hull projections are
        # entries in row i of the orthogonal matrix, interchanged.
        reach = .425*(abs(U[:,j])+abs(U[:,k]))
        reach += np.roll(abs(U[:,i]),1,axis=1)*np.roll(HULL,-1)
        reach += np.roll(abs(U[:,i]),-1,axis=1)*np.roll(HULL,1)
        inside[batch,tick] &= (edge<=reach+1.e-9).all(1)
    hit = inside.any(1)
    first = inside.argmax(1)
    ids = np.arange(len(first))
    corners = np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)])*HULL
    points = p[ids,first,None]+corners@R[ids,first].transpose(0,2,1)
    choice = np.abs(points).max(-1).argmin(1)
    point = points[ids,choice]
    angle = np.degrees(np.arctan2(np.linalg.norm(point[:,1:],axis=1),-point[:,0]))
    return np.where(hit,first,-1),np.where(hit,angle,180.),corners[choice]
