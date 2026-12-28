"""Compare the same seed, target placement and motion with appearance swapped."""
from pathlib import Path
import argparse
from statistics import mean
from compare_swims import read


def verify(a,b):
    if a["seed"]!=b["seed"] or a["task"][:2]!=b["task"][:2]:
        raise ValueError("Mismatched seed or motion")
    if bool(a["task"][2])==bool(b["task"][2]):
        raise ValueError("Expected a sphere and a patterned object")
    return (b,a) if a["task"][2] else (a,b)


def settings(folder):
    log, = folder.glob("worker-*.log")
    return [line.split("SCHOOL_TARGET ",1)[1] for line in log.read_text(errors="ignore").splitlines()
            if "SCHOOL_TARGET seed=" in line]


def audit(left,right,original,swap,count):
    a,b = read(left),read(right)
    if len(a)!=count or a.keys()!=b.keys():
        raise ValueError("Incomplete seed panel")
    original_log,swap_log = settings(original),settings(swap)
    if original_log!=swap_log or len(original_log)!=count:
        raise ValueError("Engine placement or oscillation mismatch")
    pairs = []
    for seed,setting in zip(a,original_log):
        if not setting.startswith(f"seed={seed} "):
            raise ValueError("Wrong Unreal trace")
        pairs.append(verify(a[seed],b[seed]))
    for label,rows in zip(("sphere","pattern"),zip(*pairs)):
        print(label,"arrivals, clean, contacts",*[sum(x[k] for x in rows) for k in ("arrival","clean","hits")])
        print("mean closest",mean(x["closest"] for x in rows),"tracked fraction",
              mean(x["tracked"]/x["ticks"] for x in rows))
    print("only sphere",[s["seed"] for s,t in pairs if s["arrival"] and not t["arrival"]])
    print("only pattern",[s["seed"] for s,t in pairs if t["arrival"] and not s["arrival"]])


if __name__=="__main__":
    p = argparse.ArgumentParser()
    for field in ("left","right","original","swap"):
        p.add_argument(field,type=Path)
    p.add_argument("--count",type=int,default=12)
    audit(**vars(p.parse_args()))
