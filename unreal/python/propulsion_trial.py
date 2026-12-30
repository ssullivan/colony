"""Matched trials with hidden Unreal water and actuator perturbations."""
import base64
from contextlib import nullcontext
from copy import deepcopy
import json
import numpy as np
import torch

from actuation_study import worker,verify,NORMAL,LIGHT,MILD,THICK,HEAVY
from capable_planner import Capable
from control_budget import CONTROL_BUDGET_MS
from eval_fovea import swim
from interceptor import configure
from joint_intercept import History
from lead_timing import Window
from strategic import Strategy
from surge import restore

SIZES = {'pulse':'minimum','medium':'medium'}
ORDER = ('ABDC','BCAD','CDBA','DACB')


def rotation_ticks(seconds):
    if not np.isfinite(seconds) or seconds<.05 or abs(seconds*20-round(seconds*20))>1.e-6:
        raise ValueError('Rotation duration must be a positive multiple of 50 ms')
    return round(seconds*20)


def tasks(seeds,rotating):
    for i in range(0,len(seeds),4):
        block = {path:seed for seed,path,_ in seeds[i:i+4]}
        loop,fast = block['loop'],block['fast_loop']
        accel,decel = block['fast_accelerate'],block['fast_decelerate']
        if rotating:
            for j,seed in enumerate((loop,fast,accel,decel)):
                yield seed,'spin'+str(j),0,'spin'+str(j),NORMAL,None
            continue
        yield loop,'loop',0,'crossings',NORMAL,None
        yield fast,'fast_loop',0,'crossings',NORMAL,None
        yield accel,'fast_accelerate',0,'crossings',NORMAL,None
        yield decel,'fast_decelerate',0,'crossings',NORMAL,None
        yield loop^8,'loop',193,'crossings',MILD,None
        yield accel^8,'fast_accelerate',193,'crossings',THICK,None
        yield loop^16,'zigzag',0,'zigzag',LIGHT,THICK
        yield fast^16,'rectangle',193,'rectangle',HEAVY,MILD
        yield accel^16,'pulse',0,'pulse',NORMAL,None
        yield decel^16,'medium',0,'medium',NORMAL,None


def publish(experiment,seed,rows,eyes=None):
    # The display adds trial identifiers. Worker labels stay in the offline log.
    row = rows[-1]
    data = dict(arm=experiment['arm'],seed=seed,tick=len(rows),
                trail=[x['position'] for x in rows],**frame(row))
    data['peak'] = max(x['capability']['speed'] for x in rows)
    if eyes is not None:
        data['eyes'] = base64.b64encode(eyes.tobytes()).decode('ascii')
    path = experiment['output']/'live.json'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data))
    try:
        tmp.replace(path)
    except PermissionError:
        pass  # A Windows reader may briefly own the previous snapshot.


def frame(row):
    return {k:row[k] for k in ('position','capability','action','command','speed','glide',
                                'prediction','control_ms','steering_gain','fin')}


def rotation_order(spec):
    """Choose the rotating hybrid controller without changing historical labels."""
    from rotating_contact import ARMS,ORDER as STUDY_ORDER
    if spec.get('steering_study'):
        from contact_study import kernel
        kernel()
        if spec.get('decision_part'):
            if spec.get('window_part'):
                from window_panel import design
            else:
                from decision_panel import design
            order,spec['arms'] = design(spec)
            spec['default_arm'] = next(a for a in 'NKAL' if a in spec['arms'])
            return order
        spec['default_arm'] = 'C'
        spec['arms'] = {'C':dict(memory=True,planner=True,swept=True,steer=True)}
        if 'steering_model' in spec:
            from rotation_panel import STEERING_ORDER
            spec['arms']['N'] = dict(spec['arms']['C'],feedback=True)
            spec['arms']['L'] = dict(memory=True,planner=True,swept=False,steer=False)
            return STEERING_ORDER
        return ('C',)
    if spec.get('contact_study'):
        from contact_study import ORDER as order,FACTORS,kernel
        kernel()
        spec['arms'] = {a:dict(memory=True,planner=True,swept=h,steer=s) for a,(h,s) in FACTORS.items()}
        spec['default_arm'] = 'L'
        return order
    if spec.get('legacy_rotation'):
        return ('VH','HV')
    order = STUDY_ORDER if spec.get('rotation_study') else ('B',)
    spec['arms'] = {a:dict(memory=ARMS[a][0],planner=ARMS[a][1]) for a in order[0]}
    if 'rotation_timing' in spec:
        spec['arms']['L'] = dict(memory=True,planner=True)
        if spec['rotation_panel']=='oblique':
            order = ('BL','LB')
        else:
            order = ('L',)
            del spec['arms']['B']
    spec['default_arm'] = 'L' if 'rotation_timing' in spec else 'B'
    return order


def rotation_controller(spec,arm,limit):
    from rotating_contact import ContactAim
    if spec.get('steering_study'):
        from contact_telemetry import LoggedAim
        if arm=='L':
            from contact_study import StudyAim
            return StudyAim('L',limit,spec['rotation_timing'])
        if spec.get('window_part') and arm in 'AWFEUXQZY':
            from launch_window import WindowAim
            previous = 'Z' if spec['window_part']=='adv-sweep' else 'Q'
            weights = spec['previous_choice'] if arm==previous and 'previous_choice' in spec else spec.get('window_model')
            return WindowAim(limit,spec['rotation_timing'],spec['steering_model'],arm,weights)
        if arm in 'GKJ':
            from steering_decision import DecisionAim
            return DecisionAim(limit,spec['rotation_timing'],spec['steering_model'],
                               spec.get('decision_rule'),spec['arms'][arm])
        if arm=='N':
            from contact_feedback import FeedbackAim
            return FeedbackAim(limit,spec['rotation_timing'],spec['steering_model'])
        return LoggedAim(limit,spec['rotation_timing'])
    if spec.get('contact_study'):
        from contact_study import StudyAim
        return StudyAim(arm,limit,spec['rotation_timing'])
    factors = spec['arms'][arm]
    controller = ContactAim
    if spec.get('rotation_panel')=='oscillating':
        from moving_contact import MovingContactAim
        controller = MovingContactAim
    return controller(memory=factors['memory'],planning=factors['planner'],limit=limit,
                      timing=spec.get('rotation_timing') if arm=='L' else None)


def run_trial(ck,base,travel,correction,trim,policy,model,vision,out,spec,seen,weights,seeds,arrival=None,boundary=None,trained=None,hybrid=None):
    from open_water import raise_priority
    net = restore(weights,ck['body'])
    if spec.get('decision_part'):
        schedule = spec['tasks']
        from rotation_panel import BLOCK_MASK
        if {t[0]&BLOCK_MASK for t in schedule}.intersection(k&BLOCK_MASK for k in seen):
            raise ValueError('Decision block overlaps controller training')
    elif spec.get('rotation_panel'):
        from rotation_panel import panel
        schedule = list(panel(spec['rotation_panel'],spec['first'],spec['rotation_repeats'],seen))
    else:
        schedule = list(tasks(seeds,spec['rotating']))
    if spec.get('pulse_only'):
        schedule = [r for r in schedule if r[1] in SIZES]
    if spec.get('varied_water'):
        from rotation_panel import WATERS
        schedule = [(*row[:4], WATERS[i % len(WATERS)], None) for i, row in enumerate(schedule)]
    ids = [r[0] for r in schedule]
    if len(set(ids))!=len(ids) or seen.intersection(ids):
        raise ValueError('Duplicate or previously trained seed, choose a new --first')
    order = ('DM','MD') if spec['rotating'] else ORDER
    if arrival is not None:
        order = ('MT','TM') if spec['rotating'] else ('DT','TD')
    if boundary is not None:
        order = ('MV','VM') if spec['rotating'] else ('DV','VD')
    if hybrid is not None:
        if trained is None or boundary is None:
            raise ValueError('Need the baseline world and boundary for a paired hybrid test')
        order = rotation_order(spec) if spec['rotating'] else ('VH','HV')
    spec.update(tasks=schedule,order=order,change_tick=80,budget_ms=CONTROL_BUDGET_MS)
    student = None
    if spec.get('student_file'):
        from autonomous.policy import load_student
        if not hybrid or any(a not in spec.get('arms', {}) for group in order for a in group):
            raise ValueError('Each student swim must use the same hybrid world')
        student = load_student(spec['student_file'], spec['hybrid_world'], spec['vision'])
    (out/'experiment.json').write_text(json.dumps(spec,indent=2))
    audit = None
    replay = spec.get('replay_from')
    if spec.get('controller'):
        from autonomous.benchmark import TrialAudit
        audit = TrialAudit(out, spec, ck)
    conditions = []
    # Fixed-input replay uses exactly the same arm assembly as live control.
    # Only the source of the camera frames and sensor readings changes.
    with (nullcontext() if replay else worker(out,vision,spec['coral'],spec['slot'])) as env:
        if spec['control_priority']:
            raise_priority()
        for i,(seed,path,shape,mode,before,after) in enumerate(schedule):
            for arm in order[i%len(order)]:
                if replay:
                    env = audit.recording(seed, arm)
                else:
                    env.setup(mode,before,after,change=spec['change_tick'])
                torch.manual_seed(seed)
                np.random.seed(seed)
                planner = deepcopy(base)
                planner.history = History()
                planner.window = Window()
                planner.memory.reset()
                use_hybrid = arm in spec.get('arms',{}) or arm=='H'
                planning = use_hybrid or arm in 'CDMTV'
                planner.strategy = (Capable if planning else Strategy)(travel,retarget=correction)
                planner.strategy.max_ticks = spec.get('rotation_ticks',215)
                if arm in spec.get('arms',{}) and arm!='H':
                    planner.strategy.surface = rotation_controller(spec,arm,planner.strategy.max_ticks)
                elif arm=='M' or (arm in 'TVH' and spec['rotating']):
                    from surface_aim import SurfaceAim
                    planner.strategy.surface = SurfaceAim()
                if arm=='T':
                    from arrival_planner import ArrivalDecision
                    planner.strategy.arrival = ArrivalDecision(arrival)
                size = SIZES.get(path)
                controller = configure(ck['rim_state'],'timed-touch' if size else 'pursuit',size,
                                       boundary=boundary if use_hybrid or arm=='V' else None,
                                       selector=hybrid[0] if use_hybrid else None)
                exp = dict(policy=net if use_hybrid or arm in 'BDMTV' else None,planning=planning,arm=arm,
                           output=out,ticks=planner.strategy.max_ticks,stop_at_impact=spec.get('stop_at_impact',False))
                if audit:
                    exp.update(controller=spec['controller'], replay=bool(replay), student=student,
                               transfer=spec.get('transfer'),
                               experience=spec.get('experience') and not replay)
                if arm=='Y' and spec.get('launch_kernel'):
                    exp['fast_launch'] = True
                    exp['launch_overlap'] = spec.get('launch_overlap',False)
                    exp['launch_prefit'] = spec.get('launch_prefit',False)
                state = dict(ck,_open_water=not spec['coral'],_beacon=shape,_joint=planner,
                             _touch=True,_course_net=trim,_experiment=exp,_interception=controller,
                             _parallel_drives=spec['parallel_drives'] and not planning)
                capture = not replay and (spec['rotating'] or spec.get('pulse_only',False) or bool(audit))
                active = trained if arm=='V' and trained is not None else model
                if use_hybrid:
                    active = hybrid[1]
                trace = out/f'{seed}-{arm}.json'
                if audit:
                    audit.register(arm, active, use_hybrid, active is trained, exp)
                result = swim(env,state,policy,active,seed,trace,4,capture=capture)
                if replay:
                    audit.compare(env, trace)
                    continue
                conditions.extend(env.settings)
                rec = dict(arm=arm,path=path,shape=shape,settings=env.settings,**result)
                with (out/'swims.jsonl').open('a') as log:
                    print(json.dumps(rec),file=log)
                print(i,path,shape,arm,result['hits'],round(result['closest'],3),flush=True)
    if not replay:
        verify(out,conditions,spec['slot'])
    if audit:
        audit.finish()
