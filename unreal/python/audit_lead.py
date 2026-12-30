"""Offline lead diagnostics. Actual trajectories are used only for scoring."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from lead_timing import Window,digest,restore
from train_physical_intercept import read_trial,episode


def sample(points,tick):
    i = int(np.floor(tick))
    return points[i]+(tick-i)*(points[min(i+1,len(points)-1)]-points[i])


@torch.no_grad()
def decisions(rows,truth,net):
    window = Window()
    for i,r in enumerate(rows):
        p = r['prediction']
        body = np.asarray(r['viewpoint']['body'])
        z = window.push(p,body)
        if 'contact_tick' not in p or 'observation' not in p or z is None:
            continue
        h = p.get('meeting_seconds',p['contact_tick']*.05)/.05
        if h<5 or i+h>len(rows)+1.e-6:
            continue
        shift = body-truth[i,0]
        fish,target = sample(truth,min(i+h,len(rows)))+shift
        now = np.asarray(p['position'])
        planned = np.asarray(p['planned_target'])
        move = target-(truth[i,1]+shift)
        desired = np.asarray(p['goal'])
        # Replay the new residual at exactly the old controller's chosen
        # time on the same observations. No changed aim or replanning here.
        correction = net(torch.from_numpy(z)[None])[0].numpy()
        adjusted = planned+sample(np.vstack((np.zeros(3),correction)),h/5)
        norm = np.linalg.norm
        yield dict(seconds=.05*h,hold=norm(now-target),forecast=norm(planned-target),
                   lead=norm(planned-now),aligned=float((planned-now)@move>0),
                   goal=norm(desired-target),fish_error=norm(fish-p['planned_fish']),
                   actual_range=norm(fish-target),predicted_range=norm(planned-p['planned_fish']),
                   adjusted=norm(adjusted-target))


def audit(root,network,contact):
    spec,table,events,log = read_trial(root)
    if spec['timing']!=digest(network) or spec['contact']!=digest(contact):
        raise ValueError('Trial mismatch')
    model,meta = restore(network,contact)
    out = {}
    for arm in ('baseline','timing'):
        groups = {key:[] for key in ('all','sphere','loop_sphere','accelerate')}
        for seed,path,shape in spec['tasks']:
            if seed in meta['seeds']:
                raise ValueError('Seed leakage')
            rows,truth,hit,_ = episode(root,seed,shape,arm,table,events,log)
            for decision in decisions(rows[:hit],truth,model):
                if arm=='timing':
                    del decision['adjusted']
                groups['all'].append(decision)
                if not shape:
                    groups['sphere'].append(decision)
                    if path=='loop':
                        groups['loop_sphere'].append(decision)
                if path=='accelerate':
                    groups['accelerate'].append(decision)
        out[arm] = {name:dict(frames=len(group),**{k:float(np.mean([d[k] for d in group]))
                         for k in group[0]}) for name,group in groups.items() if group}
    (root/'lead.json').write_text(json.dumps(out,indent=2))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for name in ('root','network','contact'):
        p.add_argument(name,type=Path)
    audit(**vars(p.parse_args()))
