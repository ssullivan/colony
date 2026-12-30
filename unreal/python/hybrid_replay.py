"""Verify live hybrid decisions and compare outlines on identical eye pairs."""
import argparse
from collections import Counter
import json
from pathlib import Path
from time import perf_counter
import numpy as np
import torch

from binocular import Rig
from boundary import frozen,refine
from boundary_replay import projected_disks
from course_hold import body_hash
from hybrid import METHODS,candidates,validate
from projection import Vision,rectify
from propulsion_report import events,first_touches
from score_coral import labels
from train_hybrid import accurate


def measure(disks,truth):
    delta = disks-truth
    return dict(correct=accurate(disks,truth),radius=float(abs(delta[:,2]).max()),
                center=float(np.linalg.norm(delta[:,:2],axis=1).max()))


def summarize(rows):
    stats = dict(frames=len(rows),choices=dict(Counter(r['method'] for r in rows)))
    if not rows:
        return stats
    for method in ('coarse',*METHODS,'hybrid'):
        v = [r[method] for r in rows]
        stats[method] = dict(correct=sum(s['correct'] for s in v),
                             median_radius=float(np.median([s['radius'] for s in v])),
                             median_center=float(np.median([s['center'] for s in v])))
    fits = [(score,r[method]['correct']) for r in rows for method,score in r['scores'].items()]
    if fits:
        scores,y = np.array(fits).T
        stats['fits'] = len(fits)
        stats['brier'] = float(np.mean((scores-y)**2))
        stats['confidence'] = {}
        for name,mask in [('below_55',scores<.55),('55_to_90',(scores>=.55)&(scores<.9)),
                          ('90_plus',scores>=.9)]:
            if mask.any():
                stats['confidence'][name] = dict(count=int(mask.sum()),
                    predicted=float(scores[mask].mean()),actual=float(y[mask].mean()))
    fallback = [r for r in rows if r['method']=='coarse']
    stats['no_fit'] = sum(not r['scores'] for r in fallback)
    stats['rejected'] = len(fallback)-stats['no_fit']
    stats['rejected_good'] = sum(any(r[m]['correct'] for m in r['scores']) for r in fallback)
    return stats


def replay(checkpoint,root):
    spec = json.loads((root/'experiment.json').read_text())
    if (spec.get('hybrid_world')!=body_hash(checkpoint)
            or not (spec.get('pulse_only') or spec['rotating'])):
        raise ValueError('Need recorded stereo with this hybrid checkpoint')
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    rim = ck['rim_state']
    selector = validate(rim['hybrid'],spec['boundary_world'],rim)
    if (rim['hybrid_hash']!=spec['hybrid_hash'] or spec['vision']!=ck['vision']
            or rim['boundary_hash']!=spec['boundary']):
        raise ValueError('The selector, sensor or boundary network changed')
    meta = rim['boundary']['meta']
    excluded = set(meta['training']+meta['validation']+ck['boundary_training_seeds']+rim['hybrid']['seeds'])
    net = frozen(rim['boundary'])
    cfg = Vision(**spec['vision'])
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,xyz,radii = events(log)
    bearings,touches = labels(root),first_touches(log)
    checked,results = Counter(),[]
    timings = []
    for seed,*_ in spec['tasks']:
        if seed in excluded:
            raise ValueError('Training or calibration seed in replay')
        for arm in ('V','H'):
            trace = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
            frames = np.load(root/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)
            if len(frames)!=len(trace):
                raise ValueError('Eye recording is incomplete')
            for raw,row in zip(frames,trace):
                ack,p = row['ack'],row['prediction']
                if 'coarse_boxes' in p:
                    boxes = np.asarray(p['coarse_boxes'])
                    eyes = rectify(raw,cfg)
                    # Alternate which algorithm runs first. Time only the
                    # refinement stage, with no I/O or image rectification.
                    elapsed = {}
                    for which in ('VH' if len(timings)%2 else 'HV'):
                        start = perf_counter()
                        if which=='H':
                            opts = candidates(net,eyes,boxes)
                            decision = {}
                            chosen = selector.select(opts,decision)
                        else:
                            learned = refine(net,eyes,boxes)
                        elapsed[which] = 1000*(perf_counter()-start)
                    timings.append(elapsed)
                    if arm=='H':
                        if (decision['boundary_method']!=p['boundary_method']
                                or decision['boundary_scores'].keys()!=p['boundary_scores'].keys()):
                            raise ValueError('Live and replayed methods differ')
                        for key,val in decision['boundary_scores'].items():
                            np.testing.assert_allclose(val,p['boundary_scores'][key],atol=1.e-4)
                    live = chosen if arm=='H' else learned
                    if ('boundary' in p)!=(live is not None):
                        raise ValueError('Live and replayed acceptance differ')
                    if live is not None:
                        np.testing.assert_allclose(live[0],p['boundary'],rtol=1.e-5,atol=.001)
                    checked[arm] += 1
                    radius = 42.5 if spec['rotating'] else radii[ack][0]
                    truth = projected_disks(xyz[ack],bearings[ack],radius,row['pose'],rig)
                    if truth is not None:
                        values = {k:measure(opt[0],truth) for k,opt in opts.items()}
                        coarse = measure(boxes,truth)
                        method = decision['boundary_method']
                        results.append(dict(seed=seed,ack=ack,arm=arm,method=method,
                                            scores=decision['boundary_scores'],coarse=coarse,
                                            learned=values.get('learned',coarse),
                                            geometric=values.get('geometric',coarse),
                                            hybrid=values.get(method,coarse)))
                if ack in touches:
                    break
    cost = {}
    if len(timings)>16:
        for arm in ('V','H'):
            latency = [v[arm] for v in timings[16:]]
            cost[arm] = dict(median_ms=float(np.median(latency)),p95_ms=float(np.percentile(latency,95)))
    return dict(checked=dict(checked),summary=summarize(results),refinement=cost,frames=results)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    args = p.parse_args()
    torch.set_num_threads(1)
    for folder in args.roots:
        data = replay(args.checkpoint,folder)
        (folder/'hybrid_replay.json').write_text(json.dumps(data,indent=2,allow_nan=False))
        print(folder,data['checked'],data['summary'],flush=True)
