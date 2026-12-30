"""Offline impact reconstruction. Never pass worker labels to the planner."""
import argparse
from collections import Counter,defaultdict
import json
from pathlib import Path

import numpy as np

from contact_study import FACTORS,DT,sweep
from control_budget import CONTROL_BUDGET_MS
from moving_contact import CenterMotion
from propulsion_report import events
from rotation_report import error_deg,report
from surface_aim import unit,extrapolate


def pose_log(text):
    frames,hits = {},{}
    ack = None
    for line in text.splitlines():
        if 'CORAL_SCORE ' in line:
            ack = int(line.split('CORAL_SCORE ')[1].split()[0])
        if 'PATCH_FRAME ' in line:
            k,*v = line.split('PATCH_FRAME ')[1].split()
            frames[int(k)] = np.asarray(v,float)
        if 'PATCH_POSE ' in line:
            hits.setdefault(ack,np.asarray(line.split('PATCH_POSE ')[1].split(),float))
    return frames,hits


def axes(q):
    x,y,z,w = q
    return np.array([1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)]),np.array([
        2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)])


def bearing(v,ring):
    return unit(np.array([0.,*v[1:]]) if ring else v)


def proximity(event,ring,impact):
    """Independent dense nearest-surface check at the measured callback pose.

    The physics solver can report contact while the ideal analytic surfaces
    still have a small positive separation. Never change the live score.
    """
    f,u = axes(event[7:])
    rotation = np.array([f,np.cross(u,f),u])
    center = (event[4:7]-event[1:4])*.01
    if ring:
        phi = np.arange(1024)*np.pi/512
        curve = .3315*np.stack([0*phi,np.cos(phi),np.sin(phi)],axis=1)
    else:
        curve = np.zeros((1,3))
    half = np.array([.14,.036,.045])
    hull = center+np.clip((curve-center)@rotation.T,-half,half)@rotation
    distance = np.linalg.norm(hull-curve,axis=1)
    i = int(distance.argmin())
    gap = distance[i]-(.0935 if ring else .425)
    return dict(hull_gap_mm=float(1000*gap),hull_point_error_mm=float(1000*np.linalg.norm(hull[i]-impact)),
                hull_angle_deg=error_deg(bearing(hull[i],ring),bearing(impact,ring)),
                nose_angle_deg=error_deg(bearing(center+.14*f,ring),bearing(impact,ring)))


def sector_evidence(rows,images,vision,trial):
    """Offline only. Test a competing 180-degree phase against fresh stereo.
    Re-evaluate available outlines independently of the memory acceptance gate.
    Neither hypothesis gets any simulator measurements.
    """
    from types import SimpleNamespace
    from binocular import Rig
    from moving_contact import painted_sector
    from odometry import rotate
    from projection import rectify
    launch = trial['schedule'].get('commit_s')
    if launch is None:
        return None
    begin = round(launch/DT)
    initial = rows[begin]['prediction']
    if 'predicted_mark' not in initial:
        return None
    n,w = np.asarray(initial['predicted_mark']),np.asarray(initial['patch_omega'])
    odom = SimpleNamespace(rig=Rig(vision.fov,vision.baseline_cm/100.,vision.toe),R=np.eye(3))
    last = None
    votes = []
    for j,row in enumerate(rows):
        g = np.array(row['sensors'][5:8])
        if last is not None:
            odom.R = odom.R@rotate(.5*DT*(last+g))
        last = g
        p = row['prediction']
        boxes = p.get('recovered_rim',p.get('boundary'))
        if j<=begin or boxes is None:
            continue
        odom.pose = row['pose']
        pair = painted_sector(rectify(images[j],vision),boxes,odom)
        if pair is None or pair[1]<.84:
            continue
        dot = float(pair[0]@extrapolate(n,w,DT*(j-begin)))
        if abs(dot)>.8:
            votes.append((j,dot))
    opposite = sum(d<0 for _,d in votes)
    # Report ambiguous evidence separately, including collisions where no
    # accepted binocular measurements were available after launch.
    favored = None
    if len(votes)>=3:
        if opposite/len(votes)>=.75:
            favored = 'opposite'
        elif opposite/len(votes)<=.25:
            favored = 'original'
    return dict(original=len(votes)-opposite,opposite=opposite,favored=favored)


def geometry(rows,xyz,frames,event,normal,ring):
    """Replay the measured final approach. No counterfactual motor commands."""
    path = []
    for row in rows[-20:]:
        k = row['ack']
        forward,up = axes(frames[k][1:])
        path.append([*((xyz[k][:3]-xyz[k][3:])*.01),*forward])
    forward,up = axes(event[7:])
    path.append([*((event[4:7]-event[1:4])*.01),*forward])
    path = np.array(path)
    nose = path[:,:3]+.14*path[:,3:]
    gap = np.hypot(nose[:,0],np.linalg.norm(nose[:,1:],axis=1)-(.3315 if ring else 0.))
    ix = np.flatnonzero(gap<=(.0935 if ring else .425))
    result = sweep(path,up,.425,ring)
    return dict(point_deg=error_deg(bearing(nose[ix[0]],ring),normal) if len(ix) else None,
                swept_deg=error_deg(bearing(result[1:],ring),normal) if result[0]>=0 else None,
                final_point_gap_cm=float(100*(gap[-1]-(.0935 if ring else .425))))


def trial_audit(trial,rows,xyz,state,patch,frames,hits):
    ring = trial['shape']==193
    k = rows[-1]['ack']
    event = hits.get(k)
    start = rows[0]['ack']
    result = dict(seed=trial['seed'],arm=trial['arm'],ticks=len(rows),snapshots={})
    end = len(rows)
    if trial['touched']:
        delta,mark = patch[k][1:4]*.01,patch[k][4:]
        actual = bearing(delta,ring)
        facing = unit(xyz[k][:3]-xyz[k][3:])
        center = xyz[k][3:]*.01
        t = trial['first_s']
        if event is not None:
            center = event[1:4]*.01
            t = float(event[0]-frames[start][0])
            if not -.002<=event[0]-frames[k][0]<=DT+.002:
                raise ValueError('Contact outside the corresponding action interval')
            result.update(impact_body_m=(event[4:7]*.01).tolist(),impact_quat=event[7:].tolist(),
                          geometry=geometry(rows,xyz,frames,event,actual,ring),
                          proximity=proximity(event,ring,delta))
        result.update(impact=actual.tolist(),mark=mark.tolist(),impact_center_m=center.tolist(),
                      exact_pose=event is not None,impact_s=t,impact_vector_m=delta.tolist(),
                      paint_from_facing_deg=error_deg(facing,mark) if not ring else None,
                      impact_from_facing_deg=error_deg(facing,actual) if not ring else None)
    else:
        end = int(np.argmin([np.linalg.norm(xyz[r['ack']][:3]-xyz[r['ack']][3:]) for r in rows]))
        t = end*DT
    moments = {str(lead):max(0,end-round(lead/DT)) for lead in (1.,.5,.2)}
    launch = trial['schedule'].get('commit_s')
    if launch is not None:
        moments['commit'] = round(launch/DT)
    changes,decisions = [],Counter()
    path = CenterMotion()
    centers = 0
    selected = None
    prev = None
    # Refit the original center trajectory from recorded sensor estimates.
    for j,row in enumerate(rows):
        p = row['prediction']
        reason = p.get('holding_reason',p.get('release_reason',p.get('release_revision')))
        if reason:
            decisions[reason] += 1
        if 'observation' in p and (p.get('shape_in_frame') or centers<6):
            path.add(j,p['observation'])
            centers += 1
        if 'impact_normal' in p and p.get('launch') is not None:
            selected = (p['impact_normal'],p['forecast_normal'])
        if p.get('launch') is None:
            selected = None
        if p.get('surface_state')=='launch':
            direction = unit(np.subtract(p['meeting_point'],row['position']))
            if prev is not None and error_deg(prev,direction)>=3.:
                changes.append(j*DT)
            prev = direction
        if j not in moments.values():
            continue
        ack = row['ack']
        body = xyz[ack][:3]*.01
        obs = dict(ack=ack,exposure_s=j*DT,estimated_body_m=row['position'],actual_body_m=body.tolist(),
                   actual_center_m=(xyz[ack][3:]*.01).tolist(),measured_mark=state[ack][:3].tolist(),
                   estimated_center_m=p.get('mark_center'),estimated_mark=p.get('predicted_mark'),
                   goal_m=p.get('meeting_point'),uncertainty_rad=p.get('patch_sigma'),
                   control_ms=row['control_ms'],response_ms=row['capability']['delay_ms'],
                   command=row['action'],selected_impact=selected[0] if selected else None)
        if ack in frames:
            obs.update(body_quat=frames[ack][1:].tolist(),world_s=float(frames[ack][0]))
        if row.get('command_clock') is not None:
            obs['issue_after_receipt_ms'] = 1000*(row['command_clock']-row['observation_clock'])
        if trial['touched'] and path.coeff is not None:
            dt = t-j*DT
            origin = body-np.asarray(row['position'])
            estimate = path.at(j,dt)+origin
            obs['center_forecast_error_cm'] = float(np.linalg.norm(estimate-center)*100)
            if 'predicted_mark' in p:
                predicted = extrapolate(np.array(p['predicted_mark']),np.array(p['patch_omega']),dt)
                obs['phase_error_at_impact_deg'] = error_deg(predicted,mark)
                obs['mark_at_impact'] = predicted.tolist()
                if selected is not None:
                    # One substitution per angle. Hold all other forecast
                    # quantities fixed. These angles are not additive.
                    entry,forecast = map(np.array,selected)
                    planned_dt = (p['deadline']-j)*DT
                    bias = path.at(j,planned_dt)+origin-center
                    radius = .3315 if ring else .425
                    obs['fixed_path_deg'] = dict(
                        planned=error_deg(entry,forecast),
                        measured_mark=error_deg(entry,mark),
                        measured_time=error_deg(entry,predicted),
                        measured_center=error_deg(bearing(radius*entry+bias,ring),forecast),
                        measured_entry=error_deg(actual,forecast),
                        entry_error=error_deg(entry,actual))
        for name,at in moments.items():
            if j==at:
                result['snapshots'][name] = obs
    result.update(reasons=decisions,last_course_change_s=changes[-1] if changes else None)
    return result

def timing(rows):
    costs = np.array([r['control_ms'] for r in rows])
    profile = {}
    for key in ('boundary','intercept','mark_fit','center_fit','surface_observe','schedule','surface_guide'):
        data = [r['prediction'].get('study_ms',{}).get(key) for r in rows]
        x = [v for v in data if v is not None and v>0.]
        if x:
            profile[key] = dict(calls=len(x),median=float(np.median(x)),p95=float(np.percentile(x,95)))
    return dict(decisions=len(rows),late=int((costs>CONTROL_BUDGET_MS).sum()),
                pre_plan_over_budget=sum(r['perception_ms']>CONTROL_BUDGET_MS for r in rows),
                p95=float(np.percentile(costs,95)),components=profile)


def review(root,pilot=None):
    spec = json.loads((root/'experiment.json').read_text())
    if spec.get('rotation_panel')!='oscillating':
        raise ValueError('Expected moving, rotating trials')
    data = report(root)
    if pilot:
        parent = json.loads((pilot/'experiment.json').read_text())
        for key in ('tasks','rotation_ticks','vision','hybrid_hash','hybrid_world','source',
                    'boundary','network','memory','surge','course','rotation_timing_hash'):
            if parent[key]!=spec[key]:
                raise ValueError('Mismatched frozen pilot '+key)
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    state,patch,xyz,_ = events(log)
    frames,hits = pose_log(log)
    from projection import Vision
    vision = Vision(**spec['vision'])
    rows_by_arm = defaultdict(list)
    details = []
    for trial in data['trials']:
        file = f"{trial['seed']}-{trial['arm']}.json"
        rows = json.loads((root/file).read_text())['diagnostic']
        if trial['touched']:
            rows = rows[:round(trial['first_s']/DT)]
        detail = trial_audit(trial,rows,xyz,state,patch,frames,hits)
        if trial['shape']==193:
            images = np.load((root/file).with_suffix('.npy'),mmap_mode='r',allow_pickle=False)
            detail['sector_evidence'] = sector_evidence(rows,images,vision,trial)
        if trial['arm']=='L' and pilot:
            prev = json.loads((pilot/file).read_text())['diagnostic']
            detail.update(identical_commands=sum(a['action']==b['action'] for a,b in zip(prev,rows)))
        if spec.get('contact_study') and trial['touched'] and not detail['exact_pose']:
            raise ValueError('Missing first-impact pose')
        details.append(detail)
        rows_by_arm[trial['arm']].extend(rows)
    profile = {arm:timing(rows) for arm,rows in rows_by_arm.items()}
    for arm,values in profile.items():
        group = [t for t in data['trials'] if t['arm']==arm]
        values['by_case'] = {key:sum(t['marked'] for t in group if t['path']==key)
                             for key in sorted({t['path'] for t in group})}
        errors = [abs(t['schedule']['timing_error_s']) for t in group
                  if t['schedule'].get('timing_error_s') is not None]
        values.update(predicted_schedules=len(errors),arrival_mae_s=float(np.mean(errors)) if errors else None)
    result = dict(trials=details,timing=profile,comparison=data['comparison'])
    if spec.get('contact_study'):
        n = len(spec['tasks'])
        x = {a:data['comparison'][a]['marks']/n for a in FACTORS}
        result.update(effects_pp=dict(
            swept=50*(x['P']-x['L']+x['C']-x['S']),
            steering=50*(x['S']-x['L']+x['C']-x['P']),
            interaction=100*(x['C']-x['P']-x['S']+x['L'])))
    return result


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--pilot',type=Path)
    args = parser.parse_args()
    result = review(args.root,args.pilot)
    (args.root/'contact_review.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    for arm,group in result['comparison'].items():
        print(arm,group['cases'],group['contacts'],group['marks'],group['p95_ms'],result['timing'][arm]['by_case'])
    print(result.get('effects_pp'))
