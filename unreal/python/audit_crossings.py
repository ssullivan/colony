"""Check actual target rates, horizon errors and commanded behavior after planning."""
import argparse
import csv
import json
from collections import Counter,defaultdict
from pathlib import Path
import numpy as np
import torch
from train_physical_intercept import read_trial,episode
from open_water import digest
from strategic import load_eta,forecast_center,features


def check_delay(rows,d,committed):
    """Replay both cancellation tests until launch or the first cancellation."""
    start,end = d['start'],d['launch']
    original = rows[start]['prediction']['search']
    if original['start']!=start or original['launch']!=end or original['deadline']!=d['meeting']:
        raise ValueError('Inconsistent delay timestamps')
    d.update(outcome='launch' if d['launch_observed'] else 'interrupted',
             disagreement=None,check_tick=None,point_shift_m=None,forecast_shift_m=None)
    for i in range(start+1,min(end+1,len(rows))):
        p = rows[i]['prediction']
        if 'crossing_drift_m' in p:
            new = p['search']
            point = float(np.linalg.norm(np.subtract(original['point'],new['point'])))
            centers = [forecast_center(x,d['meeting']) for x in (original,new)]
            drift = float(np.linalg.norm(np.subtract(*centers)))
            applied = drift if committed else point
            if not np.isclose(p['crossing_drift_m'],applied) or (applied>.8)!=bool(p.get('cancelled')):
                raise ValueError('Incorrect cancellation test')
            if d['disagreement'] is None and (point>.8)!=(drift>.8):
                d.update(disagreement='keep' if drift<=.8 else 'cancel',check_tick=i,
                         point_shift_m=point,forecast_shift_m=drift)
        if p.get('cancelled'):
            d['outcome'] = p['cancel_reason']
            break
    if d['launch_observed'] and d['outcome']!='launch':
        raise ValueError('Cancelled delay launched')


def meeting_errors(rows,truth,d):
    # Translate both estimates from their own odometry origins. Never score
    # the fish after a touch, even though Unreal records to the time limit.
    when = d['meeting']
    d.update(original_error_m=None,revised_error_m=None,body_to_plan_m=None)
    if when>len(rows):
        return
    for label,i in [('original_error_m',d['start']),('revised_error_m',d['check_tick'])]:
        if i is None:
            continue
        plan = rows[i]['prediction']['search']
        offset = truth[i,0]-rows[i]['viewpoint']['body']
        center = forecast_center(plan,when)+offset
        d[label] = float(np.linalg.norm(center-truth[when,1]))
        if i==d['start']:
            # Use the original surface aim on rings, not the empty center.
            d['body_to_plan_m'] = float(np.linalg.norm(plan['point']+offset-truth[when,0]))


@torch.no_grad()
def schedule_margin(rows,start,original,allowance,models):
    # Replay the ETA substitution with the identical pose and proposal.
    # Heading cost and residual coasting are common to both estimates.
    margin = original['slack']+allowance
    if models is not None:
        view = rows[start]['viewpoint']
        body = np.array(view['body'])
        velocity = (body-rows[start-5]['viewpoint']['body'])/.25
        delta = original['point']-body
        x = features(delta[None],velocity,np.array(view['right']),rows[start]['sensors'][11])
        old,new = (float(m(torch.from_numpy(x))[0]) for m in models)
        margin += old-new
    return margin


def audit_retarget(rows,truth,d,allowance,models=None):
    # Compare initial and corrected forecasts for the very same time. An
    # early release must not be counted again at its original launch tick.
    start,end,when = d['start'],d['launch'],d['meeting']
    d.update(checks=0,fixes=0,change_m=None,early_thrust=False,decision=None)
    original = rows[start]['prediction']['search']
    d['schedule_margin_s'] = schedule_margin(rows,start,original,allowance,models)
    for i in range(start+1,min(end+1,len(rows))):
        p = rows[i]['prediction']
        q = p['retarget']
        if (q['start'],q['launch'],q['deadline'])!=(start,end,when):
            raise ValueError('Moving launch or meeting deadline')
        if q['fresh'] and 'observation' not in p:
            raise ValueError('Corrected without a stereo fix')
        d['fixes'] += int(q['fresh'])
        d['change_m'] = float(np.linalg.norm(np.subtract(q['point'],original['point'])))
        d['decision'] = i
        if i==end:
            if not d['launch_observed']:
                raise ValueError('Skipped a feasible launch')
            break
        d['checks'] += 1
        latest = (when-i)*.05+allowance
        slack = latest-q['eta_s']-q['delay_s']
        if not np.isclose(slack,q['slack_s']) or (slack<0.)!=bool(p.get('cancelled')):
            raise ValueError('Incorrect reachability decision')
        if slack>=0:
            if p['launch']!=end or p['strategy']!=d['strategy']:
                raise ValueError('Abandoned feasible delay')
            continue
        early = q['eta_s']<=latest
        if early!=q['early_launch'] or early!=(p.get('strategy')=='launch'):
            raise ValueError('Incorrect early departure')
        d['outcome'] = 'early_launch' if early else 'replan'
        d['early_thrust'] = early and any(x['action'][0]>.1 for x in rows[i:i+4])
        break
    if d['decision'] is not None and when<=len(rows):
        i = d['decision']
        offset = truth[i,0]-rows[i]['viewpoint']['body']
        center = rows[i]['prediction']['retarget']['center']+offset
        d['revised_error_m'] = float(np.linalg.norm(center-truth[when,1]))


def audit(root,network,retarget=None,speed_change=None):
    spec,table,events,log = read_trial(root)
    models = None
    arms = ('strategic','committed') if spec.get('commitment') else ('strategic',)
    if spec.get('retarget'):
        if not retarget or digest(retarget)!=spec['retarget']:
            raise ValueError('Provide matching --retarget predictor')
        travel,meta = load_eta(retarget)
        if spec.get('original_proposals',True):
            models = (load_eta(network)[0],travel)
        if meta['parent_eta']!=spec['strategic'] or meta['allowance_s']!=spec['allowance_s']:
            raise ValueError('Incompatible reachability model')
        if set(meta['seeds']).intersection(x[0] for x in spec['tasks']):
            raise ValueError('Overlap with travel training or validation')
        arms = ('retarget',) if spec.get('baseline_from') else ('strategic','retarget')
    if spec.get('speed_change'):
        if not speed_change or digest(speed_change)!=spec['speed_change']:
            raise ValueError('Provide matching --speed-change predictor')
        from speed_change import restore
        motion,info = restore(speed_change,retarget)
        def geometry(s):
            return (s&8,(s>>12)%8,(s>>16)%40)
        if {geometry(s) for s in info['seeds']}.intersection(geometry(s) for s,_,_ in spec['tasks']):
            raise ValueError('Motion training or validation geometry in test panel')
        arms = ('retarget','motion')
        from audit_motion import compare
        compare(root,spec,table,events,log,motion)
    if spec.get('course'):
        arms = ('retarget','course')
    if spec.get('learn_speed'):
        arms = ('retarget','water')
    for arm in arms:
        audit_arm(root,network,arm,spec,table,events,log,models)


def audit_arm(root,network,arm,spec,table,events,log,models):
    if spec['strategic']!=digest(network):
        raise ValueError('Wrong strategic network')
    _,meta = load_eta(network)
    errors = defaultdict(list)
    counts = Counter()
    speeds = defaultdict(list)
    delays = []
    loops = {}
    for case,(seed,path,shape) in enumerate(spec['tasks'],1):
        if seed in meta['seeds']:
            raise ValueError('Training seed')
        rows,truth,touch,_ = episode(root,seed,shape,arm,table,events,log)
        target = truth[:,1]
        velocity = np.linalg.norm(np.diff(target,axis=0),axis=1)/.05
        speeds[path].append([velocity[0],velocity[-1]])
        if path.endswith('loop'):
            # First logged camera pose is one tick after reset. Rotate the
            # first transverse vector back by its measured angular step.
            z = target[:,1]+1j*(target[:,2]-4.5)
            phase0 = z[0]*np.exp(-1j*np.angle(z[1]/z[0]))
            loops.setdefault((case-1)//(4 if spec.get('speed_change') else 3),{})[path] = (phase0,velocity.mean())
        rows = rows[:touch]
        active = {}
        for i,r in enumerate(rows):
            p = r['prediction']
            plan = p.get('search')
            if plan:
                counts['forecasts'] += 1
                knots = np.array(plan['forecast'])
                if knots.shape!=(36,3):
                    raise ValueError('Wrong strategic horizon')
                for h in (1,2.5,4,6,9):
                    j = i+round(h*20)
                    if j<=len(rows):
                        offset = truth[i,0]-r['viewpoint']['body']
                        err = np.linalg.norm(knots[round(h*4)-1]+offset-target[j])
                        errors[str(h)].append(float(err))
            if 'retarget' in p:
                if arm not in ('retarget','motion','course','water'):
                    raise ValueError('Unexpected aim correction')
                counts['correction_ticks'] += 1
                counts['fresh_updates'] += int(p['retarget']['fresh'])
            phase = p.get('strategy')
            if phase is None:
                continue
            counts[phase] += 1
            if phase=='cut' and p['strategic_weight']>.1 and 'position' in p:
                if np.linalg.norm(np.subtract(p['goal'],p['position']))>.5:
                    counts['leading_cut'] += 1
            if phase not in ('wait','glide'):
                continue
            deadline = p['launch']
            if deadline not in active:
                active[deadline] = dict(case=case,seed=seed,path=path,strategy=phase,
                    start=i,launch=deadline,meeting=p['deadline'],touch=touch,
                    requested=0,executed=0)
            d = active[deadline]
            d['requested'] += 1
            d['executed'] += int(r['glide'] if phase=='glide' else not r['glide'] and r['speed']==0.)
            if r['glide'] and abs(r['action'][0])>1.e-6:
                raise ValueError('Powered glide')
        for deadline,d in active.items():
            launch = rows[deadline]['prediction'] if deadline<len(rows) else {}
            d['launch_observed'] = launch.get('strategy')=='launch' and launch['launch']==deadline
            d['positive_thrust'] = any(x['action'][0]>.1 for x in rows[deadline:deadline+4])
            d['moved_m'] = float(np.linalg.norm(truth[min(deadline,len(rows)),0]-truth[d['start'],0]))
            if spec.get('commitment') or spec.get('retarget'):
                check_delay(rows,d,arm=='committed')
                meeting_errors(rows,truth,d)
                if arm in ('retarget','motion','course','water'):
                    audit_retarget(rows,truth,d,spec['allowance_s'],models)
            delays.append(d)
    for pair in loops.values():
        a,v = pair['loop']
        b,w = pair['fast_loop']
        if abs(a-b)>.001 or abs(w/v-1.6)>.01:
            raise ValueError('Unmatched rate or phase')
    stats = {}
    for mode in ('wait','glide'):
        g = [d for d in delays if d['strategy']==mode]
        stats[mode] = dict(episodes=len(g),requested=sum(d['requested'] for d in g),
            executed=sum(d['executed'] for d in g),
            followed_by_thrust=sum(bool(d['executed'] and d['launch_observed'] and d['positive_thrust']) for d in g))
    out = dict(phases=counts,delays=stats,
               errors={k:[len(v),float(np.mean(v))] for k,v in errors.items()},
               start_end_mps={k:np.mean(v,0).tolist() for k,v in speeds.items()})
    suffix = ''
    if spec.get('commitment') or spec.get('retarget'):
        suffix = '-'+arm
        out['outcomes'] = Counter(d['outcome'] for d in delays)
        if arm in ('retarget','motion','course','water'):
            out['late_at_selection'] = sum(d['schedule_margin_s']<0 for d in delays)
            out['early_thrust'] = sum(d['early_thrust'] for d in delays)
        else:
            out['disagreements'] = Counter(d['disagreement'] for d in delays if d['disagreement'])
        for mode,values in stats.items():
            group = [d for d in delays if d['strategy']==mode]
            values.update(launched=sum(d['launch_observed'] for d in group),
                          uninterrupted=sum(d['executed']==d['launch']-d['start'] and
                                            d['launch_observed'] and d['positive_thrust'] for d in group))
    (root/f'strategy{suffix}.json').write_text(json.dumps(out,indent=2))
    if delays:
        with (root/f'delays{suffix}.csv').open('w',newline='') as f:
            writer = csv.DictWriter(f,fieldnames=list(delays[0]))
            writer.writeheader()
            writer.writerows(delays)
    print(arm,out)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('network',type=Path)
    p.add_argument('--retarget',type=Path)
    p.add_argument('--speed-change',type=Path)
    audit(**vars(p.parse_args()))
