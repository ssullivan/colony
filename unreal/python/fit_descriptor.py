"""Supervise static correspondences from the isolated calibration worker."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from binocular import Rig
from descriptor import Descriptor,patches
from fit_odometry_detector import load,rotation


def pairs(folder,with_angles=False):
    rng = np.random.default_rng(783)
    for name,a in load(folder):
        rig = Rig(*a["optics"])
        f = rig.focal
        def pose(i):
            label = a["labels"][3*i]
            R = rotation(label)
            return label[:3]+R@[.12,-rig.baseline/2,.02],R@rig.camera(a["poses"][3*i],-1).numpy()
        for t in range(1,9):
            x,R = pose(t)
            for lag in (1,2,4,6):
                if t<lag:
                    continue
                origin,Q = pose(t-lag)
                uv = rng.integers(9,247,(512,2))
                z = a["depths"][t,uv[:,1],uv[:,0]]
                xyz = x+np.column_stack([z,(uv-127.5)*[1,-1]*z[:,None]/f])@R.T
                p = (xyz-origin)@Q
                other = 127.5+p[:,1:]*[f,-f]/p[:,:1].clip(.1)
                i,j = np.rint(other).astype(int).clip(0,255).T
                # Occlusions, sphere, background tank and bad boundaries.
                ok = (z>.6)&(z<8)&(p[:,0]>.6)&(abs(other-127.5).max(1)<118)
                ok &= abs(a["depths"][t-lag,j,i]-p[:,0])<.04
                for k in [t,t-lag]:
                    ok &= np.linalg.norm(xyz-a["labels"][3*k,7:],axis=1)>.6
                if not ok.any():
                    continue
                left = torch.from_numpy(a["eyes"][3*t,0])
                old = torch.from_numpy(a["eyes"][3*(t-lag),0])
                u = torch.tensor(uv[ok],dtype=torch.float32)
                v = torch.tensor(other[ok],dtype=torch.float32)
                # Nearby distractors force localization on similar branches.
                shift = F.normalize(torch.randn_like(v),dim=1)*(2+torch.rand(len(v),1)*3)
                pair = torch.stack([patches(left,u),patches(old,v),patches(old,v+shift)],1)
                good = pair[:,:2].std(2).amin(1)>3
                if good.any():
                    if with_angles:
                        first,last = xyz[ok]-x,xyz[ok]-origin
                        angle = np.arctan2(np.linalg.norm(np.cross(first,last),axis=1),(first*last).sum(1))
                        yield pair[good],np.degrees(angle[good.numpy()])
                    else:
                        yield pair[good]


def fit(folder,out):
    torch.set_num_threads(2)
    torch.manual_seed(615)
    data = torch.cat(list(pairs(folder)))
    net = Descriptor()
    opt = torch.optim.AdamW(net.parameters(),lr=.002)
    print("pairs",len(data),flush=True)
    for step in range(1200):
        batch = data[torch.randint(len(data),(192,))]
        a,b,c = net(batch+torch.randn_like(batch)*1.2).unbind(1)
        logits = a@torch.cat((b,c)).T
        loss = F.cross_entropy(logits/.06,torch.arange(len(a)))
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%200==199:
            print(step+1,float(loss.detach()),float((logits.argmax(1)==torch.arange(len(a))).float().mean()),flush=True)
    out.mkdir(parents=True,exist_ok=True)
    torch.save(net.state_dict(),out/"descriptor.pt")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("out",type=Path)
    fit(**vars(parser.parse_args()))
