"""Optional CPU acceleration for the two batched hull search operations."""
import ctypes
from functools import lru_cache
from pathlib import Path

import numpy as np


DLL = Path(__file__).resolve().parents[2]/'Local'/'hull_kernels.dll'
SHAPES = {1:'hull_spiky',3:'hull_octahedron',4:'hull_cylinder',5:'hull_ring'}


def surface_ready(path=DLL):
    """Older cube-only builds can still run Glimpse."""
    from .edge_calibration import WEIGHTS
    if not WEIGHTS.is_file() or not path.is_file():
        return False
    try:
        lib = ctypes.CDLL(str(path))
    except OSError:
        return False
    return all(hasattr(lib,key) for key in ('hull_path','hull_touch','hull_support',*SHAPES.values()))


@lru_cache(None)
def support_kernel(path=DLL):
    f = getattr(ctypes.CDLL(str(path)),'hull_support',None) if path.is_file() else None
    if f is not None:
        array = np.ctypeslib.ndpointer(np.float64,flags='C_CONTIGUOUS')
        f.argtypes = [ctypes.c_int,ctypes.c_int,array,array,array]
        f.restype = None
    return f


def support(uv,rays):
    f = support_kernel()
    if f is None or rays.shape!=(2,32) or uv.shape[-1]!=2:
        return (uv@rays).max(-2)
    result = np.empty((*uv.shape[:-2],32))
    f(result.size//32,uv.shape[-2],np.ascontiguousarray(uv,dtype=float),
      np.ascontiguousarray(rays,dtype=float),result)
    return result


class Native:
    def __init__(self,path=DLL,*,shape=2):
        self.lib = ctypes.CDLL(str(path))
        array = np.ctypeslib.ndpointer(np.float64,flags='C_CONTIGUOUS')
        for function,n in ((self.lib.hull_path,4),(self.lib.hull_touch,5)):
            function.argtypes = [ctypes.c_int,ctypes.c_int]+[array]*n
            function.restype = None
        self.shape = shape
        self.can_resume = hasattr(self.lib,'hull_prefix') and hasattr(self.lib,'hull_resume')
        if self.can_resume:
            self.lib.hull_prefix.argtypes = [ctypes.c_int]+[array]*5
            self.lib.hull_prefix.restype = None
            self.lib.hull_resume.argtypes = self.lib.hull_path.argtypes
            self.lib.hull_resume.restype = None
        self.edges = (getattr(self.lib,'hull_edges',None) if shape==2 else
                      getattr(self.lib,SHAPES[shape]))
        if self.edges is not None:
            self.edges.argtypes = self.lib.hull_touch.argtypes
            self.edges.restype = None

    def rollout(self,rotation,velocity,gyro,motors,commands,origin):
        state = np.concatenate([np.ravel(x) for x in (rotation,velocity,gyro,motors,origin)]).astype(float)
        if state.size!=23:
            raise ValueError('Invalid hull state')
        return self._run(state,commands,self.lib.hull_path)

    def prefix(self,state,commands):
        """Integrate one shared prefix, retaining all five motor states and the flow origin."""
        initial = np.concatenate([np.ravel(x) for x in state]).astype(float)
        u = np.ascontiguousarray(commands,dtype=float).clip(-1.,1.)
        if (initial.size!=23 or u.ndim!=2 or not len(u) or u.shape[1]!=5
                or not np.isfinite(initial).all() or not np.isfinite(u).all()):
            raise ValueError('Invalid shared prefix')
        path = np.empty((1,len(u)*6,3))
        poses = np.empty((1,len(u)*6,3,3))
        checkpoint = np.empty(26)
        self.lib.hull_prefix(len(u),initial,u,path,poses,checkpoint)
        return path,poses,checkpoint

    def resume(self,checkpoint,commands):
        if np.shape(checkpoint)!=(26,):
            raise ValueError('Invalid hull checkpoint')
        return self._run(np.ascontiguousarray(checkpoint,dtype=float),commands,self.lib.hull_resume)

    def _run(self,state,commands,kernel):
        u = np.ascontiguousarray(commands,dtype=float).clip(-1.,1.)
        n,ticks,width = u.shape
        if width!=5 or not np.isfinite(u).all() or not np.isfinite(state).all():
            raise ValueError('Invalid hull state or controls')
        path = np.empty((n,ticks*6,3))
        poses = np.empty((n,ticks*6,3,3))
        kernel(n,ticks,state,u,path,poses)
        return path,poses

    def contact(self,path,poses,target,cube,*,edges=False):
        n,t,_ = path.shape
        args = [np.ascontiguousarray(x,dtype=float) for x in (path,poses,target,cube)]
        if [a.shape for a in args]!=[(n,t,3),(n,t,3,3),(t,3),(t,3,3)]:
            raise ValueError('Mismatched hull and cube tracks')
        result = np.empty((n,2))
        kernel = self.edges if (edges or self.shape!=2) and self.edges is not None else self.lib.hull_touch
        kernel(n,t,*args,result)
        if edges and self.edges is None:
            from .hull_rollout import clipped_contact
            return clipped_contact(*args,result[:,0].astype(int),result[:,1],None)
        return result[:,0].astype(int),result[:,1],None
