"""Sparse shared-weight encoding of calibrated monochrome patches."""
import torch
from torch import nn
from torch.nn import functional as F

grid = torch.cartesian_prod(*[torch.arange(-5.,6.)]*2)


def patches(image,uv,retina=None):
    if retina:
        import native_retina as native
        return native.read(image,native.retina(uv.reshape(-1,1,2)+grid,retina))
    coords = (uv.reshape(-1,1,2)+grid-127.5)/128
    return F.grid_sample(image.float()[None,None],coords[None],align_corners=False)[0,0]


class Descriptor(nn.Module):
    def __init__(self,state=None):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(121,64),nn.ReLU(),nn.Linear(64,32))
        if state is not None:
            self.load_state_dict(state)

    def forward(self,x):
        centered = x-x.mean(-1,keepdim=True)
        norm = centered.square().mean(-1,keepdim=True).clamp_min(4.).rsqrt()
        return F.normalize(self.net(centered*norm),dim=-1)

    @torch.no_grad()
    def refine(self,image,old,uv,ray,baseline,rig,depth,static,retina=None):
        """Search the old image along the inverse-depth epipolar line."""
        import numpy as np
        f = rig.focal
        d = f*rig.baseline/depth
        # One disparity pixel corresponds to a different motion in each view.
        p = ray+baseline/depth[:,None]
        unit = p[:,1:]/p[:,:1].clip(.1)
        sensitivity = np.linalg.norm(baseline[1:]-unit*baseline[0],axis=1)/(rig.baseline*p[:,0].clip(.1))
        ids = np.flatnonzero(static&(p[:,0]>.3)&(sensitivity>2.5)&(d>1)&
                             (abs(unit).max(1)*f<115)&(abs(uv-127.5).max(1)<120))
        mask = np.zeros(len(depth),bool)
        if not len(ids):
            return mask
        step = np.minimum(.28,.75/sensitivity[ids])
        shifts = np.arange(-6,7)
        disp = d[ids,None]+step[:,None]*shifts
        v = ray[ids,None]+baseline*disp[:,:,None]/(f*rig.baseline)
        coords = 127.5+v[:,:,1:]*[f,-f]/v[:,:,:1].clip(.1)
        query = patches(image,torch.from_numpy(uv[ids]).float(),retina)
        bank = patches(old,torch.as_tensor(coords,dtype=torch.float32),retina)
        enc = self(torch.cat([query,bank]))
        similarity = (enc[:len(ids),None]*enc[len(ids):].reshape(len(ids),13,-1)).sum(2).numpy()
        valid = (disp>.7)&(v[:,:,0]>.25)&(abs(coords-127.5).max(2)<120)
        similarity[~valid] = -2
        k = similarity.argmax(1)
        row = np.arange(len(k))
        best = similarity[row,k]
        rival = np.where(abs(shifts-shifts[k,None])>=3,similarity,-2).max(1)
        left,right = similarity[row,(k-1).clip(0)],similarity[row,(k+1).clip(max=12)]
        sub = (.5*(right-left)/np.maximum(.001,2*best-left-right)).clip(-.5,.5)
        offset = step*(shifts[k]+sub)
        use = ((best>.80)&(best-rival>.09)&(left>-1)&(right>-1)&(k>0)&(k<12)&
               (query.std(1).numpy()>3)&(abs(offset)<.32*d[ids]))
        chosen = ids[use]
        mask[chosen] = True
        depth[chosen] = f*rig.baseline/(d[chosen]+.7*offset[use])
        return mask
