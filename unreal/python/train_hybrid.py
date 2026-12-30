"""Fit confidence on historical stereo proposals. No worker labels at inference."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch

from binocular import Rig
from boundary import frozen
from boundary_replay import projected_disks
from course_hold import body_hash
from hybrid import VERSION,FEATURES,Selector,candidates
from projection import Vision,rectify
from propulsion_report import events,first_touches
from score_coral import labels


def accurate(disks,truth):
    delta = disks-truth
    return bool(max(abs(delta[:,2]))<=3. and max(np.linalg.norm(delta[:,:2],axis=1))<=3.)


def records(root,rim,parent,net,excluded,used):
    spec = json.loads((root/'experiment.json').read_text())
    if (spec.get('boundary_world')!=parent or spec.get('boundary')!=rim['boundary_hash']
            or spec['vision']!=rim['boundary']['meta']['vision']
            or not (spec.get('pulse_only') or spec['rotating']) or 'hybrid_world' in spec):
        raise ValueError('Use full-resolution stereo recordings from the parent fish')
    cfg = Vision(**spec['vision'])
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,xyz,radii = events(log)
    bearings,touches = labels(root),first_touches(log)
    for seed,*_ in spec['tasks']:
        if seed in used or seed in excluded:
            raise ValueError('Repeated or previously trained seed')
        used.add(seed)
        trace = json.loads((root/f'{seed}-V.json').read_text())['diagnostic']
        frames = np.load(root/f'{seed}-V.npy',mmap_mode='r',allow_pickle=False)
        if len(frames)!=len(trace):
            raise ValueError('Incomplete recording')
        for raw,row in zip(frames,trace):
            ack,p = row['ack'],row['prediction']
            if 'coarse_boxes' in p:
                size = 42.5 if spec['rotating'] else radii[ack][0]
                truth = projected_disks(xyz[ack],bearings[ack],size,row['pose'],rig)
                if truth is not None:
                    options = candidates(net,rectify(raw,cfg),p['coarse_boxes'])
                    for name,(disks,x) in options.items():
                        yield seed,name,x,accurate(disks,truth)
            if ack in touches:
                break


def reefs(root,rim,net,excluded,used):
    # Older reef runs already logged the unrefined top candidates per eye.
    vision = json.loads((root/'vision.json').read_text())
    if vision!=rim['boundary']['meta']['vision']:
        raise ValueError('Incompatible archived eye calibration')
    cfg = Vision(**vision)
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    log = next(root.glob('worker-*.log')).read_text(errors='replace')
    _,_,_,radii = events(log)
    bearings,touches = labels(root),first_touches(log)
    files = sorted(root.glob('gaze-*-learned.npy')) or sorted(root.glob('gaze-*-directional.npy'))
    if not files:
        raise ValueError('Need archived stereo recordings')
    for file in files:
        data = json.loads(file.with_suffix('.json').read_text())
        seed = data['seed']
        if seed in used or seed in excluded:
            raise ValueError('Repeated or previously trained seed')
        used.add(seed)
        frames = np.load(file,mmap_mode='r',allow_pickle=False)
        if len(frames)!=len(data['diagnostic']):
            raise ValueError('Incomplete reef recording')
        for raw,row in zip(frames,data['diagnostic']):
            ack = row['ack']
            if ack in touches:
                break
            if 'peaks' not in row['prediction']:
                continue
            pair = np.asarray(row['prediction']['peaks'])[:,0]
            if min(pair[:,3])<.18:
                continue
            # Only scalar range enters the offline projection. Bearing comes
            # from the same per-exposure label used to train the rim network.
            xyz = np.array([0.,0.,0.,row['distance']*100.,0.,0.])
            truth = projected_disks(xyz,bearings[ack],radii.get(ack,[42.5])[0],row['pose'],rig)
            if truth is not None:
                for name,(disks,x) in candidates(net,rectify(raw,cfg),pair).items():
                    yield seed,name,x,accurate(disks,truth)


def fit(rows):
    # L2-regularized logistic model. One common score for both stereo methods.
    x = np.stack([r[2] for r in rows])
    y = np.asarray([r[3] for r in rows],float)
    if not 0<y.sum()<len(y):
        raise ValueError('Need successful and failed examples')
    center,scale = x.mean(0),np.maximum(x.std(0),.01)
    a = np.column_stack((np.ones(len(x)),np.clip((x-center)/scale,-4.,4.)))
    w = np.zeros(a.shape[1])
    penalty = np.diag([0.]+[4.]*x.shape[1])
    for _ in range(25):
        p = 1./(1.+np.exp(-np.clip(a@w,-30.,30.)))
        step = np.linalg.solve((a.T*(p*(1.-p)))@a+penalty,a.T@(p-y)+penalty@w)
        w -= step
        if np.linalg.norm(step)<1.e-8:
            break
    return dict(version=VERSION,features=list(FEATURES),threshold=.55,
                center=center.tolist(),scale=scale.tolist(),bias=float(w[0]),coef=w[1:].tolist())


def train(out,checkpoint,roots):
    if out.exists():
        raise ValueError('Use a new calibration file')
    torch.set_num_threads(1)
    state = torch.load(checkpoint,map_location='cpu',weights_only=True)
    rim = state['rim_state']
    net = frozen(rim['boundary'])
    meta = rim['boundary']['meta']
    excluded = set(meta['training']+meta['validation']+state['boundary_training_seeds'])
    parent = body_hash(checkpoint)
    rows,used = [],set()
    for root in roots:
        if (root/'experiment.json').exists():
            rows.extend(records(root,rim,parent,net,excluded,used))
        else:
            rows.extend(reefs(root,rim,net,excluded,used))
        print(root,len(rows),'cumulative fits',flush=True)
    if {r[1] for r in rows}!={'learned','geometric'}:
        raise ValueError('Need valid examples from both detectors')
    # Withhold whole swims, never adjacent frames of the same approach.
    checked = []
    for seed in sorted(used):
        holdout = [r for r in rows if r[0]==seed]
        if not holdout:
            continue
        model = Selector(fit([r for r in rows if r[0]!=seed]))
        checked.extend((model.confidence(x),ok) for _,_,x,ok in holdout)
    scores,y = np.array(checked).T
    data = fit(rows)
    data.update(parent=parent,boundary=rim['boundary_hash'],vision=meta['vision'],seeds=sorted(used),
                roots=[r.name for r in roots],examples=len(rows),success=int(y.sum()),
                held_out_brier=float(np.mean((scores-y)**2)),
                constant_brier=float(y.var()),methods={m:sum(r[1]==m for r in rows) for m in ('learned','geometric')})
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(data,indent=2,allow_nan=False))
    print(data['methods'],data['success'],data['held_out_brier'],data['constant_brier'])


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    train(**vars(p.parse_args()))
