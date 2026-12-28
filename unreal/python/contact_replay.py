"""Offline attribution for older traces with only a total physics contact count."""
import argparse
import json
import mmap
from pathlib import Path
import re

import numpy as np
import torch

from bridge import SIZE, Colony
from check_targets import panel
from pilot import Pilot
from school import start


@torch.inference_mode()
def replay(env,pilot,trial):
    pilot.reset()
    env.panel = panel(4)
    obs,info = env.reset(seed=trial["seed"])
    residual = 0.
    contacts = []
    for t,row in enumerate(trial["diagnostic"]):
        if row["escape"]:
            raise ValueError("Escape overrides require saved motor output")
        residual = max(residual,abs(info["distance"]-row["distance"]))
        cmd = [row["speed"],0.,*row["command"]]
        action = pilot.command(np.array(row["sensors"],dtype=np.float32),cmd)
        if pilot.adapter.delay:
            raise ValueError("Delayed actuator needs saved route preview")
        env.sway = (row.get("sidestep") or {}).get("demand",0.)
        previous = info["hits"]
        obs,_,arrived,_,info = env.step(action)
        if info["hits"]>previous:
            contacts.append(t)
    return dict(seed=trial["seed"],ticks=t+1,contacts=contacts,range_error=residual,
                reproduced=bool(residual<.001 and info["hits"]==trial["contacts"] and
                                arrived==trial["arrival"]))


def audit(checkpoint,out,folders):
    torch.set_num_threads(1)
    out.mkdir(parents=True)
    pilot = Pilot(torch.load(checkpoint,map_location="cpu",weights_only=True)["body"])
    events = []
    with mmap.mmap(-1,SIZE,tagname=r"Local\ColonySchoolV2_6") as mem:
        if mem[:4]==b"COL1":
            raise RuntimeError("Contact replay slot busy")
        proc = start(6,out.resolve(),swim_crossing=True,contact_replay=True)
        env = Colony(buffer=mem,timeout=300)
        try:
            env.read()
            for folder in folders:
                for p in sorted(folder.glob("gaze-*-learned.json")):
                    trial = json.loads(p.read_text())
                    if trial["contacts"]:
                        result = replay(env,pilot,trial)
                        print(folder.name,result,flush=True)
                        events.append(dict(folder=folder.name,**result))
        finally:
            if env.last:
                env.panel = panel(stage=2)
                env.sway = 0.
                env.exchange([0.]*4)
            proc.wait(timeout=60)
    text = (out/"worker-6.log").read_text(errors="replace")
    impacts = re.findall(r"COLONY_IMPACT (\d+) (goal|obstacle) (\S+) (\S+)",text)
    if len(impacts)!=sum(len(e["contacts"]) for e in events):
        raise ValueError("Missing or unexpected impact logs")
    for event in events:
        n = len(event["contacts"])
        event["impacts"],impacts = impacts[:n],impacts[n:]
        if not event["reproduced"]:
            event["impacts"] = None
    (out/"attribution.json").write_text(json.dumps(events,indent=2))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("folders",type=Path,nargs="+")
    audit(**vars(parser.parse_args()))
