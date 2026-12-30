"""Opt-in accelerated launch calculations. Never share motion between exposures."""
import ctypes as c
from functools import lru_cache
from pathlib import Path

import numpy as np

from course_hold import DECAY
from strategic import DT

DLL = Path(__file__).resolve().parents[1]/'Local'/'launch_kernels.dll'


@lru_cache(None)
def kernels():
    lib = c.CDLL(str(DLL))
    i,p = c.c_int,c.c_void_p
    for name,signature in [('swept_hull',[i,i,i,c.c_double,p,p,p]),
                           ('launch_paths',[i,i,i]+[p]*12),
                           ('launch_motor',[i,i,i]+[p]*5)]:
        fn = getattr(lib,name)
        fn.argtypes,fn.restype = signature,None
    return lib


def packed(arrays):
    blocks = []
    for x,shape in arrays:
        a = np.ascontiguousarray(x,dtype=np.float64)
        if a.shape!=shape:
            raise ValueError(f'Expected {shape}, got {a.shape}')
        blocks.append(a)
    return blocks


def sweep(poses,up,radius,ring):
    a = np.ascontiguousarray(poses,dtype=np.float64)
    if a.ndim<2 or a.shape[-1]!=6 or a.shape[-2]<2 or radius<=0 or a.size>=2**31:
        raise ValueError('Bad hull paths')
    u, = packed([(up,(3,))])
    result = np.empty((*a.shape[:-2],4))
    kernels().swept_hull(result.size//4,a.shape[-2]-1,int(ring),radius,u.ctypes.data,
                         a.ctypes.data,result.ctypes.data)
    return result


def paths(R,reach,lag,directions,target,times,drift,center=None,blend=None,spread=None,tangent=None):
    m,h = reach.shape
    perturbed = center is not None
    if not 0<m<=256 or not 0<h<=180:
        raise ValueError('Unsupported horizon')
    inputs = [(R[:,:2].T,(2,3)),(reach,(m,h)),(lag,(m,5)),(directions,(m,5,3)),
              (target,(h+1,3)),(times,(h,)),(drift,(h,))]
    if perturbed:
        inputs.extend([(center,(h,3)),(blend,(m,1,h)),(spread,(h,)),(tangent,(m,5,3))])
    blocks = packed(inputs)
    pointers = [a.ctypes.data for a in blocks]
    out = np.empty(((5,) if perturbed else ())+(m,5,h+1,6))
    kernels().launch_paths(5*m,h,int(perturbed),*pointers,*([None]*(11-len(pointers))),out.ctypes.data)
    return out


class MotorBank:
    """Snapshot of the learned motor response and recent commands for one observation."""
    def __init__(self,e):
        self.delay = int(e.delay)
        if not 0<=self.delay<=5:
            raise ValueError('Unsupported motor delay')
        self.state = np.array([DT,DECAY,e.speed,e.motor,e.top,e.scale,e.strength,e.current],dtype=np.float64)
        self.history = np.asarray(list(e.commands)[-self.delay:] if self.delay else [],dtype=np.float64)
        if self.state.shape!=(8,) or self.history.shape!=(self.delay,):
            raise ValueError('Incomplete command history')
        params = [w.detach().numpy() for w in e.policy.gains.parameters()]
        shapes = [(16,6),(16,),(2,16),(2,)]
        if [w.shape for w in params]!=shapes:
            raise ValueError('Expected the calibrated 6-16-2 Surge controller')
        self.weights = np.concatenate([w.flatten() for w in params]).astype(np.float64)
        self.table = {}
        self.saved = {}
        self.hits = self.reused = 0

    def predict(self,requests):
        u = np.ascontiguousarray(requests,dtype=np.float64)
        if u.ndim!=2 or u.size>=2**31:
            raise ValueError('Expected a command matrix')
        speed = np.empty_like(u)
        kernels().launch_motor(*u.shape,self.delay,self.state.ctypes.data,self.history.ctypes.data,
                               self.weights.ctypes.data,u.ctypes.data,speed.ctypes.data)
        return speed

    def remember(self,drive,delay,speed):
        # Only true simulated steps. Never reuse the shifted long-hold approximation.
        for mode,d,curve in zip(drive,delay,speed):
            if mode in (2,4):
                self.saved[int(mode),int(d)] = curve

    def alternatives(self,drive,delay,recovery):
        out = []
        for mode,d in zip(drive,delay):
            length = int(d)+recovery
            curve = self.saved.get((int(mode),int(d)))
            if curve is None or len(curve)<length:
                u = np.full((1,length),1.6)
                u[0,:d] = np.nan if mode==4 else 0.
                curve = self.predict(u)[0]
            else:
                self.reused += 1
            out.append(curve[:length])
        return out


def bank(e):
    if not getattr(e,'fast_launch',False):
        return None
    if getattr(e,'_launch',None) is None:
        e._launch = MotorBank(e)
    return e._launch
