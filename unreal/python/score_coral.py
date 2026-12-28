"""Offline score of paired eye movements. No scoring input to the controller."""
import argparse
from pathlib import Path
import json
import re
import numpy as np


def labels(folder):
    text = next(folder.glob("worker-*.log")).read_text(errors="replace")
    return {int(k):(int(n),float(y),float(p)) for k,n,y,p in
            re.findall(r"CORAL_SCORE (\d+) (\d+) ([-.\d]+) ([-.\d]+)",text)}


def score(rows,truth):
    actual = np.array([truth[r["ack"]] for r in rows])
    hidden = np.flatnonzero(actual[:,0]==512)
    if not len(hidden):
        raise ValueError("No complete occlusion")
    gaps = np.split(hidden,np.where(np.diff(hidden)>1)[0]+1)
    gap = max(gaps,key=len)
    start,end = gap[0],gap[-1]+1
    if not start or end>=len(rows):
        raise ValueError("Incomplete crossing")
    center = actual[end,1:]
    pose = np.array([r["pose"] for r in rows])
    error = np.linalg.norm(pose-actual[:,1:],axis=1)
    # Last physical eye position BEFORE emergence. End frame pixels have
    # not been used for any decision.
    miss = np.linalg.norm(pose[end-1]-center)
    reacquire = next((int(50*(i-end)) for i in range(end,len(rows)-1)
                      if max(error[i:i+2])<=8),None)
    matched = next((int(50*(i-end)) for i in range(end,len(rows)-1)
                    if all(r["seen"] and r["point"] is not None and
                           np.linalg.norm(np.array(r["point"])-actual[j,1:])<=8
                           for j,r in enumerate(rows[i:i+2],i))),None)
    return dict(straight=round(float(np.linalg.norm(center)),2),
                early=round(float(np.linalg.norm(pose[end-4]-center)),2) if len(gap)>=4 else None,
                hidden_matches=sum(r["seen"] for r in rows[start:end]),
                match_ms=matched,available=rows[end-1]["point"] is not None,
                start=int(start),end=int(end),hidden_ms=50*len(gap),
                error=round(float(miss),2),within=bool(miss<=8),
                side=bool(center[0]*pose[end-1,0]>0),
                held=round(float(np.linalg.norm(pose[start-1]-center)),2),
                reacquire_ms=reacquire,exit=center.tolist())


def paired(folder,count):
    truth = labels(folder)
    trials = {}
    for f in sorted(folder.glob("*.json")):
        key,mode = f.stem.rsplit("_",1)
        rows = json.loads(f.read_text())
        trials.setdefault(key,{})[mode] = score(rows,truth)
    if len(trials)!=count:
        raise ValueError("Incomplete set of trials")
    for key,pair in trials.items():
        a,b = pair["original"],pair["memory"]
        if any(a[k]!=b[k] for k in ("start","end","exit")):
            raise ValueError(f"Unmatched visibility for {key}")
    return trials


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("--count",type=int,default=12)
    args = p.parse_args()
    trials = paired(args.folder,args.count)
    for name,pair in trials.items():
        a,b = pair["original"],pair["memory"]
        print(name,b["hidden_ms"],a["error"],b["error"],b["early"],b["available"],b["match_ms"])
    for mode in ["original","memory"]:
        group = [pair[mode] for pair in trials.values()]
        print(mode)
        for key in ["straight","held","early","error","reacquire_ms","match_ms"]:
            data = [r[key] for r in group if r[key] is not None]
            if data:
                print(key,len(data),round(float(np.mean(data)),2),np.median(data),
                      sum(v<=8 for v in data) if not key.endswith("ms") else "")
        for key in ["within","available","hidden_matches"]:
            print(key,sum(r[key] for r in group))
