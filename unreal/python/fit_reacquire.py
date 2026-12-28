"""Fit a near-view appearance head using independent pilot crossings only."""
from pathlib import Path
import argparse
import json
import numpy as np
import torch
from torch.nn import functional as F
from binocular import Rig
from interception import rotate
from score_coral import labels
from fit_odometry_detector import fit_patches


def train(folder,dest):
    torch.manual_seed(87)
    torch.set_num_threads(3)
    rig = Rig()
    truth = labels(folder)
    images,centers = [],[]
    paths = sorted(folder.glob("gaze-*-learned.json"))
    if len(paths)<4:
        raise ValueError("Incomplete pilot set")
    for path in paths:
        rows = json.loads(path.read_text())["diagnostic"]
        frames = np.load(path.with_suffix(".npy"),mmap_mode="r")
        for frame,r in zip(frames,rows):
            blocked,yaw,pitch = truth[r["ack"]]
            v = rotate([0.,0.,np.radians(yaw)])@rotate([0.,-np.radians(pitch),0.])[:,0]
            cam = rig.camera(r["pose"],0).numpy().T@v
            if cam[0]<.55 or blocked>70 or not 1.1<r["distance"]<6.1:
                continue
            # Scale the projected sphere to about 9 pixels across for
            # supervision. Runtime scans the pyramid without depth labels.
            for size in (96,64,40,24):
                diameter = rig.focal*.85*size/(256*cam[0]*r["distance"])
                uv = (size-1)/2+rig.focal*size/256*cam[1:]*[1,-1]/cam[0]
                if not (7<diameter<12 and uv.min()>6 and uv.max()<size-7):
                    continue
                x = torch.tensor(frame.mean(0),dtype=torch.float32)[None,None]
                image = F.interpolate(x,size=size,mode="bilinear",align_corners=False,antialias=True)[0,0]
                # Fill training patches outside the view with the nearest edge value.
                pad = (128-size)//2
                images.append(np.pad(image.numpy(),pad,mode="edge"))
                centers.append(uv+pad)
    fit_patches(images,centers,dest)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("dest",type=Path)
    args = parser.parse_args()
    train(args.folder,args.dest)
