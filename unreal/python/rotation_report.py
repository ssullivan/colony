"""Offline scoring for paired rotating contact. No worker state in the policy."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path

import numpy as np

from control_budget import control_timing
from propulsion_report import events,score
from rotating_contact import ARMS,ORDER
from strategic import DT
from surface_aim import extrapolate,unit


def error_deg(n,truth):
    return math.degrees(math.acos(float(np.clip(np.dot(n,truth),-1,1))))


def trace(rows,state,xyz,ring=False):
    """Align exposure, command and worker truth by acknowledgment, never file order."""
    points = []
    last = center = None
    for tick,row in enumerate(rows):
        k,p = row['ack'],row['prediction']
        target = xyz[k][3:]-xyz[k][:3]
        # The torus sector moves around a front-facing ring. It does
        # not cross the sphere's front and back hemispheres.
        relative = np.array([0.,1.,0.]) if ring else -unit(target)
        actual = state[k][:3] if k in state else None
        travel = None if not tick else float(np.linalg.norm(
            xyz[k][:3]-xyz[rows[tick-1]['ack']][:3])/(100.*DT))
        if 'observation' in p or 'recovered_rim' in p:
            center = tick
        if 'patch_normal' in p:
            last = tick,np.asarray(p['patch_normal'])
        if 'patch_omega' in p:
            gap = None
        elif row['escape']:
            gap = 'escape'
        elif last is None:
            gap = 'no accepted mark'
        elif 'memory_mark' in p:
            gap = 'memory available without guidance'
        elif center is None or tick-center>12:
            gap = 'stale center'
        elif (tick-last[0])*DT>2.5:
            gap = 'long mark gap'
        else:
            gap = 'unconfirmed motion or no reachable plan'
        predicted = p.get('predicted_mark',p.get('memory_mark'))
        if predicted is None and last is not None and 'patch_omega' in p:
            predicted = extrapolate(last[1],np.array(p['patch_omega']),DT*(tick-last[0]))
        phase = p.get('strategy','short')
        speed = row['capability']['speed']
        stopped = row['speed']==0 and not row['glide'] and not row['escape']
        powered = row['speed']>=1.5 and not row['glide'] and not row['escape'] and row['action'][0]>.25
        points.append(dict(t=tick*DT,ack=k,phase=phase,guide=p.get('surface_state'),wait=phase=='wait' and stopped,
                           power=powered,speed=speed,travel=travel,request=row['speed'],tail=row['action'][0],
                           angle=None if actual is None else error_deg(relative,actual),range_m=float(np.linalg.norm(target)/100.),
                           mark=None if actual is None else actual.tolist(),estimate=None if predicted is None else list(predicted),
                           bearing=None if predicted is None else error_deg(relative,predicted),
                           error=None if predicted is None or actual is None else error_deg(predicted,actual),
                           age=None if last is None else DT*(tick-last[0]),
                           fix='patch_normal' in p,gap=gap,active='patch_omega' in p,
                           fit=p.get('boundary_method'),sigma=p.get('patch_sigma',p.get('memory_sigma')),
                           delay=row['capability']['delay_ms'],stop=row['capability']['stop_m'],
                           release=p.get('launch'),deadline=p.get('deadline'),
                           reason=p.get('release_reason',p.get('holding_reason',p.get('release_revision'))),
                           confidence=p.get('contact_probability'),control=row['control_ms']))
    return points


def waits(points,ring=False):
    """A wait must slow the fish before an actual powered release."""
    found = []
    i = 0
    while i<len(points):
        if not points[i]['wait']:
            i += 1
            continue
        start = i
        while i<len(points) and points[i]['wait']:
            i += 1
        if i-start<8:
            continue
        slow = sum(abs(p['speed'])<=.2 and p.get('travel',0.) is not None and
                   p.get('travel',0.)<=.2 for p in points[start:i])
        if slow<3:
            continue
        # Allow an intervening coast or short economy command before the lunge.
        release = next((j for j in range(i,min(i+10,len(points)-2))
                        if all(p['power'] for p in points[j:j+3])),None)
        if release is None:
            continue
        # Use the last far-side arc during this hold, never a later turn.
        far = next((j for j in range(release,start-1,-1) if points[j]['angle']>90.),None) if not ring else None
        if far is not None:
            while far>start and points[far-1]['angle']>90.:
                far -= 1
        back = None if far is None else next((j for j in range(far+1,len(points))
                                              if points[j]['angle']<=90.),None)
        seen = any(p['fix'] for p in points[:far]) if far is not None else False
        fix = None if back is None else next((j for j in range(back,len(points))
                                               if points[j]['fix']),None)
        reacquired = fix is not None
        found.append(dict(start_s=start*DT,hold_s=(i-start)*DT,release_s=release*DT,
                          slow_s=slow*DT,far_s=None if far is None else far*DT,
                          back_s=None if back is None else back*DT,seen_before=seen,
                          reacquired=reacquired,fix_s=fix*DT if reacquired else None,
                          returned=back is not None,
                          anticipated=bool(back is not None and release<back and seen)))
    return found


def launch_record(points,first_s,ring=False):
    """Separate motor release from the final scheduled launch and its forecast."""
    revision = sum(p['reason']=='window shifted' for p in points)
    blocked = sum(a['release'] is not None and b['release'] is None
                  and a['release']*DT>a['t'] for a,b in zip(points,points[1:]))
    info = dict(revisions=revision,cancellations=blocked)
    for j,p in enumerate(points):
        if p.get('guide')!='launch':
            continue
        # A time-limit or braking override carries the end of the horizon
        # as its deadline. It does not constitute a predicted contact time.
        reason = p.get('reason')
        override = reason in ('time limit','inside stopping distance')
        deadline = None if override or p['deadline'] is None else p['deadline']*DT
        info.update(commit_s=p['t'],commanded_thrust=p['power'],
                    planned_contact_s=deadline,
                    timing_error_s=None if first_s is None or deadline is None else first_s-deadline,
                    blind_s=p['age'],forecast_deg=p['error'],true_facing_deg=p['angle'],
                    launch_reason=reason if override else 'selected window')
        if not ring and p['angle']>90.:
            back = next((q for q in points[j+1:] if q['angle']<=90.),None)
            if back:
                info['lead_s'] = back['t']-p['t']
        break
    return info


def anticipated_hit(trial):
    """Require an actual launch on the hidden arc, with a timed commitment."""
    launch = trial['schedule']
    if not trial['marked'] or not launch.get('commanded_thrust') or launch.get('planned_contact_s') is None:
        return False
    return any(w['anticipated'] and w['reacquired'] and w['release_s']<=launch['commit_s']<w['back_s']
               for w in trial['waits'])


def profile(rows):
    def pct(values):
        return round(float(np.percentile(values,95)),3) if values else None
    result = control_timing([x['control_ms'] for x in rows])
    for key in ('control_ms','perception_ms','planning_ms'):
        result[key] = pct([x[key] for x in rows if key in x])
    result['actuation_ms'] = pct([x['control_ms']-x['perception_ms']-x['planning_ms']
                                  for x in rows if 'perception_ms' in x])
    # Retain the named historical statistic for old comparison scripts.
    result['over80_pct'] = 100*sum(x['control_ms']>80 for x in rows)/len(rows)
    return result


def moving_diagnostics(rows,xyz,ring,trial,patch):
    # Compare changes in center position, independent of absolute pose offset.
    # Include only predictions whose comparison time precedes first contact.
    horizon = round(1./DT)
    errors,stationary = [],[]
    votes = []
    for j,row in enumerate(rows):
        p = row['prediction']
        if 'ring_vote' in p:
            votes.append(p['ring_vote']==ring)
        if j+horizon>=len(rows) or 'mark_center' not in p or 'center_prediction' not in p:
            continue
        shift = (xyz[rows[j+horizon]['ack']][3:]-xyz[row['ack']][3:])*.01
        pred = np.subtract(p['center_prediction'],p['mark_center'])
        errors.append(float(np.linalg.norm(shift-pred)))
        stationary.append(float(np.linalg.norm(shift)))
    impact = {}
    release = trial['schedule'].get('commit_s')
    if trial['touched'] and release is not None:
        row = rows[round(release/DT)]
        p = row['prediction']
        hit = rows[-1]['ack']
        mark = patch[hit][4:]
        if 'predicted_mark' in p:
            projected = extrapolate(np.asarray(p['predicted_mark']),np.asarray(p['patch_omega']),
                                    trial['first_s']-release)
            impact['launch_mark_error_deg'] = error_deg(projected,mark)
        # Express the intended point relative to the body at commitment and
        # align the target to the last exposure before collision. This can
        # differ by up to one movement tick from the exact impact center.
        center = (xyz[hit][3:]-xyz[row['ack']][:3])*.01
        point = np.subtract(p['meeting_point'],row['position'])
        impact['launch_aim_error_m'] = float(np.linalg.norm(
            point-center-mark*(.3315 if ring else .425)))
        if ring:
            # The tube's front and back lie at different axial depths.
            # Only YZ azimuth identifies which painted sector was touched.
            aim = point-center
            impact['launch_aim_sector_deg'] = error_deg(unit(np.array([0.,*aim[1:]])),mark)
    return dict(**impact,motion_samples=len(errors),
                center_shift_mae_m=float(np.mean(errors)) if errors else None,
                stationary_shift_mae_m=float(np.mean(stationary)) if errors else None,
                shape_vote_accuracy=float(np.mean(votes)) if votes else None)


def summarize(trials,rows):
    def median(key):
        values = [t[key] for t in trials if t.get(key) is not None]
        return float(np.median(values)) if values else None
    fixes = [err for t in trials for values in t['patch_errors'].values() for err in values]
    return dict(cases=len(trials),marks=sum(t['marked'] for t in trials),
                contacts=sum(t['touched'] for t in trials),waits=sum(bool(t['waits']) for t in trials),
                returns=sum(t['returned'] for t in trials),
                after_wait=sum(bool(t['waits']) and t['marked'] for t in trials),
                after_return=sum(t['returned'] and t['marked'] for t in trials),
                anticipated_hits=sum(anticipated_hit(t) for t in trials),
                guided_hits=sum(t['marked'] and t.get('guided_at_touch',False) for t in trials),
                guidance_at_touch=sum(t.get('guided_at_touch',False) for t in trials),
                median_impact_deg=median('error_deg'),median_first_s=median('first_s'),
                median_fix_deg=float(np.median(fixes)) if fixes else None,fixes=len(fixes),
                obstacles=sum(t['obstacles'] for t in trials),**profile(rows))


def report(root,reference=None):
    spec = json.loads((root/'experiment.json').read_text())
    if not spec['rotating']:
        raise ValueError('Expected rotating trials')
    if spec.get('steering_study'):
        from rotation_panel import STEERING_ORDER,BLOCK_MASK,MOVING,VARIED
        training = 'steering_model' not in spec
        order = ['C'] if training else list(STEERING_ORDER)
        expected = {'C':dict(memory=True,planner=True,swept=True,steer=True)}
        if not training:
            expected.update(N=dict(expected['C'],feedback=True),
                            L=dict(memory=True,planner=True,swept=False,steer=False))
        if spec.get('decision_part'):
            if spec.get('window_part'):
                from window_panel import design
            else:
                from decision_panel import design
            order,expected = design(spec)
        tasks = spec['tasks']
        if (spec['order']!=order or spec['arms']!=expected or spec['rotation_panel']!='steering'
                or not tasks or len(tasks)!=4*spec['rotation_repeats'] or spec['coral']
                or len({t[0] for t in tasks})!=len(tasks)
                or set(spec['rotation_timing']['training_seeds']).intersection(t[0] for t in tasks)):
            raise ValueError('Incomplete or inconsistent steering comparison')
        groups = set()
        advantage = spec.get('window_part','').startswith('adv-')
        if advantage:
            from advantage_panel import validate_tasks
            groups = validate_tasks(spec['window_part'],tasks)
        for i in range(0,0 if advantage else len(tasks),4):
            block = tasks[i:i+4]
            family = block[0][0]&BLOCK_MASK
            if (family in groups or any((t[0]&BLOCK_MASK)!=family for t in block)
                    or tuple(t[1] for t in block)!=MOVING
                    or tuple(t[3] for t in block)!=(VARIED if i%8 else MOVING)
                    or any(t[4:]!=block[0][4:] for t in block)):
                raise ValueError('Mismatched steering block')
            groups.add(family)
        if not training and groups.intersection(spec['steering_model']['training_blocks']):
            raise ValueError('Training and test scenario overlap')
    elif spec.get('contact_study'):
        from contact_study import ORDER as study_order,FACTORS
        expected = {a:dict(memory=True,planner=True,swept=h,steer=b) for a,(h,b) in FACTORS.items()}
        if (spec['order']!=list(study_order) or spec['arms']!=expected or spec['rotation_panel']!='oscillating'
                or not spec['tasks'] or len(spec['tasks'])%4 or spec['coral']
                or set(spec['rotation_timing']['training_seeds']).intersection(t[0] for t in spec['tasks'])):
            raise ValueError('Invalid moving contact factorial or reused training case')
    elif spec.get('rotation_study'):
        expected = {k:dict(memory=m,planner=w) for k,(m,w) in ARMS.items()}
        if not spec['tasks'] or len(spec['tasks'])%len(ORDER):
            raise ValueError('Incomplete rotation crossover')
        if spec['order']!=list(ORDER) or spec['arms']!=expected:
            raise ValueError('Wrong crossover order or factors')
    elif spec.get('default_arm')=='L':
        expected = ['BL','LB'] if spec['rotation_panel']=='oblique' else ['L']
        if (spec['order']!=expected or set(spec['rotation_timing']['training_seeds']).intersection(
                t[0] for t in spec['tasks'])):
            raise ValueError('Bad trial order or overlap with angular timing training')
    elif spec.get('default_arm')=='B':
        if spec['order']!=['B'] or spec['arms']!={'B':dict(memory=True,planner=True)}:
            raise ValueError('Expected the combined rotation controller')
    if reference is not None:
        parent = json.loads((reference/'experiment.json').read_text())
        for key in ('tasks','rotation_ticks','hybrid_world','hybrid_hash','vision','surge','course',
                    'network','body','boundary_world','gap_only','physical','glide','coral',
                    'strategic','source','timing','contact','memory','dynamics','retarget','boundary'):
            if parent[key]!=spec[key]:
                raise ValueError('Changed parent task or controller: '+key)
    data = score(root)
    state,patch,xyz,_ = events((root/f"worker-{spec['slot']}.log").read_text(errors='replace'))
    groups,decisions = {},{}
    for trial in data['trials']:
        seed,arm = trial['seed'],trial['arm']
        rows = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
        if trial['touched']:
            rows = rows[:round(trial['first_s']/DT)]
        ring = trial['shape']==193
        points = trace(rows,state,xyz,ring)
        sessions = waits(points,ring)
        end = len(points) if trial['touched'] else 1+int(np.argmin([p['range_m'] for p in points]))
        trial.update(schedule=launch_record(points,trial['first_s'],ring),
                     waits=sessions,returned=any(w['returned'] for w in sessions),
                     requested_wait_s=DT*sum(p['phase']=='wait' for p in points),
                     executed_wait_s=DT*sum(p['wait'] for p in points),
                     least_range_m=min(p['range_m'] for p in points),
                     guidance_gaps=Counter(p['gap'] for p in points[max(0,end-80):end] if p['gap']))
        if spec.get('rotation_panel') in ('oscillating','steering'):
            trial.update(moving_diagnostics(rows,xyz,ring,trial,patch))
        groups.setdefault(arm,[]).append(trial)
        decisions.setdefault(arm,[]).extend(rows)
    data['comparison'] = {arm:summarize(group,decisions[arm]) for arm,group in groups.items()}
    if (spec.get('rotation_study') or spec.get('contact_study') or 'steering_model' in spec
            or set(groups)=={'B','L'}):
        reference_arm = ('C' if spec.get('steering_study') else 'L' if spec.get('contact_study')
                         else 'H' if 'H' in groups else 'B')
        if spec.get('decision_part')=='validate':
            reference_arm = 'L'
        if spec.get('window_part'):
            reference_arm = spec['default_arm']
        base = {x['seed']:x for x in groups[reference_arm]}
        for arm,group in groups.items():
            if len(group)!=len(base) or {x['seed'] for x in group}!=set(base):
                raise ValueError('Missing matched swim')
            diff = [x['marked']-base[x['seed']]['marked'] for x in group]
            data['comparison'][arm].update(gains=diff.count(1),losses=diff.count(-1))
    return data


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--reference',type=Path)
    args = parser.parse_args()
    data = report(args.root,args.reference)
    (args.root/'rotation_report.json').write_text(json.dumps(data,indent=2,allow_nan=False))
    for name,summary in data['comparison'].items():
        print(name,summary)
