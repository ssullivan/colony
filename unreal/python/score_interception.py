"""Offline paired free-swimming diagnostics using Unreal disk-ray labels."""
import argparse
from pathlib import Path
import json
import numpy as np
from score_coral import labels


def direction(angles):
    y,p = angles
    return np.array([np.cos(y)*np.cos(p),np.sin(y)*np.cos(p),np.sin(p)])


def angle(a,b):
    return float(np.degrees(np.arccos(np.clip(direction(a)@direction(b),-1,1))))


def trial(rows,truth):
    blocked = np.array([truth[r["ack"]][0] for r in rows])
    full = np.flatnonzero(blocked==512)
    result = dict(active=sum(r.get("intercept",False) for r in rows),
                  hidden=0,coast=0,error=None,gaze=None,exit_tick=None)
    if not len(full):
        return result
    gap = max(np.split(full,np.where(np.diff(full)>1)[0]+1),key=len)
    last = int(gap[-1])
    if last+1>=len(rows) or gap[0]==0:
        return result
    entry = rows[last]
    point = np.radians(truth[rows[last+1]["ack"]][1:])
    # Use angular separation of rays to avoid yaw singularities in a climb.
    result.update(hidden=len(gap),exit_tick=last+1,
                  coast=sum(int(rows[i].get("intercept",False) and rows[i]["track"][5]>0) for i in gap),
                  gaze=angle(np.radians(entry["pose"]),point))
    if entry["track"][4]>.15:
        result["error"] = angle(entry["track"][:2],point)
    return result


def read(folder,count):
    truth = labels(folder)
    data = {}
    for path in folder.glob("gaze-*-learned.json"):
        row = json.loads(path.read_text())
        data[row["seed"]] = dict(trial(row["diagnostic"],truth),
                                  reached=row["arrival"],contacts=row["contacts"])
    if len(data)!=count:
        raise ValueError("Incomplete panel")
    return data


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("original",type=Path)
    p.add_argument("candidate",type=Path)
    p.add_argument("--count",type=int,default=12)
    args = p.parse_args()
    a,b = [read(d,args.count) for d in [args.original,args.candidate]]
    if a.keys()!=b.keys():
        raise ValueError("Mismatched seeds")
    for seed in sorted(a):
        print(seed,*(f"{k}={b[seed][k]:.2f}" if isinstance(b[seed][k],float)
                     else f"{k}={b[seed][k]}" for k in b[seed]))
    for arm in [a,b]:
        common = [r for s,r in arm.items() if a[s]["hidden"] and b[s]["hidden"]]
        errors = [r["error"] for r in common if r["error"] is not None]
        print("paired full gaps",len(common),"predictions",len(errors),
              "within 8 degrees",sum(x<=8 for x in errors),
              "mean error",np.mean(errors) if errors else None,
              "mean gaze error",np.mean([r["gaze"] for r in common]) if common else None,
              "coasted",sum(r["coast"]>0 for r in common))
