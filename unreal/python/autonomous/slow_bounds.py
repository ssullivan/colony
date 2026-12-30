"""Arrival envelope for a first-order motor with a delayed speed command."""
import math


def travel(distance,coast,lag,target):
    # Integral of the velocity relaxing from coast to target.
    lo,hi=0.,max(0.,distance)/target+lag
    for _ in range(16):
        t=(lo+hi)*.5
        if target*t+(coast-target)*lag*(-math.expm1(-t/lag))<distance:
            lo=t
        else:
            hi=t
    return (lo+hi)*.5


def interval(gap,coast,lag,floor,remaining):
    coast=max(.02,coast)
    return travel(gap,coast,lag,1.45),min(remaining-.12,travel(gap,coast,lag,floor))
