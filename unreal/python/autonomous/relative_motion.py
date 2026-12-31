"""Express pursuit forecasts relative to the moving swimmer from IMU history."""
import math
from pathlib import Path

import numpy as np
import torch

from .paint import NOSE
from .policy import DT


def pose(origin,track):
    forward = track.R[:,0]
    return [origin[2],origin[1],track.velocity[2],track.velocity[1],
            math.asin(np.clip(forward[2],-1.,1.)),math.atan2(forward[1],forward[0])]


def append_pose(x):
    from course_hold import InertialTrack
    track = InertialTrack()
    origin = np.zeros(3)
    states = []
    # The IMU occupies the last body stream except for estimated speed.
    sensors = np.zeros(15,dtype=np.float32)
    for values in x[:,67:80].numpy():
        sensors[2:] = values
        track.update(sensors)
        origin += track.velocity*DT
        states.append(pose(origin,track))
    return torch.cat((x.float(),torch.tensor(states,dtype=torch.float32)),1)


def relative(x):
    # Keep all seven pursuit samples, now as displacements. The steering
    # prior uses only the current estimated arrival and gyro, never labels.
    offsets = x[...,5:19].unflatten(-1,(2,7))-x[...,81:83,None]
    gap = x[...,4:5].clamp_min(0.)
    eta = x[...,60:61]
    eta = torch.where(eta>0,eta,gap/1.3).clamp(0.,3.)
    u = eta*2
    index = u.long().clamp_max(5)
    i = index[...,None].expand(*index.shape[:-1],2,1)
    target = torch.lerp(offsets.gather(-1,i).squeeze(-1),
                        offsets.gather(-1,i+1).squeeze(-1),u-index)
    up,right = (target+.16*torch.expm1(-eta/.16)*x[...,83:85]).unbind(-1)
    depth = gap.squeeze(-1)+NOSE
    aim = torch.stack((torch.atan2(up,torch.hypot(right,depth)),torch.atan2(right,depth)),-1)
    error = aim-x[...,85:87]
    error = torch.atan2(error.sin(),error.cos())
    gyro = torch.stack((-x[...,71],x[...,72]),-1)
    rates = (4*error-.38*gyro).clamp(-1.2,1.2)
    return torch.cat((x[...,:5],offsets.flatten(-2),x[...,19:81],x[...,83:87],rates),-1)


def convert(source,out):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    rows = torch.load(source,map_location='cpu',weights_only=True)
    for row in rows:
        row['x'] = relative(append_pose(row['x']))
        if not row['x'].isfinite().all():
            raise ValueError('Nonfinite relative features')
    torch.save(rows,out)


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('out',type=Path)
    convert(**vars(parser.parse_args()))
