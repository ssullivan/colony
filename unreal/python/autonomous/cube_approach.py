"""Audit where the hull touched relative to the paint's direction of travel."""
import argparse
from pathlib import Path

import numpy as np

from propulsion_report import events
from spiky import contacts, validate_solid
from .outer_audit import clocks, worker_log, write
from .replay import recordings
from .solid_trial import conditions


def contact_angles(before, mark, point):
    """Signed along-track and cross-track angles in the rotating paint frame."""
    axis = np.cross(before,mark)
    norm = np.linalg.norm(axis)
    if norm<1e-6 or not np.isfinite(norm) or not np.linalg.norm(point)>0.:
        raise ValueError('Undefined rotation plane or impact')
    axis /= norm
    tangent = np.cross(axis,mark)
    bearing = point/np.linalg.norm(point)
    along = np.arctan2(bearing@tangent,bearing@mark)
    across = np.arcsin(np.clip(bearing@axis,-1.,1.))
    return np.degrees([along,across])


def audit(panels):
    reference = None
    arms = set()
    for panel in panels:
        episodes = recordings(panel)
        tasks = [e['task'] for e in episodes]
        if not tasks or len({t['seed'] for t in tasks})!=len(tasks):
            raise ValueError('Expected unique starts')
        if reference is not None and reference!=tasks:
            raise ValueError('Unmatched task sequences')
        reference = tasks
        arm, = {e['arm'] for e in episodes}
        if arm in arms:
            raise ValueError('Duplicate controller')
        arms.add(arm)
        log = worker_log(panel)
        state,touches,_,_ = events(log)
        local = contacts(log,'PATCH_SOLID ')
        frames,times = clocks(log)
        for e in episodes:
            task = e['task']
            if task['shape']!=197 or task['lesson']!='cube':
                raise ValueError('Expected cubes')
            keys = e['ack'].tolist()
            k = keys[-1]
            row = dict(arm=arm,seed=task['seed'],period=task['spin'][0],axis=task['mode'][-1],
                       **conditions(task['seed'],'cube'),terminal=e['terminal'],seconds=None,
                       angle_deg=None,along_deg=None,across_deg=None,edge_clearance_cm=None)
            if e['terminal']=='timeout':
                if k in touches or k in times:
                    raise ValueError('Contact on timeout')
                yield row
                continue
            _,*values = touches[k]
            point,mark = np.array(values).reshape(2,3)
            validate_solid(197,local[k],point,mark)
            # A short chord identifies the rotation direction without using
            # the commanded spin sign or tilt to construct either angle.
            along,across = contact_angles(state[keys[-3]][:3],mark,point)
            error = np.degrees(np.arccos(np.clip(np.prod(np.cos(np.radians([along,across]))),-1,1)))
            if not np.isclose(error,e['error_deg'],atol=.02):
                raise ValueError('Contact frame disagrees with score')
            row.update(seconds=round(times[k]-frames[keys[0]][0],6),angle_deg=round(e['error_deg'],4),
                       along_deg=round(along,4),across_deg=round(across,4),
                       edge_clearance_cm=round(42.5-sorted(abs(local[k]))[-2],4))
            yield row


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--group',type=Path,nargs='+',action='append',required=True)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    rows = [row for panels in args.group for row in audit(panels)]
    if len({(r['arm'],r['seed']) for r in rows})!=len(rows):
        raise ValueError('Repeated start across panels')
    write(args.out,rows)
