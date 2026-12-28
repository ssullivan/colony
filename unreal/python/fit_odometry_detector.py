"""Fit an appearance-only sphere detector on separate Unreal calibration swims."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from binocular import Rig
from interception import rotate


def labels(folder):
    lines = (folder/"worker-9.log").read_text(errors="ignore").splitlines()
    return {int(r[0]):np.array(r[1:],float) for line in lines if "ODOM_SCORE " in line
            for r in [line.split("ODOM_SCORE ")[1].split()]}


def rotation(row):
    q = row[3:6]
    a = np.linalg.norm(q)
    return rotate(q*(2*np.arctan2(a,row[6])/max(a,1e-9)))


def load(folder):
    truth = labels(folder)
    for path in sorted(folder.glob("sequence-*.npz")):
        with np.load(path) as data:
            row = dict(data)
        row["labels"] = np.stack([truth[i] for i in row["acks"]])
        yield path.stem,row


def train(folder,dest,crossings=None):
    torch.manual_seed(17)
    torch.set_num_threads(4)
    images,centers = [],[]
    for _,a in load(folder):
        rig = Rig(*a["optics"])
        for e,s,r in zip(a["eyes"],a["poses"],a["labels"]):
            body = rotation(r).T@(r[7:]-r[:3])-[.12,0,.02]
            cam = rig.camera(s,0).numpy().T@body
            centers.append(63.5+.5*rig.focal*cam[1:]*[1,-1]/cam[0])
            images.append(e.mean(0))
    if crossings:
        from score_coral import labels as blockers
        import json
        rig = Rig()
        truth = blockers(crossings)
        for path in sorted(crossings.glob("gaze-*-learned.json")):
            rows = json.loads(path.read_text())["diagnostic"]
            for e,r in zip(np.load(path.with_suffix(".npy"))[:15],rows):
                blocked,yaw,pitch = truth[r["ack"]]
                v = rotate([0.,0.,np.radians(yaw)])@rotate([0.,-np.radians(pitch),0.])[:,0]
                cam = rig.camera(r["pose"],0).numpy().T@v
                point = 63.5+.5*rig.focal*cam[1:]*[1,-1]/cam[0]
                if blocked<40 and cam[0]>.4 and max(abs(point-63.5))<56:
                    centers.append(point)
                    images.append(e.mean(0))
    X = (F.avg_pool2d(torch.tensor(np.array(images),dtype=torch.float32)[:,None],2)-150)/40
    fit_patches(images,centers,dest,X)


def fit_patches(images,centers,dest,X=None):
    if X is None:
        X = (torch.tensor(np.array(images),dtype=torch.float32)[:,None]-150)/40
    center = torch.tensor(np.array(centers),dtype=torch.float32)
    y,x = torch.meshgrid(torch.arange(128.),torch.arange(128.),indexing="ij")
    dist = (x-center[:,0,None,None]).square()+(y-center[:,1,None,None]).square()
    patches,targets = [],[]
    # Train local patches only. No screen coordinates enter the detector.
    for i in range(len(X)):
        valid = (x>=6)&(x<122)&(y>=6)&(y<122)
        pos = torch.where(valid&(dist[i]<=2.25))
        neg = torch.where(valid&(dist[i]>10))
        j = torch.randint(len(neg[0]),(80,))
        iy,ix = [torch.cat((p,n[j])) for p,n in zip(pos,neg)]
        patches.append(X[i,0].unfold(0,13,1).unfold(1,13,1)[iy-6,ix-6])
        targets.append((dist[i,iy,ix]<=2.25).float())
    data,target = torch.cat(patches).flatten(1),torch.cat(targets)
    net = torch.nn.Sequential(torch.nn.Linear(169,12),torch.nn.ReLU(),torch.nn.Linear(12,1))
    opt = torch.optim.AdamW(net.parameters(),lr=.008)
    for epoch in range(28):
        if epoch in (8,17):
            # Mine visually similar reef patches outside the labelled sphere.
            with torch.no_grad():
                for j in range(0,len(X),32):
                    h = F.conv2d(X[j:j+32],net[0].weight.view(12,1,13,13),net[0].bias).relu()
                    scores = F.conv2d(h,net[2].weight.view(1,12,1,1),net[2].bias)[:,0]
                    scores[dist[j:j+32,6:-6,6:-6]<14] = -1e6
                    ids = scores.flatten(1).topk(4).indices
                    local = X[j:j+32,0].unfold(1,13,1).unfold(2,13,1)
                    hard = local[torch.arange(len(ids))[:,None],ids//116,ids%116].reshape(-1,169)
                    data = torch.cat([data,hard])
                    target = torch.cat([target,torch.zeros(len(hard))])
        for idx in torch.randperm(len(data)).split(512):
            loss = F.binary_cross_entropy_with_logits(net(data[idx])[:,0],target[idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
    np.savetxt(dest,torch.cat([v.detach().flatten() for v in net.parameters()]).numpy().reshape(1,-1),fmt="%.7g")
    print(len(images),len(data),float(loss.detach()))


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("folder",type=Path)
    ap.add_argument("dest",type=Path)
    ap.add_argument("--crossings",type=Path)
    args = ap.parse_args()
    train(args.folder,args.dest,args.crossings)
