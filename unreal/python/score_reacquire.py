"""Score actual visual sightings separately from propagated bearings on paired swims."""
import argparse
import json
from pathlib import Path
import numpy as np
from binocular import Rig
from score_coral import labels
from score_interception import direction


def trial(data,truth):
    rows = data["diagnostic"]
    rig = Rig()
    visible,correct,wrong,seen = [],[],[],[]
    for i,row in enumerate(rows):
        n,yaw,pitch = truth[row["ack"]]
        ray = direction(np.radians([yaw,pitch]))
        camera = rig.camera(row["pose"],0).numpy().T@ray
        # Require at least half the disk unblocked and the center inside
        # a 4-pixel margin. This is a scoring label only.
        inside = camera[0]>0 and max(abs(camera[1:]))*rig.focal<123.5*camera[0]
        visible.append(bool(inside and n<=256))
        # Compare the same far detector before the climb. After loss count
        # only live recognition, never interpolation from a stale track.
        pixel = row.get("confirmed",row["observed"]) if i>=40 else row["observed"]
        seen.append(pixel is not None)
        if pixel is None:
            correct.append(False)
            wrong.append(False)
            continue
        estimate = np.r_[1.,(np.asarray(pixel)-127.5)*[1.,-1.]/rig.focal]
        aligned = estimate@camera/np.linalg.norm(estimate) >= np.cos(np.radians(8.))
        correct.append(bool(visible[-1] and aligned))
        wrong.append(bool(n==512 or not aligned))
    # Initial sightings and a sustained loss are required to call it reacquisition.
    initial = sum(correct[:20])>=2
    lost = any(not any(visible[j:j+10]) for j in range(15,50))
    start = next((i for i in range(40,len(rows)) if visible[i]),None)
    end = next((i for i in range(start+1,len(rows)) if correct[i] and any(correct[max(start,i-2):i])),
               None) if start is not None else None
    eligible = initial and lost and start is not None
    return dict(seed=data["seed"],eligible=eligible,initial=initial,lost=lost,start=start,end=end,
                delay=None if end is None else end-start,arrival=data["arrival"],hits=data["contacts"],
                clean=data["arrival"] and not data["contacts"],post_visible=sum(visible[40:]),
                post_correct=sum(correct[40:]),post_wrong=sum(wrong[40:]),post_seen=sum(seen[40:]),
                search=sum(r.get("search",False) for r in rows),
                control=[r["control_ms"] for r in rows])


def read(folder):
    truth = labels(folder)
    records = [trial(json.loads(p.read_text()),truth) for p in folder.glob("gaze-*-learned.json")]
    result = {r["seed"]:r for r in records}
    if len(result)!=len(records) or not records:
        raise ValueError("Missing or duplicate swims")
    return result


def comparison(folders,retry=None):
    groups = [read(folder) for folder in folders]
    if retry is not None:
        extra = read(retry)
        if set(extra) & groups[1].keys():
            raise ValueError("Retry duplicated a completed swim")
        groups[1].update(extra)
    if any(g.keys()!=groups[0].keys() for g in groups):
        raise ValueError("Unpaired seeds")
    common = [seed for seed in sorted(groups[0]) if all(g[seed]["eligible"] for g in groups)]
    print("Paired eligible swims",common)
    for folder,g in zip(folders,groups):
        total = {k:sum(r[k] for r in g.values()) for k in
                 ("arrival","clean","hits","eligible","post_visible","post_correct","post_seen","post_wrong","search")}
        times = [g[s]["delay"] for s in common if g[s]["delay"] is not None]
        control = np.concatenate([r["control"] for r in g.values()])
        print(folder,total,"reacquired",len(times),"delay ticks",times,
              "control median/p95",np.percentile(control,[50,95]),"over 50",sum(control>50),len(control))
        for seed in sorted(g):
            r = g[seed]
            print(seed,*[r[k] for k in ("initial","lost","start","end","post_correct","post_wrong","search")])
    return groups


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folders",type=Path,nargs="+")
    parser.add_argument("--retry",type=Path,help="Missing seeds from the second arm")
    args = parser.parse_args()
    comparison(args.folders,args.retry)
