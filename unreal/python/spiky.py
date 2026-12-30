"""Offline geometry checks for the painted spiky mesh in Beacon.cpp."""
from functools import lru_cache

import numpy as np


CODE = 196
SOLIDS = {197:'cube',198:'octahedron',199:'cylinder'}


def contacts(text,tag='PATCH_SPIKE '):
    """Keep the first impact per exposure, even if several spikes touch."""
    result = {}
    ack = None
    for line in text.splitlines():
        if 'CORAL_SCORE ' in line:
            ack = int(line.split('CORAL_SCORE ')[1].split()[0])
        if tag in line:
            result.setdefault(ack, np.array(line.split(tag)[1].split(), float))
    return result


def validate_solid(code,point,position,mark):
    """Check the rotated impact against the local face, rim or side in cm."""
    if code not in SOLIDS or np.shape(point)!=(3,) or not np.isfinite(point).all():
        raise ValueError('Missing solid contact')
    if abs(np.linalg.norm(position)-np.linalg.norm(point))>.01 or abs(point[0]+position@mark)>.01:
        raise ValueError('Rotated contact disagrees with local point')
    x,y,z=np.abs(point)
    radius={197:max(x,y,z),198:x+y+z,199:max(x,np.hypot(y,z))}[code]
    if abs(radius-42.5)>1.:
        raise ValueError('Contact outside solid surface')


@lru_cache(maxsize=1)
def triangle_inverses():
    """Rebuild the collision triangles once, in local coordinates and cm."""
    i, j = np.mgrid[:57, :113]
    polar = i * np.pi / 56
    azimuth = j * np.pi / 56
    row = np.rint(i / 8).astype(int)
    count = np.array([1, 8, 14, 16, 16, 14, 8, 1])[row]
    turns = j * count / 112
    around = (turns - np.rint(turns)) * 112 / count * np.sin(row * np.pi / 7)
    distance = np.hypot(i - 8 * row, around)
    height = np.where((row > 0) & (row < 7), np.maximum(0., 1. - distance / 2.75), 0.)
    radius = 42.5 + 8.5 * height
    vertices = radius[..., None] * np.stack((-np.cos(polar), np.sin(polar) * np.cos(azimuth),
                                            np.sin(polar) * np.sin(azimuth)), -1)
    a, b = vertices[:-1, :-1], vertices[1:, :-1]
    c, d = vertices[:-1, 1:], vertices[1:, 1:]
    faces = np.stack((np.stack((a, b, c), -1), np.stack((b, d, c), -1))).reshape(-1, 3, 3)
    # All longitudes meet at a pole. Half the triangles in each polar
    # strip consequently have zero area and cannot support a contact.
    return np.linalg.inv(faces[np.abs(np.linalg.det(faces)) > 1.e-6])


def validate(point, position, mark):
    """Check the impact on the mesh, including the slopes between tips."""
    if point is None or np.shape(point) != (3,) or not np.isfinite(point).all():
        raise ValueError('Missing local spiky surface contact')
    # A rotation preserves length and the angle to the painted pole.
    # In local coordinates the pole points straight down the negative X axis.
    radius = np.linalg.norm(point)
    if abs(radius - np.linalg.norm(position)) > .01 or abs(point[0] + position @ mark) > .01:
        raise ValueError('Spiky contact and rotated surface disagree')
    # A point on a triangle is a weighted sum of its three vertices,
    # with nonnegative weights adding to one. The same ray at another
    # radius simply scales all three weights by the same amount.
    weights = triangle_inverses() @ point
    inside = weights.min(1) >= -1.e-5
    scale = weights[inside].sum(1)
    if not len(scale) or radius < 40. or np.min(abs(radius - radius / scale)) > 1.:
        raise ValueError('Contact off the spiky collision mesh')
