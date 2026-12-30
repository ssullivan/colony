"""Offline first-touch diagnostics in the reset frame. Never imported by the actor."""
import argparse
import csv
from pathlib import Path
import numpy as np
from propulsion_report import events
from .replay import recordings
from .policy import DT
from .adaptation import facing
from .train_adapter import observations


def angle(a, b):
    return np.rad2deg(np.arccos(np.clip(a @ b / (np.linalg.norm(a)*np.linalg.norm(b)), -1, 1)))


def diagnose(e, state, touches, labels):
    keys = e['ack'].tolist()
    pos = np.stack([labels[k] for k in keys])
    mark = np.stack([state[k][:3] for k in keys])
    center = pos[:, 3:] - pos[0, :3]
    seen = np.array([facing(s, f) is not None for _, s, f in observations(e)])
    ticks = np.flatnonzero(seen)
    touch = touches.get(keys[-1])
    data = dict(seed=e['seed'], arm=e['arm'], mode=e['task']['mode'], period=e['task']['spin'][0],
                result=e['terminal'], contact_deg=e.get('error_deg'), visible=seen.mean(),
                initial_gap_s=ticks[0]*DT if len(ticks) else None,
                internal_gap_s=(np.diff(ticks)-1).max()*DT if len(ticks)>1 else None,
                final_gap_s=(len(keys)-1-ticks[-1])*DT if len(ticks) else None,
                closest_center_cm=np.linalg.norm(pos[:,3:]-pos[:,:3], axis=1).min())
    if touch is not None:
        radial = touch[1:4]/np.linalg.norm(touch[1:4])
        data['off_axis_deg'] = angle(radial, np.array([-1.,0,0]))
        # Local angular distance to the nearest window on the same surface
        # normal, assuming the final angular velocity continues unchanged.
        axis = np.cross(mark[-2], mark[-1])
        step = np.arctan2(np.linalg.norm(axis), mark[-2]@mark[-1])
        axis /= np.linalg.norm(axis)
        scale = np.linalg.norm(np.cross(axis, radial))
        data['reachable_normal'] = scale >= np.cos(state[keys[-1]][3])
        if data['reachable_normal']:
            delta = np.arctan2(axis@np.cross(mark[-1],radial), mark[-1]@radial)
            width = np.arccos(np.clip(np.cos(state[keys[-1]][3])/scale, -1, 1))
            data['early_s'] = np.sign(delta)*max(0,abs(delta)-width)*DT/step
    timeline = []
    for i in range(max(0,len(keys)-61),len(keys)):
        lag = len(keys)-1-i
        older = ticks[ticks<=i]
        row = dict(seed=e['seed'], arm=e['arm'], mode=e['task']['mode'], remaining_s=lag*DT,
                   age_s=(i-older[-1])*DT if len(older) else None, visible=int(seen[i]),
                   speed=float(e['applied'][i,2]), actual_alignment=-mark[i,0])
        if lag % 10 == 0 and touch is not None:
            j = lag//10
            row['alignment_error'] = abs(float(e['timing'][i,6+2*j])+mark[-1,0])
            pred = e['motion'][i].numpy()[::-1]*100
            if pred.any():
                error = pred[:,j]-center[-1,1:]
                row['horizontal_cm'], row['vertical_cm'] = error
                # Bearing from predicted center to the current swimmer.
                # This is a straight-line approach reference, not a rollout.
                origin = pos[i,:3]-pos[0,:3]
                bearing = origin-np.r_[center[-1,0],pred[:,j]]
                row['approach_to_touch_deg'] = angle(bearing,radial)
                row['approach_to_mark_deg'] = angle(bearing,mark[-1])
                if j:
                    velocity = (pred[:,j]-pred[:,j-1])/.5
                    row['velocity_error_cm_s'] = np.linalg.norm(velocity-(center[-1,1:]-center[-11,1:])/.5)
                    if j in (1,2,4,6):
                        data[f'center_cm_{j/2}'] = np.linalg.norm(error)
                        data[f'alignment_error_{j/2}'] = row['alignment_error']
        timeline.append(row)
    return data, timeline


def report(root):
    state, touches, labels, _ = events((root/'worker-8.log').read_text(errors='replace'))
    summary, timeline = [], []
    for e in recordings(root):
        data, rows = diagnose(e, state, touches, labels)
        summary.append(data)
        timeline.extend(rows)
    for name, rows in [('contact',summary), ('approach',timeline)]:
        with (root/(name+'.csv')).open('w', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=list(dict.fromkeys(k for r in rows for k in r)))
            writer.writeheader()
            writer.writerows(rows)
    for r in summary:
        print(r['mode'],r['period'],r['arm'],r['result'],*[round(r[k],2) if r.get(k) is not None else '-'
              for k in ('contact_deg','final_gap_s','alignment_error_1.0','center_cm_1.0','off_axis_deg','early_s')])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('roots', nargs='+', type=Path)
    for root in parser.parse_args().roots:
        report(root)
