"""Optional CPU acceleration for the two batched hull search operations."""
import ctypes
from pathlib import Path

import numpy as np


DLL = Path(__file__).resolve().parents[2]/'Local'/'hull_kernels.dll'


class Native:
    def __init__(self,path=DLL):
        self.lib = ctypes.CDLL(str(path))
        array = np.ctypeslib.ndpointer(np.float64,flags='C_CONTIGUOUS')
        for function,n in ((self.lib.hull_path,4),(self.lib.hull_touch,5)):
            function.argtypes = [ctypes.c_int,ctypes.c_int]+[array]*n
            function.restype = None
        self.edges = getattr(self.lib,'hull_edges',None)
        if self.edges is not None:
            self.edges.argtypes = self.lib.hull_touch.argtypes
            self.edges.restype = None

    def rollout(self,rotation,velocity,gyro,motors,commands,origin):
        state = np.concatenate([np.ravel(x) for x in (rotation,velocity,gyro,motors,origin)]).astype(float)
        u = np.ascontiguousarray(commands,dtype=float).clip(-1.,1.)
        n,ticks,width = u.shape
        if width!=5 or state.size!=23 or not np.isfinite(u).all() or not np.isfinite(state).all():
            raise ValueError('Invalid hull state or controls')
        path = np.empty((n,ticks*6,3))
        poses = np.empty((n,ticks*6,3,3))
        self.lib.hull_path(n,ticks,state,u,path,poses)
        return path,poses

    def contact(self,path,poses,target,cube,*,edges=False):
        n,t,_ = path.shape
        args = [np.ascontiguousarray(x,dtype=float) for x in (path,poses,target,cube)]
        if [a.shape for a in args]!=[(n,t,3),(n,t,3,3),(t,3),(t,3,3)]:
            raise ValueError('Mismatched hull and cube tracks')
        result = np.empty((n,2))
        kernel = self.edges if edges and self.edges is not None else self.lib.hull_touch
        kernel(n,t,*args,result)
        if edges and self.edges is None:
            from .hull_rollout import clipped_contact
            return clipped_contact(*args,result[:,0].astype(int),result[:,1],None)
        return result[:,0].astype(int),result[:,1],None
