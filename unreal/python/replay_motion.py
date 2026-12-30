"""Offline only. Build causal forecasts before consulting the target-position log."""
import argparse
import json
from pathlib import Path
import re
from types import SimpleNamespace

import numpy as np
from binocular import Rig
from directional_policy import ExitAim
from motion_bank import MotionBank


def body_rotation(view):
    # Recover orientation from the recorded right axis and known eye mount.
    right = np.asarray(view['right'])
    m = np.subtract(view['camera'],view['body'])+.03*right
    forward = (.12*m-.02*np.cross(m,right))/(.12**2+.02**2)
    return np.column_stack((forward,right,np.cross(forward,right)))


def forecasts(rows,horizon):
    bank = MotionBank()
    aim = ExitAim()
    aim.multi = True
    rig = Rig()
    for i,row in enumerate(rows):
        view = row['viewpoint']
        x = np.array(view['body'])
        if x[0]<row['passage_range']-.25:
            continue
        odom = SimpleNamespace(x=x,R=body_rotation(view),pose=row['pose'],rig=rig,
                               recognition=SimpleNamespace(confirmed=row['confirmed']),
                               observed=row['observed'],tick=i)
        aim.update(odom)
        if aim.last is None or aim.last[0]!=i:
            continue
        bank.update(i*.05,aim.last[1])
        yield i,aim.last[1],np.vstack((aim.offset+.3*aim.velocity,bank.predict(horizon),bank.candidates(horizon)))


def replay(folder,steps):
    trial = json.loads((folder/'trial.json').read_text())
    rows = [json.loads((folder/f'gaze-{i}-directional.json').read_text())['diagnostic']
            for i in range(len(trial['seeds']))]
    predictions = [list(forecasts(swim,steps*.05)) for swim in rows]
    text = next(folder.glob('worker-*.log')).read_text(errors='replace')
    truth = {int(a): np.array([float(y),float(z)-450.])*.01
             for a,y,z in re.findall(r'MULTI_STEP (\d+) [-.\d]+ [-.\d]+ ([-.\d]+) ([-.\d]+)',text)}
    errors = []
    present = []
    for swim,output in zip(rows,predictions):
        residuals = [np.linalg.norm(pred-truth[swim[i+steps]['ack']],axis=1)
                     for i,_,pred in output if i+steps<len(swim)]
        now = [np.linalg.norm(raw-truth[swim[i]['ack']]) for i,raw,_ in output if i+steps<len(swim)]
        if residuals:
            errors.append(np.asarray(residuals))
            present.append(np.mean(now))
    mode = trial.get('target_path','wander')
    if errors:
        means = np.stack([e.mean(0) for e in errors])
        print(mode,steps,len(errors),sum(map(len,errors)),np.round(means.mean(0)*100,1),
              'bank wins',int((means[:,1]<means[:,0]).sum()),'raw now cm',round(np.mean(present)*100,1))
    else:
        print(mode,steps,'No usable observations')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folders',nargs='+',type=Path)
    args = parser.parse_args()
    print('mode, ticks, swims, samples, mean cm by swim [controller bank still velocity acceleration turn]')
    for folder in args.folders:
        for horizon in (6,12):
            replay(folder,horizon)
