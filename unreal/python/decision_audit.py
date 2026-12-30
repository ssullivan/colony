"""Offline diagnosis and replay checks. Simulator labels never enter a policy."""
import argparse
from collections import Counter
import json
from pathlib import Path
from types import SimpleNamespace as NS

import numpy as np

from contact_feedback import FeedbackAim,LoggedAim
from contact_review import axes,bearing,pose_log,trial_audit
from propulsion_report import events
from rotation_report import error_deg
from surface_aim import DT,unit,extrapolate


def phase_error(estimate,truth,ring):
    if estimate is None or truth is None:
        return None
    if not ring:
        return error_deg(unit(np.asarray(estimate)),np.asarray(truth))
    y,z = estimate[1:]
    u,v = truth[1:]
    if np.hypot(y,z)<1.e-8 or np.hypot(u,v)<1.e-8:
        return None
    return float(np.degrees(np.arctan2(z*u-y*v,y*u+z*v)))


def expand(audit,trial,rows,state,frames):
    """Keep times, headings and vectors in the same IMU axes. Mark errors
    are estimate minus truth, positive from +Y toward +Z for a ring."""
    ring = trial['shape']==193
    final = audit.get('mark')
    for snap in audit['snapshots'].values():
        j = round(snap['exposure_s']/DT)
        x = rows[j]
        p = x['prediction']
        f = p.get('feedback',{})
        t = p.get('feedback_input',{})
        a = p.get('sector_guidance',{})
        pred = a.get('mark',p.get('predicted_mark'))
        w = a.get('omega',p.get('patch_omega'))
        if pred is None or w is None:
            pred = None
        def forecast(seconds):
            if pred is not None and seconds is not None:
                return extrapolate(np.asarray(pred),np.asarray(w),seconds).tolist()
        eta = t.get('eta')
        if eta is None and p.get('deadline') is not None:
            eta = max(0.,(p['deadline']-j)*DT)
        planned = forecast(eta)
        used = forecast(f.get('remaining_s',eta))
        observed = None
        if final is not None:
            observed = forecast(audit['impact_s']-snap['exposure_s'])
        point = f.get('contact_m')
        if point is None and t.get('entry') is not None:
            radius = t['radius']
            point = (radius*np.asarray(t['entry'])).tolist()
            if t['ring']:
                point = [-.22*radius,*list(.78*radius*unit(np.array(point[1:])))]
        contact = audit.get('impact_vector_m')
        if contact is not None and point is not None:
            snap['contact_error_cm'] = 100*float(np.linalg.norm(np.subtract(point,contact)))
        k = x['ack']
        h = min(len(rows)-1,j+10)
        if h>j and 'turn_yz' in f:
            forward = np.array(t['forward'])
            yz = forward[1:]+f['turn_yz']
            expected = unit(np.r_[np.sign(forward[0])*np.sqrt(max(0.,1.-yz@yz)),yz])
            later = axes(frames[rows[h]['ack']][1:])[0]
            snap.update(predicted_heading=expected.tolist(),measured_heading=later.tolist(),
                        heading_span_s=(h-j)*DT,heading_error_deg=error_deg(expected,later))
        snap.update(paint_now_deg=phase_error(pred,state[k][:3],ring),
                    paint_planned_deg=phase_error(planned,final,ring),
                    paint_guidance_deg=phase_error(used,final,ring),
                    paint_callback_deg=phase_error(observed,final,ring),
                    planned_paint=planned,projected_paint=observed,
                    contact_direction_deg=phase_error(point,contact,ring),
                    expected_contact_m=point,measured_contact_m=contact,
                    adjustment_m=f.get('adjust_m'),sector=a,
                    decision=p.get('decision'))
    return audit


def launch_index(rows):
    return next((i for i,x in enumerate(rows) if
                 x['prediction'].get('feedback_input',{}).get('phase')=='launch'),None)


def prefix(root,seed,old,new):
    """Images and proprioception include the first launch exposure. The
    action on that exposure is already allowed to differ."""
    i,j = launch_index(old),launch_index(new)
    if i!=j:
        raise ValueError(f'{seed} different commitments {i}, {j}')
    n = min(len(old),len(new)) if i is None else i+1
    errors = {}
    for name in ('sensors','pose','action','fin'):
        upto = n if name in ('sensors','pose') else (i if i is not None else n)
        errors[name] = sum(a[name]!=b[name] for a,b in zip(old[:upto],new[:upto]))
    eyes = [np.load(root/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)[:n]
            for arm in 'CN']
    if any(len(a)!=n for a in eyes):
        raise ValueError('Truncated binocular history')
    errors['eye_bytes'] = int(np.count_nonzero(eyes[0]!=eyes[1]))
    errors['launch'] = int(i is not None and
                           old[i]['prediction']['feedback_input']!=new[i]['prediction']['feedback_input'])
    return dict(seed=seed,tick=i,errors=errors,matched=not any(errors.values()))


def verify_output(spec,rows,arm):
    """Recompute the steering interface on stored causal records."""
    args = spec['rotation_ticks'],spec['rotation_timing']
    helper = LoggedAim(*args) if arm=='C' else FeedbackAim(*args,spec['steering_model'])
    count = 0
    for j,row in enumerate(rows):
        p = row['prediction']
        t = p.get('feedback_input',{})
        if t.get('phase')!='launch':
            continue
        prev = rows[j-1] if j else dict(action=[0.],fin=0.)
        envelope = NS(commands=[prev['action'][0]],pending=[prev['fin']])
        passage = NS(pilot=NS(envelope=envelope),crossing=('launch',np.zeros(3)))
        obj = NS(meta={},goal=t['goal'])
        odom = NS(x=np.asarray(t['position']),R=np.eye(3))
        helper.feedback(obj,odom,passage,t)
        np.testing.assert_allclose(obj.goal,p['meeting_point'],rtol=0,atol=1.e-7)
        if arm=='N':
            for name,y in obj.meta['feedback'].items():
                if name!='ms':
                    np.testing.assert_allclose(y,p['feedback'][name],rtol=0,atol=1.e-7)
        elif 'feedback' in p:
            raise ValueError('Disabled feedback changed a command')
        count += 1
    return count


def audit_panel(root):
    spec = json.loads((root/'experiment.json').read_text())
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    state,patch,xyz,_ = events(log)
    frames,hits = pose_log(log)
    data = json.loads((root/'rotation_report.json').read_text())
    audits,checks,counts = [],[],Counter()
    index = {(x['seed'],x['arm']):x for x in data['trials']}
    for seed,*_ in spec['tasks']:
        pair = {}
        for arm in spec['arms']:
            t = index[seed,arm]
            rows = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
            k = rows[-1]['ack']
            if bool(t['touched'])!=(k in hits) or int(patch[k][0] if k in patch else 0)!=t['marked']:
                raise ValueError('First touch mismatch')
            if arm in 'CN':
                pair[arm] = rows
                counts[arm] += verify_output(spec,rows,arm)
            item = trial_audit(t,rows,xyz,state,patch,frames,hits)
            audits.append(expand(item,t,rows,state,frames))
        if set(pair)==set('CN'):
            checks.append(prefix(root,seed,pair['C'],pair['N']))
    coverage = {}
    for arm in spec['arms']:
        snaps = [s for x in audits if x['arm']==arm for s in x['snapshots'].values()]
        coverage[arm] = dict(total=len(snaps),**{k:sum(s.get(k) is not None for s in snaps)
            for k in ('paint_now_deg','paint_callback_deg','contact_error_cm','heading_error_deg')})
    return dict(audits=audits,checks=checks,replayed=counts,coverage=coverage)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    folder = cli.parse_args().root
    result = audit_panel(folder)
    (folder/'decision_audit.json').write_text(json.dumps(result,allow_nan=False))
    print('Replayed',result['replayed'],'Coverage',result['coverage'])
    print('Prefix differences',[v for v in result['checks'] if not v['matched']])
