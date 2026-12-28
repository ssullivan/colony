"""Change only the visual input in a frozen planner replay."""
from pathlib import Path
import argparse
import torch
import numpy as np
from study import pool
from retina import pack
from trials import ROOT
from world import World,plan,HORIZON


@torch.no_grad()
def probe(checkpoint):
    state = torch.load(checkpoint,map_location="cpu",weights_only=True)
    model = World()
    model.restore(state["world"])
    model.passes = state.get("passes",2)
    model.eval()
    eyes,aux = [],[]
    for seed in range(30000,30012):
        with np.load(ROOT/f"{seed}.npz") as data:
            for row in (0,3):
                valid = int(data["valid"][row])
                frames = data["eyes"][row,:valid]
                eyes.append(pack(torch.from_numpy(frames)) if model.retina is not None else pool(frames))
                aux.append(torch.from_numpy(data["sensors"][row,:valid]))
    images = torch.cat(eyes)
    sensors = torch.cat(aux)
    n = len(images)
    base = torch.zeros(n,HORIZON,2)
    zero = torch.zeros(n,2)
    def predict(x):
        _,choice,scores = plan(model,x,sensors,base,zero,state["counters"][1],zero)
        return choice,scores-scores[:,:1]
    chosen,ref = predict(images)
    model.passes = 0
    bypass,flat = predict(images)
    print("loop changed",int((chosen!=bypass).sum()),"mean delta",float((ref-flat).abs().mean()))
    model.passes = state.get("passes",2)
    swapped,other = predict(images.roll(n//2,0))
    print("updates",state["counters"][1],"states",n,
          "changed choices",int((chosen!=swapped).sum()),
          "mean score change",float((ref-other).abs().mean()))


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("checkpoint",type=Path)
    torch.set_num_threads(1)
    probe(ap.parse_args().checkpoint)
