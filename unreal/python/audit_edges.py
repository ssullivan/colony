"""Compare fixed and contrast-selected stereo samples on saved depth trials."""
import argparse
from pathlib import Path
import numpy as np
import torch
from binocular import Rig
from odometry import centers,triangulate,view


def edge_sites(left):
    # Search locally along the horizontal disparity axis, keeping one
    # sample per cell. Break ties in favor of the original center.
    x,y = centers.long().T
    offsets = torch.tensor([0]+[d*s for d in range(1,13) for s in (-1,1)])
    u = x[:,None]+offsets
    gradient = (left[y[:,None],u+1]-left[y[:,None],u-1]).abs()
    sites = centers.clone()
    sites[:,0] += offsets[gradient.argmax(1)]
    return sites


def consistent(eyes,rig,pose,rays,depth,uv):
    if not len(depth):
        return np.zeros(0,dtype=bool)
    # Swap and mirror both eyes so the positive-disparity matcher can
    # search back from the estimated right pixel. Yaw changes sign.
    baseline = rig.camera(pose,-1)[1].numpy()*rig.baseline
    right = rays*depth[:,None]-baseline
    def project(points):
        return 127.5+points[:,1:]/points[:,:1]*np.array([rig.focal,-rig.focal])
    sites = project(right)
    sites[:,0] = 255-sites[:,0]
    reverse,z,_,accepted = triangulate(eyes.flip((0,2)),rig,(-pose[0],pose[1]),
                                        torch.tensor(sites,dtype=torch.float32))
    reverse[:,1] *= -1
    back = project(reverse*z[:,None]+baseline)
    # Match accepted sites back to their original indices.
    valid = np.zeros(len(depth),dtype=bool)
    for site,pixel in zip(accepted,back):
        i = np.linalg.norm(sites-site,axis=1).argmin()
        valid[i] = np.linalg.norm(pixel-uv[i])<.5
    return valid


def reliability(eyes,rig,pose,rays,depth,ref,checked):
    # Inputs available from image patches and the stereo matcher alone.
    other = rays*depth[:,None]-rig.camera(pose,-1)[1].numpy()*rig.baseline
    uv = 127.5+other[:,1:]/other[:,:1]*[rig.focal,-rig.focal]
    residual = (view(eyes[1],torch.tensor(uv,dtype=torch.float32))-ref).abs()
    contrast = ref.std(1)
    return np.column_stack([checked,1/depth,contrast,residual.mean(1),
                            residual.amax(1),residual.mean(1)/(1+contrast)])


def held_out(samples):
    # Fit regularized logistic regression on the other reefs only.
    x,z,d,reef = (np.concatenate(parts) for parts in zip(*samples))
    accurate = (abs(d-z)<=.1*z)&(z>0)
    for key in np.unique(reef):
        train = (reef!=key)&(z>0)
        test = reef==key
        a = (x-x[train].mean(0))/x[train].std(0).clip(.001)
        a = np.column_stack([a,np.ones(len(a))])
        w = np.zeros(a.shape[1])
        for _ in range(150):
            p = 1/(1+np.exp(-a[train]@w))
            w -= .25*(a[train].T@(p-accurate[train])/train.sum()+.01*w)
        keep = test&(a@w>=0)
        yield from zip(z[keep],d[keep])


def audit(folder):
    samples = []
    records = [[],[],[],[]]
    for path in sorted(folder.glob("pair-*.npz")):
        with np.load(path) as row:
            eyes = torch.tensor(row["eyes"],dtype=torch.float32)
            for i,sites in enumerate([centers,edge_sites(eyes[0])]):
                rig = Rig(*row["optics"])
                rays,depth,ref,uv = triangulate(eyes,rig,row["pose"],sites)
                keep = consistent(eyes,rig,row["pose"],rays,depth,uv)
                x,y = uv.astype(int).T
                truth = row["truth"][y,x]
                if i==1 and len(depth):
                    features = reliability(eyes,rig,row["pose"],rays,depth,ref,keep)
                    samples.append((features,truth,depth,np.full(len(depth),int(path.stem.split("-")[1]))))
                records[i].extend(zip(truth,depth))
                records[i+2].extend(zip(truth[keep],depth[keep]))
    records.append(list(held_out(samples)))
    for name,group in zip(["fixed","edges","fixed checked","edges checked","edges classifier"],records):
        z,d = np.asarray(group).T
        for limit in (2,8):
            keep = (z>0)&(z<=limit)
            errors = abs(z[keep]-d[keep])
            print(name,limit,"m accepted",len(errors),"within 10%",sum(errors<=.1*z[keep]),
                  "median/p90 cm",np.percentile(errors*100,[50,90]) if len(errors) else None,
                  "false near",sum((z>limit)&(d<=limit)),
                  "over 50% farther than cutoff",sum((z>1.5*limit)&(d<=limit)))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    torch.set_num_threads(1)
    audit(parser.parse_args().folder)
