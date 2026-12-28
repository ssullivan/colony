"""Score archived stereo maps against an isolated Unreal physics worker."""
import argparse
import json
import mmap
from pathlib import Path
import time
import numpy as np
import torch
from bridge import Colony,SIZE
from school import start,ROOT
from check_targets import panel
from odometry import Odometry
from spatial import Spatial
from reliability import enrich,features,prior,Reliability

TICKS = (30,60,90,120,150)
SAVED = ROOT.parent/"Local/SchoolV2/Saved"


def replay(file):
    trial = json.loads(file.read_text())
    frames = np.load(file.with_suffix(".npy"),mmap_mode="r")
    o,m = Odometry((85.,.06,0.),True),Spatial()
    weights = file.parent/"descriptor.pt"
    if weights.exists():
        from descriptor import Descriptor
        o.descriptor = Descriptor(torch.load(weights,map_location="cpu",weights_only=True)).eval()
    chunks = []
    for i,row in enumerate(trial["diagnostic"]):
        if i>max(TICKS):
            break
        if i%3==0:
            o.sector = (row.get("sensing") or {}).get("sector")
            pin = (row.get("sensing") or {}).get("pin")
            o.pin = None if pin is None else np.array(pin)
            ray = (row.get("sensing") or {}).get("inspect_ray")
            o.inspect_ray = None if ray is None else np.array(ray)
        o.step(frames[i],row["pose"],np.asarray(row["sensors"],dtype=np.float32))
        m.step(o,row["escape"])
        if i in TICKS:
            for grid,(xyz,w,age) in zip(m.grids,m.cells):
                # Match the exact cell box in the episode's initial frame.
                chunks.append(np.column_stack((xyz,np.full(len(xyz),grid.size),
                    np.full(len(xyz),i),w,features(xyz,w,age,grid.size,m.pos))))
    data = np.concatenate(chunks).astype(np.float32)
    if set(data[:,4])!=set(TICKS):
        raise ValueError("Incomplete swim")
    return trial["seed"],data


def collect(source,out):
    torch.set_num_threads(1)
    out.mkdir(parents=True)
    files = sorted(source.glob("gaze-*-learned.json"))
    if not files:
        raise ValueError("No recorded stereo pairs")
    with mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_9") as mem:
        if mem[:4]==b"COL1":
            raise RuntimeError("Audit slot busy")
        proc = start(9,out.resolve(),swim_crossing=True,audit=True)
        env = Colony(buffer=mem,timeout=420)
        try:
            env.read()
            env.panel = panel()
            env.reset(seed=1)
            for file in files:
                seed,data = replay(file)
                boxes,inverse = np.unique(data[:,:4],axis=0,return_inverse=True)
                # Side slices across the approach for the geometry viewer.
                keys = np.mgrid[8:48,-12:12,-18:14].reshape(3,-1).T
                slab = np.column_stack(((keys+.5)*.15,np.full(len(keys),.15)))
                split = len(boxes)
                boxes = np.concatenate((boxes,slab))
                far = np.mgrid[-12:32,-20:20,-20:20].reshape(3,-1).T
                boxes = np.concatenate((boxes,np.column_stack(((far+.5)*.5,np.full(len(far),.5)))))
                # Child cells are read only from diagnostics after the swim.
                rows = json.loads(file.read_text())["diagnostic"]
                detail = np.array([c+[i] for i in TICKS for c in rows[i].get("detail",[])],
                                  dtype=np.float32).reshape(-1,6)
                boundary = len(boxes)
                boxes = np.concatenate((boxes,detail[:,:4]))
                path = SAVED/f"MapAudit_{seed}.bin"
                labels = path.with_suffix(".labels")
                boxes.astype("<f4").tofile(path)
                env.panel = panel()
                env.reset(seed=seed)
                if labels.stat().st_mtime_ns<path.stat().st_mtime_ns:
                    raise ValueError("Stale geometry")
                truth = np.fromfile(labels,np.uint8)
                if len(truth)!=len(boxes) or not 0<truth.sum()<len(truth):
                    raise ValueError("Invalid geometry response")
                y = truth[inverse.reshape(-1)]
                np.savez(out/f"{seed}.npz",data=data,y=y,volume=truth[split:split+len(slab)].reshape(40,24,32),
                         far=truth[split+len(slab):boundary].reshape(44,40,40),
                         detail=detail,child_truth=truth[boundary:])
                print(seed,len(y),int(y.sum()),"blocked",flush=True)
        finally:
            if env.last:
                env.panel = panel(stage=2)
                env.timeout = 5
                env.exchange([0.]*4)
            proc.wait(timeout=40)


def dataset(folder):
    parts = []
    for p in sorted(folder.glob("*.npz")):
        with np.load(p) as item:
            parts.append((int(p.stem),enrich(item["data"]),item["y"]))
    return [s for s,_,_ in parts],np.concatenate([x for _,x,_ in parts]),np.concatenate([y for _,_,y in parts])


def report(p,y):
    free,occupied = p<=.125,p>=.875
    fp,fn = (occupied&(y==0)).sum(),(free&(y==1)).sum()
    return dict(cells=len(y),blocked=int(y.sum()),confident=int((free|occupied).sum()),
                called_free=int(free.sum()),called_solid=int(occupied.sum()),
                false_solid=int(fp),false_free=int(fn),errors=int(fp+fn),
                error_rate=float((fp+fn)/max(1,(free|occupied).sum())),
                wrong=int(((p>=.5)!=y).sum()),brier=float(((p-y)**2).mean()))


def fit(folder,source,out):
    seeds,d,y = dataset(folder)
    torch.set_num_threads(1)
    ck = torch.load(source,map_location="cpu",weights_only=True)
    model = Reliability()
    x = torch.tensor(d[:,6:])
    target = torch.tensor(y,dtype=torch.float32)
    opt = torch.optim.AdamW(model.net.parameters(),lr=.008)
    rng = torch.Generator().manual_seed(923)
    for _ in range(1000):
        ids = torch.randint(len(x),(1024,),generator=rng)
        logits = model.net(x[ids]).flatten()
        loss = torch.nn.functional.binary_cross_entropy_with_logits(logits,target[ids])
        opt.zero_grad()
        loss.backward()
        opt.step()
    ck["reliability"] = model.net.state_dict()
    ck["geometry_train"] = seeds
    out.mkdir(parents=True)
    torch.save(ck,out/"latest.pt")
    print("Training",report(prior(d[:,5]),y),report(model.predict(d[:,6:]),y))


def compare(folder,checkpoint):
    seeds,d,y = dataset(folder)
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    if set(seeds)&set(ck["geometry_train"]):
        raise ValueError("Training seed in validation")
    net = Reliability(ck["reliability"])
    a,b = prior(d[:,5]),net.predict(d[:,6:])
    print("raw",report(a,y))
    print("trained",report(b,y))
    n = min((abs(a-.5)>=.375).sum(),(abs(b-.5)>=.375).sum())
    for p in (a,b):
        ids = np.argsort(-abs(p-.5))[:n]
        print("Equal coverage",n,int(((p[ids]>=.5)!=y[ids]).sum()))


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode",choices=["collect","fit","compare"])
    ap.add_argument("paths",type=Path,nargs="+")
    args = ap.parse_args()
    dict(collect=collect,fit=fit,compare=compare)[args.mode](*args.paths)
