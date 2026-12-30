"""Default passive surge candidate for the joint planner."""
import math
import torch
from body import DT
from drive_response import prepared_response,water


def enabled(joint, passage, override=None):
    """Default to glide on compatible planners, including older checkpoints."""
    supported = bool(joint and passage)
    if override and not supported:
        raise ValueError("Glide requires joint drive and stereo passage planning")
    return supported if override is None else override


def coast(velocity, motor, steps, scale=1., current=0.):
    # Forward drag acts on estimated water-relative speed in SI units.
    decay = math.exp(-DT/.09)
    speeds = []
    for _ in range(steps):
        motor *= decay
        flow = velocity-current
        velocity += DT*(2.1*motor-scale*flow*(.55+.7*abs(flow)))/.9
        speeds.append(velocity)
    return speeds


def passive_trace(pilot,thrust,steps):
    estimate = getattr(pilot,'envelope',None)
    if estimate is not None and estimate.planning:
        if steps>len(estimate.passive):
            return estimate.forecast([[math.nan]*steps])[0].tolist()
        return estimate.passive[:steps]
    return coast(float(pilot.velocity[0]),float(thrust),steps,*water(pilot))


def candidates(passages, drives):
    # The existing model accepts three channels. Encode passive motion by
    # its predicted speed while keeping the exact passive trace for clearance.
    return drives.new_tensor([passive_trace(p.pilot,p.thrust,drives.size(2))
                              for p in passages])


def rollout(passage, drives, headings):
    ordinary = prepared_response(passage,drives[:-1],1)
    return torch.cat((ordinary,drives[-1:])).repeat_interleave(headings,0)


def timing_cost(cost, speeds):
    # Interpolate the frozen four-action head by projected displacement
    # during its initial 400 ms decision window. Do not invent a fifth logit.
    distance = speeds[:,:8].sum(1)
    x,order = distance[:-1].sort()
    y = cost[order]
    i = int(torch.searchsorted(x,distance[-1]).clamp(1,len(x)-1))
    weight = ((distance[-1]-x[i-1])/(x[i]-x[i-1]).clamp_min(1e-6)).clamp(0,1)
    return torch.cat((cost,torch.lerp(y[i-1],y[i],weight).reshape(1)))
