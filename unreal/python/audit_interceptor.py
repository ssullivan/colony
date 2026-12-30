"""Replay frozen recordings, keeping Unreal labels outside the forecaster."""
from pathlib import Path
from types import SimpleNamespace
import argparse
import json
import re
import torch
import numpy as np

from binocular import Rig
from directional_policy import VISION
from interceptor import Interceptor,configure
from projection import rectify
from replay_motion import body_rotation,forecasts


@torch.inference_mode()
def audit(state,folder):
    rig = Rig()
    cfg = configure(state,'pursuit',None)
    all_errors = []
    raw,coverage,windows = [],[],[]
    logfile = next(folder.glob('worker-*.log')).read_text(errors='replace')
    labels = {int(a): np.array([float(x),float(y),float(z)-450.])*.01
              for a,x,y,z in re.findall(r'MULTI_STEP (\d+) [-.\d]+ ([-.\d]+) ([-.\d]+) ([-.\d]+)',logfile)}
    paths = sorted(folder.glob('gaze-*-directional.json')) or sorted(folder.glob('gaze-*-learned.json'))
    for p in paths:
        data = json.loads(p.read_text())
        if data['seed'] in state['seeds'] and data['seed'] not in state['val']:
            continue
        rows = data['diagnostic']
        prev = {i:a[0] for i,_,a in forecasts(rows,.3)}
        frames = np.load(p.with_suffix('.npy'),mmap_mode='r')
        ctl = Interceptor(cfg)
        errors = []
        for i,row in enumerate(rows):
            view = row['viewpoint']
            x = np.asarray(view['body'])
            gate = row['passage_range']
            if x[0]<gate-1.8:
                continue
            odom = SimpleNamespace(x=x,R=body_rotation(view),pose=row['pose'],rig=rig,tick=i)
            ctl.update(odom,rectify(frames[i],VISION),gate)
            if 'observation' in ctl.meta:
                raw.append(np.linalg.norm(labels[row['ack']]-ctl.meta['observation']))
            if i in prev and i+6<len(rows):
                usable = ctl.track.last is not None and i*.05-ctl.track.last<.5
                coverage.append(usable)
                if usable:
                    truth = labels[rows[i+6]['ack']][1:]
                    paths = ctl.track.paths([.3+i*.05-ctl.track.last])[:,0]
                    target = paths[np.argmin(np.linalg.norm(paths[:,None]-paths[None,:],axis=2)@ctl.track.prob)]
                    errors.append([np.linalg.norm(pt-truth) for pt in (prev[i],ctl.track.position[1:],target[1:])])
        if errors:
            all_errors.append(np.mean(errors,0))
        windows.append((round(ctl.pulse.period or 0,2),round(ctl.pulse.quality,2)))
    print(folder.name,'observations',len(raw),'median error',round(float(np.median(raw)),3),
          'paired',sum(coverage),len(coverage),'old/static/new',np.round(np.mean(all_errors,0),3),windows,flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('state',type=Path)
    parser.add_argument('folders',type=Path,nargs='+')
    args = parser.parse_args()
    torch.set_num_threads(1)
    state = torch.load(args.state,map_location='cpu',weights_only=True)
    for folder in args.folders:
        audit(state,folder)
