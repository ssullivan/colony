"""CPU development screen. Synthetic sensor and actuator approximations only.

This intentionally omits stereo rendering, the World encoder, the student and
the low-level fin controller. All live accuracy claims require Unreal swims.
"""
import argparse
import math
from pathlib import Path
from types import SimpleNamespace
import numpy as np
import torch
from .paint import NOSE,RADIUS
from .policy import DT
from .timing import PaintHistory
from .outer_split import MOTION
from .outer_audit import write
from .spin_trial import CLOCK,TURN,STUDENT,LEAD,VisualSteering,load_timing,load_pursuit
from . import phase_guard as models


def path(period,tilt,direction,phase,mode,seed,ticks):
    rng=np.random.default_rng(seed)
    at=(np.arange(ticks+1)+1)*DT
    theta=phase+direction*at*math.tau/period
    a=math.radians(tilt)
    mark=np.stack([-np.cos(theta),-np.cos(a)*np.sin(theta),np.sin(a)*np.sin(theta)],1)
    base=np.array([7.,.8*rng.choice([-1,1]),.55*rng.choice([-1,1])])
    axis=np.array([[0,0,0],[0,1,0],[0,0,1],[0,2**-.5,2**-.5]])[mode]
    target=base+axis*rng.uniform(.43,.78)*np.sin(at[:,None]*math.tau/rng.uniform(5.,7.8)+rng.uniform(0,math.tau))
    return target,mark


def axes(p,y):
    cp,sp,cy,sy=math.cos(p),math.sin(p),math.cos(y),math.sin(y)
    return np.array([[cp*cy,-sy,-sp*cy],[cp*sy,cy,-sp*sy],[sp,0.,cp]])


def unit(x):
    return x/max(1e-8,np.linalg.norm(x))


def swim(clock,lead,arm,target,mark,seed,ticks,trace=None):
    # Identical disturbances for all arms on a case, including after missed frames.
    rng=np.random.default_rng(seed+1173)
    noise=rng.normal(size=(ticks,8))
    dt=DT
    motor_lag=rng.uniform(.16,.36)
    authority=rng.uniform(.84,1.)
    drift=rng.uniform(-.025,.025,3)
    controller=models.control(clock,arm,MOTION)
    pursuit=models.motion(arm)(lead,perspective=False)
    history=PaintHistory()
    pace=SimpleNamespace(correction=controller)
    pos=np.zeros(3)
    v=np.zeros(3)
    sp=0.
    rates=np.zeros(2)
    head=np.zeros(2)
    depth=6.45
    efforts=0.
    first=None
    for i in range(ticks):
        R=axes(*head)
        delta=target[i]-pos
        observed=delta+noise[i,:3]*(.005+.002*np.linalg.norm(delta))
        distance=np.linalg.norm(observed)
        look=R.T@observed
        visible=look[0]>.72 and max(abs(look[1:]))+.43<look[0]*.84
        forward=R[:,0]
        if visible:
            depth=distance-NOSE-RADIUS
        else:
            depth=max(0.,depth-dt*v[0])
        pace.box=(0.,0.,1.) if visible else None
        pace.gap=depth
        pace.normal=None
        if visible and -mark[i]@unit(delta)>.83 and noise[i,7]>-1.9:
            pace.normal=unit(mark[i]+noise[i,3:6]*.018)
            if first is None:
                first=i*dt
        sample=[0.,0.,0.] if pace.normal is None else [abs(pace.normal[1]),abs(pace.normal[2]),1.]
        pace.window=history.push(torch.tensor(sample,dtype=torch.float32))
        pace.forward=float(forward[0])
        pace.speed=sp
        pace.crossing=None
        sight=torch.tensor([math.atan2(look[2],math.hypot(*look[:2])),math.atan2(look[1],look[0]),.1,1.],
                           dtype=torch.float32) if visible else torch.zeros(4)
        pursuit.origin=pos.copy()
        pursuit.track.R=R
        pursuit.track.velocity=v.copy()
        pursuit.track.gyro=np.array([0.,-rates[0],rates[1]])
        controller.remaining=(ticks-i)*dt
        controller.motor=sp
        controller.delay=round((motor_lag-.16)/dt)
        request,_=pursuit.step(sight,pace)
        if request is None:
            request=sight[:2]*2
        if hasattr(controller,'redirect'):
            request=controller.redirect(request)
        feedback=torch.tensor([pace.gap,sp,.92],dtype=torch.float32)
        _,prediction=clock(pace.window,feedback)
        speed,_=controller.request(pace,prediction,feedback)
        desired=min(1.6,max(-.9,float(speed)))
        if trace is not None:
            trace.append(dict(i=i,visible=visible,seen=pace.normal is not None,
                              gap=pace.gap,speed=sp,heading=head.tolist(),desired=desired,
                              actual_gap=target[i,0]-pos[0]-NOSE*forward[0]-RADIUS,
                              lateral=np.linalg.norm(delta[1:]-NOSE*forward[1:]),
                              **{k:controller.trace[-1].get(k) for k in ('rate','confidence','phase_time','mode_sync','speed_bias')}))
        controller.queued_thrust=desired
        efforts+=abs(desired)*dt
        rates+=dt/.16*(np.clip(request.numpy(),-1.5,1.5)-rates)
        head+=rates*dt
        head[0]=np.clip(head[0],-1.5,1.5)
        sp+=float(np.clip((desired*authority-sp)*dt/motor_lag,-.13,.11))
        f=axes(*head)[:,0]
        v+=(sp*f+drift-v)*np.array([.55,.22,.22])
        old=pos+NOSE*forward-target[i]
        pos+=v*dt
        diff=pos+NOSE*f-target[i+1]
        if diff@diff<=RADIUS**2:
            q=(np.linalg.norm(old)-RADIUS)/max(1e-7,np.linalg.norm(old)-np.linalg.norm(diff))
            q=min(1.,max(0.,q))
            radial=unit(old+q*(diff-old))
            patch=unit(mark[i]+q*(mark[i+1]-mark[i]))
            err=math.degrees(math.acos(float(np.clip(radial@patch,-1.,1.))))
            hit=int(err<=180/7)
            return dict(hit=hit,angle_deg=err,timeout=0,first_s=first,contact_s=(i+q)*dt,
                        cost_s=(i+q)*dt if hit else ticks*dt)
        if pos[0]>target[i,0]+2.5 and v[0]>0:
            break
    return dict(hit=0,angle_deg=None,timeout=1,first_s=first,contact_s=None,cost_s=ticks*dt)


@torch.inference_mode()
def screen(out,arms,periods,n=8,seed=519501,randomize=False,start_index=0):
    if out.exists() or n<1 or len(set(arms))!=len(arms) or len(set(periods))!=len(periods):
        raise ValueError('Supply a fresh file and distinct comparisons')
    if not 0<=start_index<len(periods):
        raise ValueError('Invalid first period index')
    torch.set_num_threads(1)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    ticks=335+round(2*max(periods)/DT)
    rows=[]
    for j,period in enumerate(periods):
        if j<start_index:
            continue
        order=np.random.default_rng(seed+j).permutation(n)
        for k in range(n):
            case=seed+1000*j+k
            rng=np.random.default_rng(case)
            phase=math.tau*((k+.3)/n+j*.317)
            tilt=rng.uniform(15,75)*rng.choice([-1,1])
            direction=(-1)**(k//2+j)
            mode=(k+j)%4
            if randomize:
                phase=math.tau*(order[k]+rng.uniform())/n
                direction=1 if (k//4+j)%2 else -1
                mode=(k+j)%4
            target,mark=path(period,tilt,direction,phase,mode,case,ticks)
            for arm in arms:
                r=swim(clock,lead,arm,target,mark,case,ticks)
                rows.append(dict(seed=case,arm=arm,period=period,mode=mode,tilt=tilt,direction=direction,
                                 limit_ticks=ticks,phase=phase,**r))
        write(out,rows)
        print(period,{a:sum(r['hit'] for r in rows if r['arm']==a and r['period']==period) for a in arms},flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('--arms',nargs='+',default=['adaptive','windows','joint','edge'])
    p.add_argument('--periods',nargs='+',type=float,default=[1.3,1.8,3.,6.,10.,12.,15.,20.,25.5])
    p.add_argument('--n',type=int,default=8)
    p.add_argument('--seed',type=int,default=519501)
    p.add_argument('--randomize',action='store_true')
    p.add_argument('--start-index',type=int,default=0,help='Skip completed period blocks with original seeds and deadline')
    screen(**vars(p.parse_args()))
