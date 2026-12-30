"""Common physical crop convention for the paired specimen bench and inference."""
import numpy as np
from projection import rectilinear_uv_to_retinal_uv


def projected_box(xy,side,cfg):
    if cfg is not None and cfg.mode=='warped':
        axis = np.linspace(-.5,.5,9)
        local = np.stack(np.meshgrid(axis,axis),-1).reshape(-1,2)
        pts = rectilinear_uv_to_retinal_uv((xy+side*local+.5)/256,cfg)*256-.5
        xy = (pts.max(0)+pts.min(0))*.5
        side = np.ptp(pts,axis=0).max()
    side = min(256,max(1,round(side)))
    a,b = np.clip(np.rint(xy+.5-side/2),0,256-side).astype(int)
    return int(a),int(b),side
