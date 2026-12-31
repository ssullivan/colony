"""Offline inverse control study for half-second cube rotations.

Use the stereo estimate and motor state to shoot for feasible first-touch
poses. Score with a separate fit to recorded target motion after selection.
The fit can extrapolate past the recording. These are simulations only.
"""
import argparse
from pathlib import Path

import numpy as np

from .hull_audit import events, worker_log
from .hull_native import Native
from .hull_report import search_inputs
from .hull_rollout import HULL, STEP, cube_rotation
from .hull_windows import reference
from .outer_audit import write
from .replay import recordings
from .window_geometry import sample


def pool(b,axis):
    """Retain endpoints clear of the previous corner at 1.7 m/s relative speed."""
    ts=np.arange(-20,1)*STEP
    c,r,d,e=sample(np.random.default_rng(339),axis,40000)
    path=c[:,None]+1.7*d[:,None]*ts[:,None]
    pose=np.broadcast_to(r[:,None],(len(r),21,3,3))
    first,_,_=b.contact(path,pose,np.zeros((21,3)),cube_rotation(axis,ts*4*np.pi))
    j=np.where((first==20)&(e<25.65))[0]
    if not len(j):
        raise ValueError('No clear poses sampled')
    return c[j],r[j],d[j]


def shoot(b,state,track,eta,k,poses,count=24,*,initial=None,refine=14):
    """Solve for nine motor parameters from a batch of terminal pose guesses."""
    R,v,w,m,pos=state
    delay=k*np.pi*2/track.rate
    eta+=delay
    ticks=int(np.ceil((eta+.35)*20))
    t=np.arange(6*ticks)/120.
    target,cube=track.predict(t)
    rng=np.random.default_rng(4120)
    axis=track.axis
    lateral=np.r_[0.,axis]
    norm=np.array([1.,0.,0.])
    at=(eta*120+rng.uniform(-4,12,count)-(track.phase+eta*track.rate+np.pi)%(2*np.pi)*120/track.rate+np.pi*120/track.rate).astype(int)
    if at.min()<19 or at.max()>=len(t):
        raise ValueError('Arrival outside rollout')
    if initial is not None:
        count=len(initial)
        at=(np.rint(initial[:,0]*120).astype(int)-1).clip(19,len(t)-1)
    age=np.arange(ticks)[None,:]
    def motor(params):
        brake,up,right,sway,bend,turn,kick,twist,bank=params.T[:,:,None]
        tail=1.-2.*np.clip(brake-age,0.,1.)
        arc=np.clip((eta*10-age)/7.,-1.,1.)
        late=np.clip((age-eta*20+7.)/3.,0.,1.)
        return np.stack([tail,bank+tail*0,up+arc*bend+late*kick,right+arc*turn+late*twist,sway+tail*0],-1).clip(-1,1)
    if initial is None:
        c,r,d=poses
        j=rng.integers(len(c),size=count)
        h=(cube[at]@r[j])[:,:,0]
        targetpoint=target[at]+(cube[at]@c[j,...,None])[...,0]
        vel=120*(target[at]-target[at-1])+1.65*(cube[at]@d[j,...,None])[...,0]
        params=np.zeros((count,9));params[:,0]=2+9*delay;params[:,8]=rng.uniform(-1,1,count)
    else:
        params=initial[:,1:].copy()
    step=np.array([1.,.25,.25,.65,.35,.35,.8,.8,.8])
    def error(params,it):
        p,r=b.rollout(R,v,w,m,motor(params),pos)
        j=np.arange(len(params))
        i=np.tile(at,len(params)//count)
        center=p[j,i]
        rot=r[j,i]
        speed=(center-p[j,i-1])*120
        # First match the terminal pose and velocity. Then penalize early
        # overlap on the cube axes and the distance from the painted cap.
        if it>=7:
            ids=i[:,None]+np.arange(-19,1)
            Q=cube[ids].swapaxes(-1,-2)
            rel=(Q@(p[j[:,None],ids]-target[ids])[...,None])[...,0]
            body=Q@r[j[:,None],ids]
            hull=HULL
            clear=(abs(rel)-abs(body)@hull-.425).max(-1)
            contact=rel[:,-1]+(body[:,-1]@(np.sign(body[:,-1,0])*hull)[...,None])[...,0]
            dist=np.linalg.norm(contact[:,1:],axis=1)
            return np.c_[contact[:,0]+.414,np.maximum(0.,.009-clear[:,:-1]),.22*np.maximum(dist-.185,0),.03*(contact[:,1:]+.17*axis)]
        return np.c_[center-targetpoint[j%count],.10*(rot[:,:,0]-h[j%count]),.065*(speed-vel[j%count])]
    # Damped least squares with forward differences and a short line search.
    for it in range(0 if initial is None else 7,7+refine):
        err=error((params[None]+np.vstack([np.zeros(9),np.eye(9)])[:,None]*step*.005).reshape(-1,9),it).reshape(10,count,-1)
        jac=((err[1:]-err[0])/.005).transpose(1,2,0)
        du=np.linalg.solve(jac.transpose(0,2,1)@jac+np.eye(9)*(.00003 if it<7 else .000005),jac.transpose(0,2,1)@err[0,:,:,None])
        update=step*du[...,0].clip(-2.,2.)
        tests=params[None]-np.array([0.,.25,.65,1.])[:,None,None]*update
        loss=np.square(error(tests.reshape(-1,9),it)).sum(1).reshape(4,count)
        params=tests[loss.argmin(0),np.arange(count)]
        params[:,0]=params[:,0].clip(0.,55)
    cmd=motor(params)
    path,pose=b.rollout(R,v,w,m,cmd,pos)
    tick,angle,_=b.contact(path,pose,target,cube,edges=True)
    scores=[angle]
    for dx in (-.004,.004):
        for dy in (-.01,0,.01):
            for a0 in (-.008,.008):
                scores.append(b.contact(path,pose,target+dx*norm+dy*lateral,cube_rotation(axis,track.phase+t*track.rate+a0),edges=True)[1])
    scores=np.array(scores)
    cost=(scores>180/7).mean(0)+.2*(scores.clip(max=60)/30).mean(0)+.006*delay
    j=cost.argmin()
    return float(cost[j]), float(angle[j]), cmd[j], params[j], float((tick[j]+1)*STEP)


def choose(b,state,track,eta):
    """Slow reference controller for synchronous Unreal experiments only."""
    poses=pool(b,track.axis)
    candidates=[shoot(b,state,track,eta,k,poses) for k in range(8)]
    k=min(range(len(candidates)),key=lambda n:candidates[n][0])
    cost,angle,cmd,params,seconds=candidates[k]
    return cmd,dict(cost=cost,angle=angle,params=params.tolist(),seconds=seconds,
                    delay_s=k*2*np.pi/track.rate,turns=k)


def compare(panel,b):
    states,_,labels,_=events(worker_log(panel))
    for e in recordings(panel):
        if e['arm'] not in ('hull_windows','hull_history') or e['task']['spin'][0]!=.5:
            raise ValueError('Expected half-second window recordings')
        i,=[i for i,x in enumerate(e['outer']) if 'hull_plan' in x]
        args,tr=search_inputs(e,i,True,extended=True)
        if tr is None:
            raise ValueError('Missing visual fit')
        poses=pool(b,tr.axis)
        candidates=[shoot(b,args[0],tr,args[-1],k,poses) for k in range(8)]
        selected=min(range(len(candidates)),key=lambda k:candidates[k][0])
        measured=reference(e,i,labels,states)
        R,v,w,m,pos=args[0]
        for k,(cost,angle,cmd,_,_) in enumerate(candidates):
            path,pose=b.rollout(R,v,w,m,cmd[None],pos)
            target,cube=measured(np.arange(path.shape[1])*STEP)
            tick,error,_=b.contact(path,pose,target,cube,edges=True)
            elapsed=(tick[0]+1)*STEP if tick[0]>=0 else None
            yield dict(seed=e['seed'],turns=k,selected=int(k==selected),cost=cost,
                       planned_deg=angle,simulated_deg=error[0],simulated_s=elapsed,
                       hit=int(tick[0]>=0 and error[0]<=180/7),
                       extrapolated_s=max(0.,elapsed-.05*(len(e['ack'])-i-1)) if elapsed else None)
        print(e['seed'],selected,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',nargs='+',type=Path)
    args=parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    engine=Native()
    write(args.out,[row for p in args.panels for row in compare(p,engine)])
