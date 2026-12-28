"""Export matched held-out decisions and online results to a compact CSV."""
import csv
import json
from pathlib import Path
import sys
from trials import ROOT
from skill_brain import ARMS


def rows():
    for init in (42,43):
        data = json.loads((ROOT/f"fit-48-12-{init}-60"/"scores.json").read_text())
        assert len(data["test"])==12
        for arm in ARMS:
            run = data["scores"][arm]
            for mode in ("seen","blind","eyes_only","no_world"):
                if mode in run:
                    result = run[mode]
                    yield ("replay",init,arm,mode,12,result["arrived"],result["contacts"],
                           result["closest"]," ".join(map(str,result["actions"])))
    for name,count in (("finish-study",4),("spaced",6)):
        text = (ROOT.parents[2]/"Local"/f"{name}.log").read_text(encoding="utf-8-sig")
        trials = [json.loads(line) for line in text.splitlines() if line.startswith("{")]
        for arm in ("B","F"):
            for blind in (False,True):
                rs = [r for r in trials if r["model"]==arm and r["blind"]==blind]
                assert len(rs)==len(set(r["seed"] for r in rs))==count
                yield (name,42,arm,"blind" if blind else "seen",count,
                       sum(r["arrived"] for r in rs),sum(r["contact"] for r in rs),
                       round(sum(r["closest"] for r in rs)/count,3),
                       " ".join(str(3*r["climb"]+r["turn"]) if r["valid"]>=8 else "early" for r in rs))


if __name__=="__main__":
    out = csv.writer(sys.stdout,lineterminator="\n")
    out.writerow(("sample","init","model","inputs","reefs","arrivals","failed_contacts",
                  "mean_closest_m","branches"))
    out.writerows(rows())
