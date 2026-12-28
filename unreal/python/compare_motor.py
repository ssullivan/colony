"""Check paired trial coverage and report navigation and angular rate tracking."""
import argparse
import json
from pathlib import Path
from statistics import mean, median
from math import degrees


def load(path):
    data = path.read_bytes()
    lines = data.decode("utf-16" if data.startswith(b"\xff\xfe") else "utf-8-sig").splitlines()
    rows = {}
    for line in lines[1:]:
        if not line.startswith("{"):
            continue
        r = json.loads(line)
        key = r["profile"], r["seed"]
        if key in rows:
            raise ValueError(f"Duplicate swim {key}")
        rows[key] = r
    return lines[0].split(" (")[-1],rows


def report(base,adaptive,count):
    checkpoint,a = load(base)
    other,b = load(adaptive)
    if not a or checkpoint!=other or a.keys()!=b.keys():
        raise ValueError("Unpaired trials or mismatched checkpoint counters")
    for k in a:
        if a[k]["adaptive"] or not b[k]["adaptive"] or a[k]["task"]!=b[k]["task"]:
            raise ValueError(f"Arm or task mismatch {k}")
    profiles = ["normal","weak","strong","lag50","lag150","combined"]
    seeds = sorted(set(k[1] for k in a))
    if len(seeds)!=count or set(a)!={(p,s) for p in profiles for s in seeds}:
        raise ValueError("Missing trials")
    def stats(rows):
        locks = [r["lock_ms"] for r in rows if r["lock_ms"] is not None]
        return dict(n=len(rows),reached=sum(r["arrival"] for r in rows),
                    clean=sum(r["clean"] for r in rows),contacts=sum(r["hits"] for r in rows),
                    closest=round(mean(r["closest"] for r in rows),4),
                    **{k:round(degrees(mean(r[k] for r in rows)),4)
                       for k in ["rate_first","rate_next","rate_mean"]},
                    locked=len(locks),median_ms=median(locks) if locks else None,
                    correct_pct=round(100*sum(r["correct_ticks"] for r in rows)/sum(r["ticks"] for r in rows),1))
    result = {}
    for group in profiles+["changed","all"]:
        keys = [k for k in a if k[0]==group or group=="all" or (group=="changed" and k[0]!="normal")]
        result[group] = dict(current=stats([a[k] for k in keys]),adaptive=stats([b[k] for k in keys]),
            gained=sum(b[k]["arrival"] and not a[k]["arrival"] for k in keys),
            lost=sum(a[k]["arrival"] and not b[k]["arrival"] for k in keys))
    return result


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("current",type=Path)
    p.add_argument("adaptive",type=Path)
    p.add_argument("--count",type=int,default=4)
    args = p.parse_args()
    print(json.dumps(report(args.current,args.adaptive,args.count),indent=2))
