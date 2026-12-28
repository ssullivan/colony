"""Evaluate the split brain in the isolated Unreal worker."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from online_study import Policy
from pilot import Pilot
from trials import Study, trial


def recovery(env,pilot,seed,feedback,side):
    obs,_ = env.reset(seed=seed)
    field = obs['sensors'][8:11].copy()
    pilot.reset()
    env.skip = True
    angle = np.zeros(3)
    for t in range(70):
        # Externally imposed push for 250 ms. Controller observes actual motors.
        cmd = pilot.command(obs["sensors"],[.65,0,0,0])
        if not feedback:
            cmd = [.31,0,0,0]
        if 8<=t<13:
            cmd = [.31,.65*side,-.70*side,.55]
        obs,_,_,_,info = env.step(cmd)
        angle += .05*obs["sensors"][5:8]
        if info["hits"]:
            raise RuntimeError("Contact during free swim")
    current = obs["sensors"][8:11]
    cosine = field @ current / (np.linalg.norm(field)*np.linalg.norm(current))
    return dict(field_change_deg=round(float(np.degrees(np.arccos(np.clip(cosine,-1,1)))),3),
                final_deg=np.degrees(angle).round(2).tolist(),
                forward_estimate=round(float(pilot.velocity[0]),3),
                gyro_norm=round(float(np.linalg.norm(obs["sensors"][5:8])),4))


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--body",type=Path,default=Path(__file__).parent/"runs/body/1798340156440446000/latest.pt")
    ap.add_argument("--nav",type=Path,default=Path(__file__).parent/"runs/choices/fit-48-12-42-60/F.pt")
    ap.add_argument("--start",type=int,default=50123)
    ap.add_argument("--count",type=int,default=6)
    ap.add_argument("--stride",type=int,default=7919)
    ap.add_argument("--blind",action="store_true")
    ap.add_argument("--recovery",action="store_true")
    args = ap.parse_args()
    if args.count<0 or (not args.count and not args.recovery):
        ap.error("Choose a positive count or --recovery")
    torch.set_num_threads(1)
    pilot = Pilot(args.body)
    policy = Policy(args.nav,args.blind) if args.count else None
    env = Study(full=True)
    try:
        if args.recovery:
            for side in (-1,1):
                for feedback in (False,True):
                    print(json.dumps(dict(side=side,feedback=feedback,
                        **recovery(env,pilot,11500,feedback,side))),flush=True)
        for i in range(args.count):
            seed=args.start+i*args.stride
            pilot.reset()
            row=trial(env,seed,0,0,policy,pilot)
            print(json.dumps(dict(seed=seed,blind=args.blind,model=args.nav.stem,
                velocity=pilot.velocity.tolist(),error=pilot.error.tolist(),
                **{k:v for k,v in row.items() if k not in ("eyes","sensors")})),flush=True)
    finally:
        env.close()
