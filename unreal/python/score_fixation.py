"""Score fixation on the same original cell throughout each stroke."""
from pathlib import Path
from collections import Counter
import argparse
import json
import numpy as np
from binocular import Rig
from interception import rotate
from score_sidestep import cells
from reliability import Reliability
import torch


def strokes(rows):
    rig = Rig()
    R = np.eye(3)
    events = []
    event = None
    for i,r in enumerate(rows):
        if i:
            R = R@rotate(.025*np.add(rows[i-1]["sensors"][5:8],r["sensors"][5:8]))
        move = r.get("sidestep")
        view = r["viewpoint"]
        if move and move["start"]==i:
            cell = view["cell"]
            event = dict(errors=[],start=i)
            events.append(event)
        if event is None:
            continue
        if view["cell"]!=cell or i-event["start"]>=18:
            event = None
            continue
        p = np.subtract(cell,view["camera"])@R@rig.camera(r["pose"],-1).numpy()
        event["errors"].append(float(rig.focal*np.linalg.norm(p[1:])/p[0]) if p[0]>0 else np.inf)
    return events


def summarize(folder,attribution=None):
    counts = Counter()
    events,errors = [],[]
    nav = {}
    for p in sorted(folder.glob("gaze-*-learned.json")):
        data = json.loads(p.read_text())
        rows = data["diagnostic"]
        contacts = data["contacts"]
        if attribution is not None and contacts:
            audit = attribution[folder.name,data["seed"]]
            if not audit["reproduced"] or len(audit["impacts"])!=contacts:
                raise ValueError("Unverified contacts")
            contacts = sum(hit[1]!="goal" for hit in audit["impacts"])
            counts["goal touches"] += data["contacts"]-contacts
        nav[data["seed"]] = (int(data["arrival"]),int(data["arrival"] and not contacts),contacts)
        events.extend(strokes(rows))
        fixes = [r["fix"] for r in rows if r.get("fix")]
        counts["attempts"] += len(set(f["project"] for f in fixes))
        counts.update(f["end"] for f in fixes if "end" in f)
        for key in ["viewpoints","supported","investigations"]:
            counts[key] += max((r["sensing"].get(key,0) for r in rows if r["sensing"]),default=0)
    lengths = [len(e["errors"]) for e in events]
    errors = [x for e in events for x in e["errors"]]
    label = "arrival/obstacle-free/obstacle hits" if attribution is not None else "arrival/no touch/all hits"
    print(folder,len(nav),label,np.sum(list(nav.values()),0),counts)
    if errors:
        print("strokes",len(events),"held >=6 ticks",sum(n>=6 for n in lengths),
              "median ticks",np.median(lengths),"median center error px",round(np.median(errors),2),
              "within 28 px",sum(x<=28 for x in errors),len(errors))
    return nav


def compare(groups):
    seeds = sorted(groups[0])
    if not seeds or any(sorted(g)!=seeds for g in groups):
        raise ValueError("Unpaired reefs")
    values = np.array([[g[k] for k in seeds] for g in groups])
    draw = np.random.default_rng(257).integers(len(seeds),size=(4000,len(seeds)))
    for base in values[:-1]:
        delta = values[-1]-base
        print("last minus comparator, mean",delta.mean(0),
              "reef bootstrap 95%",np.percentile(delta[draw].mean(1),[2.5,97.5],axis=0))


def maps(folders,checkpoint):
    model = Reliability(torch.load(checkpoint,map_location="cpu",weights_only=True)["reliability"])
    groups = [{} for _ in folders]
    files = [{p.name for p in f.glob("*.npz")} for f in folders]
    if any(s!=files[0] for s in files):
        raise ValueError("Unpaired map files")
    for name in sorted(files[0]):
        estimates = [cells(f/name,model) for f in folders]
        common = list(set.intersection(*(set(e) for e in estimates)))
        truth = None
        for out,e in zip(groups,estimates):
            p,y = np.array([e[k] for k in common]).T
            if truth is not None and not np.array_equal(truth,y):
                raise ValueError("Inconsistent geometry")
            truth = y
            out[name] = (np.mean((p>=.5)==y),np.mean((p-y)**2),np.mean(p[y==1]>=.5))
    print("Common cell accuracy / Brier / occupied recall")
    for f,g in zip(folders,groups):
        print(f,np.mean(list(g.values()),0))
    compare(groups)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folders",type=Path,nargs="+")
    parser.add_argument("--checkpoint",type=Path)
    parser.add_argument("--attribution",type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    if args.checkpoint:
        maps(args.folders,args.checkpoint)
    else:
        audit = None
        if args.attribution:
            audit = {(r["folder"],r["seed"]):r for r in json.loads(args.attribution.read_text())}
        compare([summarize(f,audit) for f in args.folders])
