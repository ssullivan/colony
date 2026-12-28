"""Score a peak-local readout of a gaze map against the ordinary centroid."""
from pathlib import Path
import argparse
import torch
from recognition import assess
from gaze import restore_gaze


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("swims",type=Path)
    p.add_argument("crossings",type=Path)
    p.add_argument("weights",type=Path,nargs="+")
    args = p.parse_args()
    torch.set_num_threads(2)
    for path in args.weights:
        model = restore_gaze(dict(gaze=torch.load(path,map_location="cpu",weights_only=True)))
        model.enable_peak()
        output = path.with_name(path.stem+"-peak.pt")
        torch.save(model.state_dict(),output)
        print(output,flush=True)
        for folder in [sorted(args.swims.glob("*.npz"))[3:],args.crossings]:
            assess(model,folder)
