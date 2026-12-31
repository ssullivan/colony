"""Compare individual extra channels against the same five timing inputs."""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
import torch

from .motion_study import folds


def columns():
    def xyz(name):
        return [name+'_'+d for d in 'xyz']
    def pair(name):
        return [name+'_'+d for d in ('up','right')]
    return dict(
        timing=['gap','planned_seconds','closing','absolute_spin','dominant_axis'],
        object=pair('offset')+pair('forecast_velocity')+pair('forecast_acceleration')+
            [f'{d}_ahead_{i*500}ms' for d in ('up','right') for i in range(1,7)]+
            ['radial','closest_seconds','range','miss_distance','pitch','yaw','apparent_radius'],
        paint=['spin','axis_right','axis_up']+xyz('phase')+xyz('tangent')+
            xyz('projected_phase')+xyz('planned_mark')+['window_time','window_width']+
            [f'clock_{i}' for i in range(29)],
        quality=['age','seen','sigma','confidence','lost_seconds','center_error','outline','eye_confidence']+
            [f'visible_lag_{i}' for i in range(9,-1,-1)],
        body=['speed']+xyz('velocity')+xyz('forward')+xyz('gyro')+
            ['tail','roll','pitch_motor','yaw_motor','delay','queued','speed_bias'],
        relative=pair('relative_velocity')+pair('intercept')+
            ['relative_along','relative_across','offset_along','offset_across','speed_along',
             'speed_across','paint_up','paint_right','closing_residual','cruise_residual'],
        history=[f'{name}_lag_{i}' for i in (9,7,5,3,1)
                 for name in ('mark_a','mark_b','seen','gap','speed')]+
                [f'{name}_lag_{i}' for i in (9,7,5,3,1) for name in ('pitch','yaw','radius')]+
                pair('change_now')+pair('change_previous'))


def ridge(x,y,w,train,penalty):
    """Fit each candidate separately with the same training-only scaling."""
    a = w*train
    a = a/a.sum()
    mean = a[None]@x
    z = ((x-mean)/(a[None]@(x-mean).square()).sqrt().clamp_min(.01)).clamp(-5,5)
    center = a@y
    gram = z.transpose(1,2)*a
    eye = torch.eye(x.size(-1),device=x.device,dtype=x.dtype)
    coef = torch.linalg.solve(gram@z+penalty*eye,gram@(y-center))
    return z@coef+center


def screen(rows,out,device):
    groups = columns()
    names = [(g,k) for g,keys in groups.items() for k in keys]
    if any(any(len(r['inputs'][g])!=len(keys) for g,keys in groups.items()) for r in rows):
        raise ValueError('Input schema changed')
    def tensor(data):
        return torch.tensor(data,device=device,dtype=torch.float64)
    x = tensor([sum((r['inputs'][g] for g in groups),[]) for r in rows])
    counts = Counter(r['seed']%(61<<22) for r in rows)
    w = tensor([1/counts[r['seed']%(61<<22)] for r in rows])/len(counts)
    y = tensor([[r['hit'],r['angle'],r['seconds']] for r in rows])
    candidates = [('baseline','start_mean'),('baseline','timing'),('baseline','all')]+names[5:]
    extras = torch.cat([x[:,:5].expand(x.size(1)-5,-1,-1),x[:,5:].T[:,:,None]],2)
    results = []
    for split in ('start','period'):
        pred = x.new_zeros(len(candidates),len(rows),3)
        for tr,te in folds(rows,split):
            train = tensor(tr)
            mask = tensor(te)[None,:,None]
            pred[:1] += mask*((w*train)@y/(w*train).sum())
            for selection,data in [(slice(1,2),x[None,:,:5]),(slice(2,3),x[None]),(slice(3,None),extras)]:
                pred[selection] += mask*ridge(data,y,w,train,.25)
        pred[:,:,0].clamp_(0,1)
        err = (pred-y).abs()
        err[:,:,0].square_()
        metrics = (w@err).cpu().numpy()
        for (group,name),m in zip(candidates,metrics):
            results.append(dict(split=split,group=group,feature=name,brier=round(m[0],6),
                                angle_mae=round(m[1],4),seconds_mae=round(m[2],4)))
        print(split,metrics[:3],flush=True)
        for i in range(3):
            print([(candidates[j][1],round(float(metrics[j,i]),5))
                   for j in np.argsort(metrics[3:,i])[:5]+3],flush=True)
    with out.open('x',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=results[0])
        writer.writeheader()
        writer.writerows(results)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    args = parser.parse_args()
    screen(json.loads(args.source.read_text()),args.out,args.device)
