"""Offline paired navigation report. Visibility and contacts are scoring-only."""
import argparse
import json
from pathlib import Path

import numpy as np

from score_reacquire import trial
from score_coral import labels


def collect(folder):
    truth = labels(folder)
    records = {}
    for path in sorted(folder.glob("gaze-*-learned.json")):
        data = json.loads(path.read_text())
        rows = data["diagnostic"]
        r = trial(data, truth)
        key = data["seed"]
        if key in records:
            raise ValueError("Repeated episode")
        r["frames"] = len(rows)
        r["closest_before_action"] = min(row["distance"] for row in rows)
        r["last_confirmation"] = next((i for i, row in enumerate(reversed(rows))
                                        if row.get("confirmed") is not None), None)
        r["lock_frames"] = sum(row.get("lock", 0) >= 4 for row in rows)
        r["reef_proposals"] = sum(bool(row.get("reef")) for row in rows)
        r["yaw_correction_deg"] = float(np.rad2deg(sum(row["guidance"][1] for row in rows)*.05))
        records[key] = r
    if not records:
        raise ValueError("No navigation traces")
    return records


def summarize(groups):
    before, after = groups
    if before.keys() != after.keys():
        raise ValueError("Expected identical reef seeds")
    common = sorted(s for s in before if before[s]["eligible"] and after[s]["eligible"])
    both = [s for s in common if all(group[s]["delay"] is not None for group in groups)]
    result = {"common_eligible": common, "paired_returns": both}
    for name, group in zip(("baseline", "candidate"), groups):
        metrics = {k: sum(r[k] for r in group.values()) for k in
                   ("arrival", "hits", "eligible", "post_visible", "post_correct", "post_wrong",
                    "post_seen", "frames", "lock_frames", "reef_proposals")}
        timings = np.concatenate([r["control"] for r in group.values()])
        delays = [group[s]["delay"] for s in both]
        arrival = [group[s]["frames"] for s in before if before[s]["arrival"] and after[s]["arrival"]]
        metrics.update(reacquired=sum(group[s]["delay"] is not None for s in common),
                       paired_median_delay_ms=float(np.median(delays)*50) if delays else None,
                       paired_arrival_s=float(np.mean(arrival)*.05) if arrival else None,
                       recall=metrics["post_correct"]/max(1, metrics["post_visible"]),
                       control_ms=np.percentile(timings, [50, 95]).tolist())
        result[name] = metrics
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    groups = [collect(args.baseline), collect(args.candidate)]
    report = summarize(groups)
    print(json.dumps(report, indent=2))
    for g in groups:
        for r in g.values():
            r.pop("control")
    report["traces"] = groups
    args.out.write_text(json.dumps(report, indent=2, allow_nan=False))
