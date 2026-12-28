"""Count actionable sightings and steering saturation up to closest approach."""
import argparse
import json
from pathlib import Path
from math import hypot
from collections import Counter


def summarize(rows):
    counts = Counter()
    # Distance is recorded for retrospective diagnostics only.
    nearest = min(range(len(rows)),key=lambda i:rows[i]["distance"])
    for row in rows[:nearest+1]:
        if row["escape"]:
            continue
        phase = "late" if row["t"]>=row["turn"]+6 else "early"
        counts[phase] += 1
        track = row["track"]
        if track[4]<=.15:
            continue
        counts[phase+"_track"] += 1
        if track[4]<.4 or track[5]>0 or hypot(*track[:2])>.68:
            continue
        counts[phase+"_fresh"] += 1
        if hypot(*row.get("guidance",[0,0]))>.001:
            counts[phase+"_guided"] += 1
        # Count saturation in the direction of a candidate at least 4 degrees off axis.
        for angle,drift,limit in zip(track[1::-1],row["drift"],(.035,.065)):
            if abs(angle)>.07 and drift*angle>0 and abs(drift)>=limit-.0001:
                counts[phase+"_at_limit"] += 1
                break
    return counts


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("runs",type=Path,nargs="+")
    args = p.parse_args()
    for run in args.runs:
        total = Counter()
        print(run)
        for path in sorted(run.glob("gaze-*-learned.json")):
            trace = json.loads(path.read_text())
            stats = summarize(trace["diagnostic"])
            print(trace["seed"],"arrived" if trace["arrival"] else "miss",
                  *(stats["late"+key] for key in ("","_track","_fresh","_at_limit","_guided")))
            total.update(stats)
        print(dict(total))
