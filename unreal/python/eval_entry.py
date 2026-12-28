"""Offline decoder only. No targets, timing labels or decoder enter training."""
import argparse
from pathlib import Path
import numpy as np
import torch
from eval_fovea import models
from retina import pack
from world import World,plan,HORIZON


def readout(features):
    # [reef, direction, object, tick, embedding]. Both directions held out.
    labels = torch.tensor([-1.,1.],dtype=torch.float64)[None,None,:,None]
    labels = labels.expand(features.shape[:-1])
    x = features.double()
    scores = torch.zeros_like(labels)
    for i in range(len(x)):
        train = torch.arange(len(x))!=i
        a = x[train].flatten(0,-2)
        center = a.mean(0)
        a = a-center
        w = torch.linalg.solve(a.T@a+.001*torch.eye(a.shape[1]),a.T@labels[train].flatten())
        scores[i] = (x[i]-center)@w
    return (scores.sign()==labels).float().mean((0,2,3))


@torch.no_grad()
def evaluate(checkpoint,folder,original):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    brains = dict(models(ck))
    # Same learned weights with only the detail branch removed at inference.
    from copy import deepcopy
    brains["ablated"] = deepcopy(brains["world"])
    brains["ablated"].retina = None
    if original:
        base = torch.load(original,map_location="cpu",weights_only=True)
        net = World()
        net.restore(base["world"])
        net.passes = base["passes"]
        brains["original"] = net.eval()
    print("updates",ck["counters"][1])
    embeddings = {k:[] for k in brains}
    choices = {k:[] for k in brains}
    starts = []
    turns = {k:[] for k in brains}
    for seed in sorted({int(p.stem.split("_")[0]) for p in folder.glob("*.npz")}):
        for side in (-1,1):
            eyes,sensors = [],[]
            for code in (7,187):
                with np.load(folder/f"{seed}_{side}_{code}.npz") as d:
                    eyes.append(torch.from_numpy(d["eyes"]))
                    sensors.append(torch.from_numpy(d["sensors"]))
            torch.testing.assert_close(*sensors,rtol=0,atol=0)
            diff = (eyes[0].short()-eyes[1].short()).abs()>35
            edge = torch.cat((diff[...,:16],diff[...,-16:]),-1)
            first = int((edge.flatten(1).sum(1)>50).nonzero()[0,0])
            assert first>=3 and first+23<=len(diff)
            starts.append(first)
            direction = 1 if diff[first].nonzero()[:,-1].float().median()>128 else -1
            for raw,s in zip(eyes,sensors):
                x = pack(raw)
                x = torch.cat((x,x[(torch.arange(len(x))-4).clamp_min(0)]),1)
                for name,model in brains.items():
                    h = model.encode(x,s)
                    zero = torch.zeros(len(x),2)
                    actions,choice,_ = plan(model,x,s,zero[:,None].expand(-1,HORIZON,-1),zero,ck["counters"][1],zero)
                    turns[name].append(actions[first-3:first+23,1]*direction)
                    choices[name].append(choice[first-3:first+23])
                    embeddings[name].append(h[first-3:first+23])
    print("first edge differences",starts)
    for name,values in embeddings.items():
        h = torch.stack(values).reshape(-1,2,2,26,values[0].shape[-1])
        plans = torch.stack(choices[name]).reshape(-1,2,26)
        for tick,width in [(-3,3),(0,1),(0,5),(6,5),(12,5),(18,5)]:
            window = h[:,:,:,tick+3:tick+3+width]
            acc = readout(window)
            distance = (window[:,:,0]-window[:,:,1]).norm(dim=-1).mean()
            c = plans[:,:,tick+3:tick+3+width]
            yaw = torch.stack(turns[name])[:,tick+3:tick+3+width]
            full = torch.stack(choices["world"]).reshape(-1,2,26)[:,:,tick+3:tick+3+width]
            print(name,tick,width,"toward",int((yaw>0).sum()),"away",int((yaw<0).sum()),
                  "different plans",int((c[:,0]!=c[:,1]).sum()),"vs full",int((full!=c).sum()),
                  "by side",acc.tolist(),"accuracy",float(acc.mean()),
                  "feature distance",round(float(distance),6))


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("folder",type=Path)
    p.add_argument("--original",type=Path)
    args = p.parse_args()
    evaluate(args.checkpoint,args.folder,args.original)
