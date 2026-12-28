"""Compare frozen paired navigation logs by identical seed and task."""
import argparse
from pathlib import Path
from statistics import mean
import json


def read(path):
    data = path.read_bytes()
    lines = data.decode("utf-16" if data.startswith(b"\xff\xfe") else "utf-8-sig").splitlines()
    result = {}
    for line in lines:
        if not line.startswith("{"):
            continue
        row = json.loads(line)
        if row["seed"] in result:
            raise ValueError(f"Duplicate trial for {row['seed']}")
        result[row["seed"]] = row
    return result


def compare(a,b,count):
    if len(a)!=count or a.keys()!=b.keys():
        raise ValueError("Incomplete or unpaired trial seeds")
    for seed,left in a.items():
        if left["task"]!=b[seed]["task"]:
            raise ValueError(f"Task mismatch on {seed}")
    result = {}
    for key in ("clean","arrival","hits","closest"):
        pairs = [(x[key],b[s][key]) for s,x in a.items()]
        aggregate = mean if key=="closest" else sum
        scale = 1 if key in ("clean","arrival") else -1
        result[key] = dict(before=aggregate(v[0] for v in pairs),
                           after=aggregate(v[1] for v in pairs),
                           better=sum(scale*(y-x)>0 for x,y in pairs),
                           worse=sum(scale*(y-x)<0 for x,y in pairs))
    return result


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("original",type=Path)
    p.add_argument("candidate",type=Path)
    p.add_argument("--count",type=int,default=6)
    args = p.parse_args()
    print(json.dumps(compare(read(args.original),read(args.candidate),args.count),indent=2))
