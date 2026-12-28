"""Adapt a trained opening scorer to sparse and noisy stereo returns."""
import argparse
from pathlib import Path
import torch
from obstacle import Obstacle,gaps


def refine(brain,steps=320):
    x,y = zip(*brain.replay)
    x,y = torch.stack(x),torch.tensor(y,dtype=torch.float32)
    hits,clear = x[y==1],x[y==0]
    if not len(hits) or not len(clear):
        raise ValueError("Need both contact and clear trajectories")
    dense,target = gaps(4096,brain.rng)
    sparse,labels = gaps(4096,brain.rng,sparse=True)
    unsafe,safe = torch.where(labels==1)[0],torch.where(labels==0)[0]
    def sample(n,k):
        return torch.randint(n,(k,),generator=brain.rng)
    for g in brain.opt.param_groups:
        g["lr"] = .003
    for _ in range(steps):
        # Balance rare positive windows without changing the stored replay.
        a,b = sample(len(dense),64),torch.cat((unsafe[sample(len(unsafe),32)],safe[sample(len(safe),32)]))
        u,v = sample(len(hits),16),sample(len(clear),48)
        brain.fit(torch.cat((dense[a],sparse[b],hits[u],clear[v])),
                  torch.cat((target[a],labels[b],torch.ones(len(u)),torch.zeros(len(v)))))
        brain.updates += 1
    for g in brain.opt.param_groups:
        g["lr"] = .0005


def report(brain):
    for sparse in [False,True]:
        x,y = gaps(1024,torch.Generator().manual_seed(123),sparse)
        p = brain.risk(x)
        print("Sparse" if sparse else "Dense","accuracy",float((p.round()==y).float().mean()),
              "blocked recall",float(p[y==1].round().mean()),"clear recall",float(1-p[y==0].round().mean()))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    ck = torch.load(args.source/"latest.pt",map_location="cpu",weights_only=True)
    brain = Obstacle(ck["obstacle"])
    report(brain)
    refine(brain)
    report(brain)
    ck["obstacle"] = brain.state()
    args.output.mkdir(parents=True)
    torch.save(ck,args.output/"latest.pt")
