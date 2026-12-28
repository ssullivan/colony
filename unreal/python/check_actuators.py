"""Frozen pilot check on simulated actuator layouts, independent of navigation."""
import argparse
from pathlib import Path
import numpy as np
import torch
from actuator_map import ActuatorMap
from pilot import Pilot


def check(body):
    layouts = {
        "permuted":np.eye(4)[[3,0,2,1]]*[-1,1,-1,1],
        "mixed":np.array([[1,0,0,1],[1,0,0,-1],[0,1,1,0],[0,-1,1,0]]),
        "six":np.vstack((np.eye(4),[1,0,0,1],[1,0,0,-1])),
    }
    for name,layout in layouts.items():
        # Only paired calibration measurements go to the fitted map.
        probes = np.vstack((np.eye(len(layout)),-np.eye(len(layout))))*.25
        mapping = ActuatorMap(probes,probes@layout)
        pilot = Pilot(body)
        positions = np.zeros(len(layout))
        sensors = np.zeros(15,dtype=np.float32)
        sensors[4] = 9.81
        worst = 0.
        for t in range(160):
            sensors[11:] = mapping.feedback(positions)
            request = [(1.6,.8,0.,-.9)[t//40],0.,.45*np.cos(.17*t),.5*np.sin(.13*t)]
            command = pilot.command(sensors,request)
            output = mapping.allocate(command)
            realized = output@layout
            worst = max(worst,abs(realized-command).max())
            positions = .57375*positions+.42625*output
        print(name,len(probes),"probes, maximum command error",worst)
        if worst>1e-6:
            raise RuntimeError("Command mismatch")


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    args = p.parse_args()
    check(torch.load(args.checkpoint,map_location="cpu",weights_only=True)["body"])
