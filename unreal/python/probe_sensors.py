"""Replay fixed histories with one channel group held at its sample mean."""
from pathlib import Path
import sys
import numpy as np
import torch
from brain import Brain


@torch.no_grad()
def probe(folder, checkpoint, names):
    torch.set_num_threads(2)
    saved = torch.load(checkpoint, map_location="cpu", weights_only=True)
    net = Brain(**saved["config"])
    net.load_state_dict(saved["model"])
    net.eval()
    paths = [folder / p for p in names] if names else sorted(folder.glob("*.npz"))[-4:]
    windows = []
    for p in paths:
        with np.load(p) as d:
            seq, ep, eyes, aux = (d[k] for k in ("seq","episode","eyes","sensors"))
            for i in range(0,len(seq)-31,32):
                sl = slice(i,i+32)
                if ep[i]==ep[i+31] and (np.diff(seq[sl])==2).all():
                    windows.append((torch.tensor(eyes[sl]),torch.tensor(aux[sl])))
    sensors = torch.cat([s for _,s in windows])
    print(saved.get("step"),[p.name for p in paths],len(windows),"windows")
    print("sensor std",sensors.std(0).numpy())
    groups = dict(depth_temp=(0,2),accel=(2,5),gyro=(5,8),compass=(8,11),
                  motor=(11,15),all_aux=(0,15),eyes=None,other_swim=None)
    deltas = {k:[] for k in groups}
    for i,(x,s) in enumerate(windows):
        ref = net(x,s)[0].mean.tanh()
        for name,group in groups.items():
            z = s.clone()
            if group:
                j = slice(*group)
                z[:,j] = sensors.mean(0)[j]
            img = x if group else torch.zeros_like(x)
            if name=="other_swim":
                img = windows[(i+len(windows)//2)%len(windows)][0]
            y = net(img,z)[0].mean.tanh()
            deltas[name].append((y-ref).abs())
    for name,values in deltas.items():
        print(name,torch.cat(values).mean().item(),torch.cat(values).mean(0).numpy())


if __name__ == "__main__":
    probe(Path(sys.argv[1]),sys.argv[2],sys.argv[3:])
