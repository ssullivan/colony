"""Evaluate torus forecasts on stored stereo without altering motor commands."""
import argparse
from collections import Counter
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch

from binocular import Rig
from decision_audit import phase_error
from odometry import rotate
from projection import Vision,rectify
from propulsion_report import events
from contact_review import pose_log
from sector_tracker import candidates,SectorTracker,guidance
from surface_aim import DT,extrapolate


def project(p,dt):
    if p.get('mark') is None or p.get('omega') is None:
        return None
    return extrapolate(np.asarray(p['mark']),np.asarray(p['omega']),dt)


def forecasts(rows,images,cfg):
    """Causal stereo and IMU reconstruction, independent of the worker log."""
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    odom = SimpleNamespace(rig=rig,R=np.eye(3))
    previous = None
    active = False
    tracker = SectorTracker()
    for j,row in enumerate(rows):
        g = np.asarray(row['sensors'][5:8])
        if previous is not None:
            odom.R = odom.R@rotate(.5*DT*(previous+g))
        previous = g
        odom.pose = row['pose']
        p = row['prediction']
        t = p.get('feedback_input',{})
        ring = t.get('ring',p.get('ring_vote',active))
        if active!=ring:
            tracker = SectorTracker()
        active = ring
        boxes = p.get('recovered_rim',p.get('boundary'))
        peaks = []
        if ring and boxes is not None and j%2==0:
            peaks = candidates(rectify(images[j],cfg),boxes,odom)
            tracker.add(j,peaks)
        base = dict(mark=p.get('predicted_mark'),omega=p.get('patch_omega'),
                    sigma=p.get('patch_sigma'),source='original')
        span = p.get('feedback',{}).get('remaining_s',t.get('eta',1.))
        alt = guidance(dict(base,tick=j),tracker,span) if active else base
        yield j,base,alt,bool(peaks)


def summarize(rows):
    def one(k):
        values = [abs(x[k]) for x in rows if x[k] is not None]
        return dict(available=len(values),mae=float(np.mean(values)) if values else None,
                    wrong_side=sum(v>90. for v in values),
                    confident_wrong=sum(x[k] is not None and abs(x[k])>90.
                        and x[k+'_sigma'] is not None and x[k+'_sigma']<.2 for x in rows))
    pairs = [x for x in rows if x['old'] is not None and x['new'] is not None]
    return dict(total=len(rows),old=one('old'),new=one('new'),pairs=len(pairs),
                rescued=sum(abs(r['old'])>180/7>=abs(r['new']) for r in pairs),
                spoiled=sum(abs(r['new'])>180/7>=abs(r['old']) for r in pairs),
                source=Counter(r['source'] for r in rows))


def evaluate(root,arm):
    spec = json.loads((root/'experiment.json').read_text())
    cfg = Vision(**spec['vision'])
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    truth,paint,_,_ = events(log)
    frames,hits = pose_log(log)
    results = []
    gaps = []
    for seed,path,shape,*_ in spec['tasks']:
        if shape!=193:
            continue
        file = root/f'{seed}-{arm}.json'
        rows = json.loads(file.read_text())['diagnostic']
        images = np.load(file.with_suffix('.npy'),mmap_mode='r',allow_pickle=False)
        end = rows[-1]['ack']
        launch = False
        last_peak = None
        pending = {}
        for j,base,alt,fix in forecasts(rows,images,cfg):
            p = rows[j]['prediction']
            if fix:
                if last_peak is not None and j-last_peak>=10:
                    gaps.append(dict(seed=seed,tick=j,old=None,new=None))
                    pending = {k:gaps[-1] for k in ('old','new')}
                last_peak = j
            for k,v in (('old',base),('new',alt)):
                if k in pending:
                    err = phase_error(project(v,0.),truth[rows[j]['ack']][:3],True)
                    if err is not None and abs(err)<=180/7:
                        rec = pending.pop(k)
                        rec[k] = (j-rec['tick'])*DT
            horizons = [(str(h),h*DT,truth[rows[j+h]['ack']][:3]) for h in (0,10,20,40)
                        if j+h<len(rows)]
            if not launch and p.get('surface_state')=='launch':
                launch = True
                if end in hits:
                    horizons.append(('launch',hits[end][0]-frames[rows[j]['ack']][0],paint[end][4:]))
            for label,dt,target in horizons:
                old = phase_error(project(base,dt),target,True)
                new = phase_error(project(alt,dt),target,True)
                results.append(dict(seed=seed,tick=j,horizon=label,source=alt['source'],
                                    old=old,new=new,old_sigma=base['sigma'],new_sigma=alt['sigma']))
    return results,gaps


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('output',type=Path)
    cli.add_argument('folders',type=Path,nargs='+')
    cli.add_argument('--arm',default='N')
    args = cli.parse_args()
    torch.set_num_threads(1)
    rows,gaps = [],[]
    for folder in args.folders:
        r,g = evaluate(folder,args.arm)
        rows.extend(r)
        gaps.extend(g)
    metrics = {h:summarize([r for r in rows if r['horizon']==h]) for h in ('0','10','20','40','launch')}
    args.output.write_text(json.dumps(dict(metrics=metrics,rows=rows,gaps=gaps),allow_nan=False))
    print(metrics['launch'])
    print(metrics['20'])
