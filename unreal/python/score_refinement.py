"""Compare standard voxels and separately audit measured octants."""
import argparse
from pathlib import Path
import numpy as np
import torch
from audit_map import report, TICKS
from reliability import prior,enrich,Reliability


def assess(folder,net,training):
    results,small = [],[]
    for f in sorted(folder.glob("*.npz")):
        if int(f.stem) in training:
            raise ValueError("Training reef in benchmark")
        with np.load(f) as item:
            d,y = enrich(item["data"]),item["y"]
            p = net.predict(d[:,6:])
            # Clipping in Reliability.correct limits absolute evidence to log(50).
            p = np.clip(p,.01,.99)
            results.append((p,y))
            children = item["detail"]
            child_truth = item["child_truth"]
            parents = {}
            for i in range(len(d)):
                v = d[i]
                k = (int(v[4]),round(100*v[3]),*np.floor(v[:3]/v[3]).astype(int))
                parents[k] = p[i]
            for c,h in zip(children,child_truth):
                size = 2*c[3]
                k = (int(c[5]),round(100*size),*np.floor(c[:3]/size).astype(int))
                # A tracked cell can cross shells before inspection ends.
                small.append((prior(c[4]),parents.get(k,np.nan),h,c[3]))
    if not results:
        raise ValueError("Missing observations")
    p,y = (np.concatenate(z) for z in zip(*results))
    print(folder,"standard",report(p,y))
    if small:
        a,b,h,s = np.array(small).T
        valid = np.isfinite(b)
        print("all fine",report(a,h),"matched",int(valid.sum()))
        print("same fine truth, inherited parent",report(b[valid],h[valid]))
        print("same fine truth, subdivided",report(a[valid],h[valid]))
        print("fine occupied recall",float((a[h==1]>=.5).mean()))
        for scale in np.unique(s):
            print(scale,report(a[s==scale],h[s==scale]))
    return p,y


def compare(checkpoint,folders):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    net = Reliability(ck["reliability"])
    seeds = [{p.stem for p in folder.glob("*.npz")} for folder in folders]
    if any(s!=seeds[0] for s in seeds):
        raise ValueError("Unpaired reefs")
    groups = [assess(f,net,set(ck["geometry_train"])) for f in folders]
    frac = min((abs(p-.5)>=.375).mean() for p,_ in groups)
    for f,(p,y) in zip(folders,groups):
        ids = np.argsort(-abs(p-.5))[:round(len(p)*frac)]
        print(f,"equal fraction",len(ids),float(((p[ids]>=.5)!=y[ids]).mean()))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("folders",type=Path,nargs="+")
    compare(**vars(parser.parse_args()))
