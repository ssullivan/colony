"""Build and fit a joint center, scale, shape and cap reader from recorded eyes."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from course_hold import InertialTrack
from propulsion_report import events
from .outer_audit import worker_log
from .paint import RADIUS, CAMERA_FORWARD
from .replay import recordings
from .spin_trial import VisualSteering, TURN, STUDENT
from .surface_reader import basis


@torch.no_grad()
def collect(panel, out):
    torch.set_num_threads(2)
    eyes = VisualSteering(TURN, STUDENT)
    optics = eyes.sight
    state, _, labels, _ = events(worker_log(panel))
    grid = torch.linspace(-2.6, 2.6, 64)
    grid = torch.stack(torch.meshgrid(grid, grid, indexing='xy'), -1)
    crops, targets = [], []
    for e in recordings(panel):
        track = InertialTrack()
        data = np.load(e['source'], mmap_mode='c')
        name = e['task']['lesson']
        shape = ['sphere','spiky','cube','octahedron','cylinder','torus'].index(name)
        start = len(crops)
        for i, k in enumerate(e['ack'].tolist()):
            track.update(e['sensors'][i].numpy())
            coords = labels[k]
            x,y,z = track.R.T @ ((coords[3:6]-coords[:3])/100.)
            depth = x-CAMERA_FORWARD
            if depth < .8:
                continue
            r = optics.focal*RADIUS/depth
            u,v = (y+optics.half_baseline_m)*r/RADIUS, -z*r/RADIUS
            if max(abs(u),abs(v))+1.5*r > 127:
                continue
            axes = basis((127.5+u,127.5+v,r), optics.focal, track.R)
            normal = axes.T @ state[k][:3]
            left = optics.rectify(torch.as_tensor(data[i])[None])[:, :1]
            xy = grid*r + grid.new_tensor([u,v])
            patch = F.grid_sample(left, xy[None]/128., align_corners=False, padding_mode='border')
            crops.append(patch[0,0])
            targets.append([shape,*normal,r])
        print(name,len(crops)-start,flush=True)
    if out.exists():
        raise FileExistsError(out)
    torch.save(dict(images=torch.stack(crops), targets=torch.tensor(np.asarray(targets)).float(),
                    steering=eyes.sha256),out)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('panel',type=Path)
    parser.add_argument('out',type=Path)
    collect(**vars(parser.parse_args()))
