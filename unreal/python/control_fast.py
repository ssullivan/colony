"""Switchable inference optimizations. A frame's jobs finish before its command."""
from concurrent.futures import ThreadPoolExecutor
import ctypes as c
from functools import lru_cache
import os
from pathlib import Path
import time

import numpy as np
import torch


def stable_gaze(aim):
    # Degrees. Limit sub-pixel actuator jitter after all learned gaze,
    # fixation and search requests. Keep measured pose at full precision.
    return tuple(round(float(v)*4096)/4096 for v in aim)


KERNELS = Path(__file__).resolve().parents[1]/'Local'/'control_kernels.dll'
OPTIMIZED = 'map,reuse,overlap,detector,encode,drive,gaze'
DEFAULT = OPTIMIZED if KERNELS.is_file() else 'reference'


def settings():
    # Read overrides at process start or between runs. An unbuilt checkout
    # stays on the complete reference path until build-control.cmd runs.
    override = os.environ.get('COLONY_FAST')
    if override is None:
        return DEFAULT
    return override or 'reference'


def enabled(name):
    return name in settings().split(',')


@lru_cache(None)
def library():
    path = KERNELS
    if not path.exists():
        raise RuntimeError('Run build-control.cmd or disable map in COLONY_FAST')
    dll = c.CDLL(str(path))
    i,d,p = c.c_int,c.c_double,c.c_void_p
    dll.read_grid.argtypes = [i,p,p,p,i,p,d,d,d,p,p,p,p,p]
    dll.read_grid.restype = None
    dll.features.argtypes = [i,p,p,p,p,d,p,p]
    dll.features.restype = i
    dll.octants.argtypes = [i,i,p,p,p,p,p]
    dll.octants.restype = None
    return dll


_decay = np.exp2(-np.arange(300,dtype=np.int32)/30.)
_weight = np.exp2(-np.arange(300,dtype=np.int32)/100.)


def read_grid(grid,x,t,inner):
    ids = np.fromiter(grid.active,dtype=np.int32,count=len(grid.active))
    n = len(ids)
    origin = np.ascontiguousarray(x,np.float64).reshape(3)
    xyz = np.empty((n,3))
    keep,age,stale = np.empty((3,n),np.int32)
    counts = np.empty(2,np.int32)
    library().read_grid(n,ids.ctypes.data,grid.tag.ctypes.data,grid.time.ctypes.data,t,
                        origin.ctypes.data,grid.size,grid.radius,inner,keep.ctypes.data,
                        xyz.ctypes.data,age.ctypes.data,stale.ctypes.data,counts.ctypes.data)
    count,drop = counts
    grid.active.difference_update(stale[:drop].tolist())
    return xyz[:count],grid.value[keep[:count]]*_weight[age[:count]],age[:count]


def features(xyz,w,age,size,pos):
    n = len(w)
    if (xyz.shape!=(n,3) or w.shape!=(n,) or age.shape!=(n,) or pos.shape!=(3,)
        or not all(a.flags.c_contiguous for a in (xyz,w,age,pos))
        or xyz.dtype!=np.float64 or w.dtype!=np.float64 or pos.dtype!=np.float64
        or age.dtype!=np.int32 or not n or age.min()<0 or age.max()>=300):
        return None
    out = np.empty((n,14),np.float32)
    ok = library().features(n,xyz.ctypes.data,w.ctypes.data,age.ctypes.data,pos.ctypes.data,
                            size,_decay.ctypes.data,out.ctypes.data)
    return out if ok else None


def octants(centers,sides,history):
    n = len(centers)
    centers = np.ascontiguousarray(centers,np.float64).reshape(n,3)
    sides = np.ascontiguousarray(sides,np.float64).reshape(n)
    votes = np.zeros((n,2),np.int32)
    for o,p in history:
        origin = np.ascontiguousarray(o,np.float64).reshape(3)
        points = np.ascontiguousarray(p,np.float64).reshape(-1,3)
        library().octants(n,len(points),centers.ctypes.data,sides.ctypes.data,
                          origin.ctypes.data,points.ctypes.data,votes.ctypes.data)
    hit,free = votes.T.astype(np.int64)
    return centers,sides,np.clip(hit-.45*free,-3,4),hit+free


_pool = ThreadPoolExecutor(max_workers=3,thread_name_prefix='ColonyFrame')


@torch.inference_mode()
def _job(frame,fn,args):
    start = time.perf_counter()
    result = fn(*args)
    return frame,result,1000*(time.perf_counter()-start)


def submit(frame,fn,*args):
    return _pool.submit(_job,frame,fn,args)


def join(frame,job):
    key,result,elapsed = job.result()
    if key!=frame:
        raise RuntimeError('Frame mismatch in control worker')
    return result,elapsed
