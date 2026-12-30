"""Offline geometric validation on assigned actions and on actual selections."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import numpy as np
import torch

from advantage_panel import digest
from delay_report import report
from resweep import compare,verify
from resweep_replay import rebuild
from rotation_report import error_deg
from propulsion_report import events
from surface_aim import extrapolate
from surge import restore
from train_resweep import index
from window_audit import rows,observe
from window_model import finalists


def orientation(seq,target,states,corrected,source=None):
    """Diagnostic only. Keep the predicted angular velocity, substitute the
    recorded first-touch time, then examine the residual orientation error."""
    j = target['decision']
    row = seq[j]
    p = row['prediction']
    now = states[row['ack']][:3]
    n,w = np.asarray(p['predicted_mark']),np.asarray(p['patch_omega'])
    truth = target['actual_mark']
    seconds = target['actual_eta']
    exact = extrapolate(n,w,seconds)
    out = dict(initial=error_deg(n,now),exact_time=error_deg(exact,truth),
               lead_s=seconds,age_s=p['patch_age_s'],rate_dps=float(np.degrees(np.linalg.norm(w))))
    # The baseline controller also ran its steering tracker on this same
    # pre-intervention exposure. It never selected these actions.
    if source is not None and target['ring']:
        baseline = source[j]['prediction']
        if (baseline.get('predicted_mark')!=p['predicted_mark'] or
                baseline.get('patch_omega')!=p['patch_omega']):
            raise ValueError('Different paint before decision')
        alt = baseline.get('sector_guidance')
        if alt and alt['mark'] is not None:
            other = extrapolate(np.asarray(alt['mark']),np.asarray(alt['omega']),seconds)
            projected = extrapolate(np.asarray(alt['mark']),np.asarray(alt['omega']),corrected['eta'])
            radial = np.array([0.,*corrected['point'][1:]])
            radial /= np.linalg.norm(radial)
            observed = np.array([0.,*target['measured'][1:]])
            observed /= np.linalg.norm(observed)
            gap = error_deg(projected,radial)
            out.update(sector_source=alt['source'],sector_exact_time=error_deg(other,truth),
                       sector_forecast=error_deg(projected,truth),
                       sector_gap_error=abs(gap-target['error']),
                       hull_azimuth=error_deg(radial,observed),
                       known_paint_gap_error=abs(error_deg(radial,truth)-target['error']),
                       known_hull_gap_error=abs(error_deg(observed,projected)-target['error']),
                       sector_initial=error_deg(np.asarray(alt['mark']),now),
                       timing_only=error_deg(exact,np.asarray(corrected['paint'])),
                       sector_timing_only=error_deg(other,projected))
    return out


def discrepancy(o,target,seq,states,source=None):
    """Compare both predictions with the SAME measured contact."""
    q = o['resweep']
    result = dict(seed=target['seed'],drive=o['drive'],delay=o['delay'],
                  touched=target['touched'],hit=target['hit'],path=target['path'],
                  valid=q['feasible'],miss=q['point'] is None,early=q['early'])
    if not target['touched'] or q['point'] is None:
        return result
    result['orientation'] = orientation(seq,target,states,q,source)
    def errors(p):
        return [1000*abs(p['eta']-target['actual_eta']),
                100*np.linalg.norm(np.subtract(target['measured'],p['point'])),
                error_deg(np.asarray(p['paint']),target['actual_mark']),
                abs(np.degrees(p['gap'])-target['error'])]
    result['errors'] = np.stack([errors(o),errors(q)]).tolist()
    return result


def summarize(records):
    def metric(group):
        shared = [r['errors'] for r in group if 'errors' in r]
        metrics = ('eta_ms','point_cm','phase_deg','gap_deg')
        phases = [r['orientation'] for r in group if 'orientation' in r]
        means = {k:float(np.mean([r[k] for r in phases if k in r]))
                 for k in ('initial','exact_time','sector_exact_time','lead_s','age_s','rate_dps',
                           'sector_initial','sector_forecast','sector_gap_error','timing_only','sector_timing_only',
                           'hull_azimuth','known_paint_gap_error','known_hull_gap_error')
                 if any(k in r for r in phases)}
        means['with_alternative'] = sum('sector_source' in r for r in phases)
        means['sector_used'] = sum(r.get('sector_source')=='sector' for r in phases)
        means['large_initial'] = sum(r['initial']>90 for r in phases)
        means['large_exact_time'] = sum(r['exact_time']>90 for r in phases)
        return dict(orientation=means,n=len(group),paired=len(shared),contacts=sum(r['touched'] for r in group),
                    hits=sum(r['hit'] for r in group),unsafe=sum(not r['valid'] for r in group),
                    misses=sum(r['miss'] for r in group),early=sum(r['early'] for r in group),
                    mae=dict(zip(metrics,np.mean(shared,0).T.tolist())) if shared else {})
    return dict(all=metric(records),wait=metric([r for r in records if r['drive']==2]),
                glide=metric([r for r in records if r['drive']==4]),
                vertical=metric([r for r in records if r['path']=='spinRingV']),pairs=records)


def validation(data,roots,body,surge,model):
    cases = data['cases']
    runs = index(roots,body,surge,model['parent'])
    if (len(cases)!=24 or set(runs)!={c['seed'] for c in cases} or
            set(model['blocks']).intersection(c['block'] for c in cases) or
            any(c['path']!='spinRingV' for c in cases) or
            any(spec['decision_manifest']!=data['manifest'] for _,spec in runs.values())):
        raise ValueError('Expected separate matched vertical torus panel')
    policy = restore(surge,torch.load(body,map_location='cpu',weights_only=True)['body'])
    targets = {(r['seed'],r['arm']):r for folder in roots for r in observe(folder)[1]}
    states = {}
    for folder,spec in runs.values():
        if folder not in states:
            log = folder/f"worker-{spec['slot']}.log"
            states[folder] = events(log.read_text(errors='replace'))[0]
    results = []
    for c in cases:
        event = deepcopy(c['event'])
        if not event:
            continue
        root,spec = runs[c['seed']]
        source = rows(root,c['seed'],'A')
        cache,e = rebuild(source,event,policy,spec['rotation_timing'],spec['rotation_ticks'])
        compare(event,model,cache,e)
        if event['motor_state']!=c['event']['motor_state']:
            raise ValueError('Different propulsion inputs')
        for i in finalists(event['options'])[1:]:
            o = event['options'][i]
            target = targets[c['seed'],'W' if o['drive']==2 else 'F']
            if (target['delay']!=o['delay'] or target['decision']!=event['tick'] or
                    target['option']['lane']!=o['lane'] or target['option']['deadline']!=o['deadline']):
                raise ValueError('Different trial action')
            results.append(discrepancy(o,target,rows(root,c['seed'],target['arm']),states[root],source))
    return summarize(results)


def live(args,bundle):
    result = report(args.live,args.manifest,bundle,args.body,args.surge)
    results = []
    spec,samples,_ = observe(args.live)
    states = events((args.live/f"worker-{spec['slot']}.log").read_text(errors='replace'))[0]
    for r in samples:
        if r['arm']=='Y' and r.get('delay'):
            results.append(discrepancy(r['option'],r,rows(args.live,r['seed'],'Y'),states,
                                       rows(args.live,r['seed'],'K')))
    result['corrections'] = summarize(results)
    result['changed'] = [c['seed'] for c in result['cases']
                         if any(c['Y'][k]!=c['Z'][k] for k in ('drive','delay'))]
    return result


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    for k in ('manifest','bundle','body','surge'):
        cli.add_argument(k,type=Path)
    cli.add_argument('--check',type=Path)
    cli.add_argument('--roots',nargs='+',type=Path)
    cli.add_argument('--live',type=Path)
    args = cli.parse_args()
    torch.set_num_threads(1)
    models = json.loads(args.bundle.read_text())
    verify(models['Z'],models['Y'])
    if digest(args.manifest)!=models['Y']['manifest']:
        raise ValueError('Incorrect panel')
    if args.check:
        check = validation(json.loads(args.check.read_text()),args.roots,args.body,args.surge,models['Y'])
        print(check['all'],check['wait'],check['glide'])
        (args.bundle.parent/'geometry.json').write_text(json.dumps(check,indent=2,allow_nan=False))
    if args.live:
        outcome = live(args,models)
        print('Changed',outcome['changed'],outcome['corrections']['all'])
        (args.live/'resweep_report.json').write_text(json.dumps(outcome,indent=2,allow_nan=False))
