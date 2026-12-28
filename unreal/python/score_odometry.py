"""Offline scorer. Only observations and calibration are passed to Odometry."""
import argparse
from pathlib import Path
import json
import time
import numpy as np
import torch
from fit_odometry_detector import load,rotation
from odometry import Odometry,DT


def distribution(x):
    a = np.asarray(x)
    if not len(a):
        return dict(count=0)
    return dict(count=len(a),median=float(np.median(a)),p95=float(np.percentile(a,95)),
                mean=float(np.mean(a)),maximum=float(max(a)))


def latency(folder):
    traces = [json.loads(p.read_text())["diagnostic"] for p in sorted(folder.glob("gaze-*-learned.json"))]
    rows = [r for seq in traces for r in seq]
    if not rows:
        raise ValueError("No control data")
    for key in ("control_ms","cycle_ms"):
        times = [r[key] for r in rows]
        print(key,distribution(times),"over 50 ms",sum(t>50 for t in times))
    print("motion states",{s:sum(r["motion"]==s for r in rows) for s in ("unknown","still","left","right")})


def score(folder,bias=0.):
    torch.set_num_threads(1)
    elapsed,imu,visual,before,after,updates = [],[],[],[],[],[]
    motion = []
    sequences = []
    for name,a in load(folder):
        sensor = a["sensors"].astype(float)
        sensor[:,3] += bias
        o = Odometry(a["optics"])
        x,v = np.zeros(3),np.zeros(3)
        truth = a["labels"]
        estimates = []
        for i,(eyes,pose,s) in enumerate(zip(a["eyes"],a["poses"],sensor)):
            start = time.perf_counter()
            o.step(eyes,pose,s)
            elapsed.append(1000*(time.perf_counter()-start))
            if i:
                acc = o.R@s[2:5]-[0.,0.,9.81]
                x += DT*(v+.5*DT*acc)
                v += DT*acc
            if i%3==0:
                uv,z,fused = o.scans
                u,y = uv.astype(int).T
                depth = a["depths"][i//3,y,u]
                valid = (depth>0)&(depth<=8)
                before.extend(abs(z[valid]-depth[valid]))
                after.extend(abs(fused[valid]-depth[valid]))
                updates.extend(fused[valid]!=z[valid])
            # Wait through the initial 250 ms hold and one full 9-frame window.
            if i>=13:
                speed = (truth[i,8]-truth[i-8,8])/(8*DT)
                state = "still" if abs(speed)<.34 else ("right" if speed>0 else "left")
                estimates.append((state,o.state,speed,o.speed,o.raw))
        motion.extend(estimates)
        true_x = truth[-1,:3]-truth[0,:3]
        imu.append(np.linalg.norm(x-true_x))
        visual.append(np.linalg.norm(o.x-true_x))
        values = [m[3] for m in estimates if m[3] is not None]
        sequences.append([name,estimates[-1][0],len(values),round(float(np.median(values)),3) if values else None])
    valid = [m for m in motion if m[3] is not None]
    used = np.array(updates,dtype=bool)
    states = ["still","left","right","unknown"]
    return dict(vision_ms=distribution(elapsed),imu_endpoint_m=distribution(imu),vo_endpoint_m=distribution(visual),
                stereo_m=distribution(before),fused_m=distribution(after),
                changed_stereo_m=distribution(np.asarray(before)[used]),changed_fused_m=distribution(np.asarray(after)[used]),
                confusion={s:{p:sum(m[:2]==(s,p) for m in motion) for p in states} for s in states[:3]},
                correct=sum(m[0]==m[1] for m in valid),eligible=len(motion),
                raw_abs_mps=distribution([abs(m[2]-m[4]) for m in valid]),
                compensated_abs_mps=distribution([abs(m[2]-m[3]) for m in valid]),sequences=sequences)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("--loop",type=Path)
    args = parser.parse_args()
    for bias in (0.,.1):
        report = score(args.folder,bias)
        (args.folder/f"scores-{bias}.json").write_text(json.dumps(report,indent=2))
        print(bias,{k:v for k,v in report.items() if not bias or "endpoint" in k})
    if args.loop:
        latency(args.loop)
