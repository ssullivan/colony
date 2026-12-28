"""Drive into the central coral and measure a sensor-triggered retreat in Unreal."""
from pathlib import Path
import argparse
import torch
from pilot import Pilot
from curriculum import Escape
from trials import Study


def run(env,path,seed=20001):
    pilot = Pilot(path)
    escape = Escape()
    obs,info = env.reset(seed=seed)
    low = info["distance"]
    env.skip = True
    previous = 0
    reverse_ticks = 0
    for i in range(135):
        s = obs["sensors"]
        command = escape.step(s,pilot,True)
        drive,pitch,yaw = command or (1.6,0.,0.)
        action = escape.guard(pilot.command(s,[drive,0,pitch,yaw]))
        obs,_,_,_,info = env.step(action)
        if info["hits"]>previous or i%10==0 or escape.remaining in (47,12,1):
            print(i,info["hits"],escape.phase,round(info["distance"],3),
                  round(float(pilot.velocity[0]),3),round(float(obs["sensors"][11]),3),
                  round(float(obs["sensors"][2]),3),flush=True)
        previous = info["hits"]
        if escape.phase==0:
            low = min(low,info["distance"])
        elif escape.phase==1:
            reverse_ticks += int(obs["sensors"][11]<-.1)
        elif escape.remaining==0:
            retreat = info["distance"]-low
            print("reverse motor ticks",reverse_ticks,"retreat along goal range",retreat,flush=True)
            assert reverse_ticks>=5 and retreat>.15 and previous>0
            return
    raise AssertionError("No completed escape")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("path",type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    env = Study()
    try:
        run(env,args.path)
    finally:
        env.close()
