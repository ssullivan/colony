"""Paired fin-stroke motion and common-voxel accuracy, evaluated offline."""
from pathlib import Path
import argparse
import json
import numpy as np
import torch
from reliability import Reliability, enrich


def read(folder):
    trials = [json.loads(p.read_text()) for p in folder.glob("gaze-*-learned.json")]
    return {t["seed"]: t["diagnostic"] for t in trials}


def displacement(rows,start,end,side):
    view = rows[start]["viewpoint"]
    return side * np.dot(np.subtract(rows[end]["viewpoint"]["body"],view["body"]),view["right"])


def motion(on,off):
    if not on or on.keys()!=off.keys():
        raise ValueError("Need matched swims")
    for seed,rows in on.items():
        for i,row in enumerate(rows):
            move = row.get("sidestep")
            if not move or move["start"]!=i:
                continue
            j = min(i+18,len(rows)-1,len(off[seed])-1)
            if j<=i:
                print(seed,i,"no paired endpoint")
                continue
            d = [displacement(r,i,j,move["side"]) for r in (rows,off[seed])]
            view = row["viewpoint"]
            ray = np.subtract(view["cell"],view["camera"])
            ray /= np.linalg.norm(ray)
            delta = np.subtract(rows[j]["viewpoint"]["camera"],view["camera"])
            baseline = np.linalg.norm(np.cross(delta,ray))
            print(seed,i,j,"direction",move["side"],"demand ticks",
                  sum(bool((r.get("sidestep") or {}).get("demand")) for r in rows[i:j]),
                  "body cm on/off",np.round(np.array(d)*100,2),
                  "camera perpendicular cm",round(baseline*100,2))


def cells(path,model):
    with np.load(path) as item:
        data = enrich(item["data"])
        # Cell center, side and tick. Same start frame for paired episodes.
        keys = np.rint(data[:,:5]*10000).astype(np.int32)
        return {tuple(k):(p,y) for k,p,y in zip(keys,model.predict(data[:,6:]),item["y"])}


def accuracy(folders,checkpoint):
    net = Reliability(torch.load(checkpoint,map_location="cpu",weights_only=True)["reliability"])
    files = [{p.name for p in f.glob("*.npz")} for f in folders]
    if not files[0] or any(s!=files[0] for s in files):
        raise ValueError("Need paired geometry audits")
    common = [[] for _ in folders]
    for name in sorted(files[0]):
        maps = [cells(f/name,net) for f in folders]
        keys = set.intersection(*(set(m) for m in maps))
        for samples,m in zip(common,maps):
            samples.extend(m[k] for k in keys)
    for f,samples in zip(folders,common):
        p,y = np.asarray(samples).T
        if not np.array_equal(y,np.asarray(common[0])[:,1]):
            raise ValueError("Inconsistent overlap labels")
        print(f,"common cells",len(y),"wrong",sum((p>=.5)!=y),"occupied",sum(y==1),
              "detected",sum((p>=.5)&(y==1)),"Brier",float(np.mean((p-y)**2)))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("on",type=Path)
    parser.add_argument("off",type=Path)
    parser.add_argument("--checkpoint",type=Path)
    parser.add_argument("--audits",type=Path,nargs="+")
    args = parser.parse_args()
    motion(read(args.on),read(args.off))
    if args.audits:
        torch.set_num_threads(1)
        accuracy(args.audits,args.checkpoint)
