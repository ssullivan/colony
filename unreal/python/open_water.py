"""Glide-enabled first-person training swims and paired open-water evaluation."""
import argparse
import hashlib
import json
import mmap
from pathlib import Path
import random
import numpy as np
import torch

from bridge import Colony,SIZE
from eval_fovea import models,swim
from online_study import Policy
from interceptor import configure
from directional_policy import load
from school import start
from check_targets import panel
import projection

PATHS = ('wander','loop','accelerate','decelerate','zigzag')


def cases(first,repeats):
    rng = random.Random(first)
    used = set()
    for rep in range(repeats):
        for k,path in enumerate(PATHS):
            for shape in (0,193):
                while True:
                    seed = rng.randrange(100000,2000000000)
                    if (seed>>6)%5==k and seed not in used:
                        break
                used.add(seed)
                yield seed,path,shape


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def validate_boundary_world(newer,spec,passes):
    rim = newer.get('rim_state') or {}
    if (rim.get('boundary_hash')!=spec['boundary'] or newer.get('vision')!=spec['vision']
            or newer.get('course_hash')!=spec['course'] or newer.get('surge_hash')!=spec['surge']
            or newer.get('passes')!=passes or not newer.get('boundary_training_seeds')
            or not newer.get('body') or digest(Path(newer['body']))!=spec['body']):
        raise ValueError('Expected a compatible boundary-trained world with the same body and optics')


def physical_cases(first,repeats,extra_loops):
    tasks = list(cases(first,repeats))
    # Extra sphere cases are independent draws, separate from the balanced set.
    extra = [x for x in cases(first+100003,extra_loops) if x[1]=='loop' and x[2]==0]
    if len({t[0] for t in tasks+extra})!=len(tasks)+len(extra):
        raise ValueError('Repeated case')
    return tasks+extra


def memory_cases(first,repeats,extra_loops):
    tasks = physical_cases(first,repeats,extra_loops)
    tasks += [t for t in cases(first+200003,2) if t[1]=='accelerate']
    if len({t[0] for t in tasks})!=len(tasks):
        raise ValueError('Repeated test seed')
    return tasks


def crossing_cases(first,repeats):
    # Matched start phase, direction and base period for the two loop rates.
    rng = random.Random(first)
    tasks,used = [],set()
    for i in range(repeats):
        block = []
        for kind in (1,2):
            while True:
                seed = rng.randrange(100000,2000000000) & ~1024
                key = (kind,seed&8,(seed>>12)%8,(seed>>16)%40)
                if (seed>>6)%5==kind and key not in used:
                    used.add(key)
                    break
            # Preserve (key >> 6) % 5 while setting bit 10. A shift of
            # 15 * 64 leaves sign, period and phase unchanged.
            fast_seed = seed+960 if seed%1024>=64 else seed+1280
            assert fast_seed&1024 and (fast_seed>>6)%5==kind
            if kind==1:
                block.extend([(seed,'loop',0),(fast_seed,'fast_loop',0)])
            else:
                block.append((fast_seed,'fast_accelerate',193 if i%2 else 0))
        rng.shuffle(block)
        tasks.extend(block)
    return tasks


def speed_cases(first,repeats,exclude):
    """Matched motion families in the Unreal crossings panel."""
    def geometry(seed):
        return seed&8,(seed>>12)%8,(seed>>16)%40
    used = {geometry(seed) for seed in exclude}
    if not 1<=repeats<=640-len(used):
        raise ValueError('Not enough held-out phase, direction and period combinations')
    rng = random.Random(first)
    tasks = []
    for i in range(repeats):
        while True:
            base = rng.randrange(100000,2000000000)&~(31<<6)
            if geometry(base) not in used:
                break
        used.add(geometry(base))
        block = []
        for path,kind,fast in [('loop',1,0),('fast_loop',1,1),
                               ('fast_accelerate',2,1),('fast_decelerate',3,1)]:
            # These five bits select motion family and rate only. Do not
            # expose them to either predictor.
            seed = next(s for s in (base+64*(j+fast*16) for j in range(16)) if (s>>6)%5==kind)
            block.append((seed,path,193 if kind!=1 and i%2 else 0))
        rng.shuffle(block)
        tasks.extend(block)
    return tasks


def cross_planners(head,touch,motor):
    from copy import deepcopy
    # A and D are the original forecast and contact planners. B swaps in
    # the contact-trained predictor. C keeps only the contact planner.
    arms = dict(A=deepcopy(head),B=deepcopy(head),C=deepcopy(touch),D=deepcopy(touch))
    arms['B'].net.net.load_state_dict(touch.net.forecast.state_dict())
    arms['C'].net.forecast.load_state_dict(head.net.net.state_dict())
    for planner in arms.values():
        planner.dynamics = motor
    return arms


def raise_priority():
    # Only the controller process, after launching the separate renderer.
    import ctypes
    kernel = ctypes.WinDLL('kernel32',use_last_error=True)
    kernel.GetCurrentProcess.restype = ctypes.c_void_p
    kernel.SetPriorityClass.argtypes = (ctypes.c_void_p,ctypes.c_uint32)
    if not kernel.SetPriorityClass(kernel.GetCurrentProcess(),0x8000):
        raise ctypes.WinError(ctypes.get_last_error())


def run(checkpoint,out,network=None,first=611,repeats=2,slot=8,
        physical=False,solo=False,extra_loops=0,contact_network=None,dynamics=None,memory=None,gap_only=False,timing=None,replan=None,parallel_drives=False,control_priority=False,adaptive=False,
        collect_crossings=False,strategic=None,commitment=False,retarget=None,
        original_proposals=False,baseline_from=None,speed_change=None,course=None,
        learn_speed=False,drag_scale=1.,propulsion=None,coral=False,rotating=False,arrival=None,pulse_only=False,
        rotation_seconds=None,boundary=None,boundary_world=None,hybrid_world=None,rotation_study=False,
        legacy_rotation=False,rotation_panel=None,rotation_timing=None,contact_study=False,steering_model=None,
        decision_manifest=None,decision_part=None,decision_rule=None,
        controller=None,replay_from=None,experience=False,student_weights=None,
        transfer=None,varied_water=False):
    if transfer and (controller != 'student' or not student_weights):
        raise ValueError('Transfer requires --controller student and --student-weights')
    if varied_water and (not experience or rotation_panel):
        raise ValueError('Use --varied-water with a fixed-center --experience panel')
    if student_weights and (controller not in ('shadow', 'student') or not rotating
                            or legacy_rotation or rotation_study or arrival):
        raise ValueError('Use --student-weights with a rotating hybrid shadow or student')
    if experience and (controller not in ('teacher','shadow','student') or not rotating or coral
                       or rotation_study or legacy_rotation or rotation_panel == 'steering'
                       or rotation_timing or arrival):
        raise ValueError('Collect experience on a live open-water rotating panel')
    if controller is not None and not propulsion:
        raise ValueError('--controller needs a propulsion trial, for example rotate.cmd')
    if replay_from and not controller:
        raise ValueError('Choose --controller teacher, shadow or student for replay')
    if any((decision_manifest,decision_part,decision_rule)) and not (decision_manifest and decision_part and steering_model):
        raise ValueError('Use a decision manifest and split with the steering model')
    if (steering_model and rotation_panel!='steering') or (rotation_panel=='steering'
            and (not rotation_timing or contact_study or coral or repeats<1)):
        raise ValueError('Use --rotation-panel steering with --rotation-timing in open water')
    if contact_study and (rotation_panel!='oscillating' or not rotation_timing or coral or repeats<1):
        raise ValueError('Use --contact-study with --rotation-panel oscillating, --rotation-timing and open water')
    if (rotation_panel or rotation_timing) and (not rotating or legacy_rotation or rotation_study or arrival):
        raise ValueError('Angled and oscillating trials require the combined rotating controller')
    if rotation_timing and not rotation_panel:
        raise ValueError('Use --rotation-panel with --rotation-timing')
    if legacy_rotation and (not rotating or rotation_study):
        raise ValueError('Use --legacy-rotation with --rotating and without --rotation-study')
    # Explicit arrival and learned-only comparisons retain their own worlds.
    # Standard rotation runs use the validated hybrid continuation.
    if rotating and not (legacy_rotation or rotation_study or arrival or boundary or boundary_world or hybrid_world):
        runs = Path(__file__).resolve().parent/'runs'
        boundary = runs/'boundary-2/latest.pt'
        boundary_world = runs/'school-1798554763054310800/latest.pt'
        hybrid_world = runs/'school-1798556952534389800/latest.pt'
    if rotating and hybrid_world and not legacy_rotation and rotation_seconds is None:
        rotation_seconds = 16.75
    if rotation_study and (not rotating or not hybrid_world):
        raise ValueError('The four-way rotation study requires --rotating and --hybrid-world')
    if hybrid_world and not boundary_world:
        raise ValueError('Use --hybrid-world with the previous --boundary-world and --boundary')
    if boundary_world and not boundary:
        raise ValueError('A resumed world requires --boundary')
    if rotation_seconds is not None:
        from propulsion_trial import rotation_ticks
        if not rotating:
            raise ValueError('Use --rotation-seconds with --rotating')
        spin_steps = rotation_ticks(rotation_seconds)
    if boundary and arrival:
        raise ValueError('Choose one of --boundary and --arrival to isolate the comparison')
    if pulse_only and (rotating or not (arrival or boundary)):
        raise ValueError('Pulse-only trials need --arrival or --boundary without --rotating')
    if (coral or rotating or arrival or boundary) and not propulsion:
        raise ValueError('Use --propulsion for the controlled trials')
    if propulsion and (learn_speed or not course or not physical):
        raise ValueError('Use --propulsion with --course and --physical. Omit --learn-speed')
    if not .5<=drag_scale<=2.5 or (drag_scale!=1. and not learn_speed):
        raise ValueError('Use --learn-speed with a drag scale from 0.5 to 2.5')
    if learn_speed and (not retarget or speed_change or original_proposals or baseline_from):
        raise ValueError('Speed calibration requires the live continuous-aim planner')
    if course and (not retarget or speed_change or original_proposals or baseline_from):
        raise ValueError('Pair course holding against the existing continuous-aim planner')
    if speed_change and (not retarget or original_proposals or baseline_from):
        raise ValueError('Speed comparison needs --retarget with consistent ETA and live controls')
    if (original_proposals or baseline_from) and not retarget:
        raise ValueError('Proposal and baseline options require --retarget')
    if retarget and (not strategic or commitment):
        raise ValueError('--retarget requires --strategic without --commitment')
    if commitment and not strategic:
        raise ValueError('--commitment requires --strategic')
    crossings = collect_crossings or strategic is not None
    if crossings and (not timing or replan or adaptive or (strategic and collect_crossings)):
        raise ValueError('Use timing alone for crossing trials')
    if adaptive and not (replan and parallel_drives):
        raise ValueError('Adaptive comparison requires replan and parallel drives')
    if parallel_drives and not (replan or crossings):
        raise ValueError('Parallel drive comparison requires a replan checkpoint')
    if gap_only and not memory:
        raise ValueError('Gap-only trials require a memory checkpoint')
    if (solo or extra_loops or contact_network) and not (physical and network):
        raise ValueError('Use --physical and --network with contact trials')
    if contact_network and solo:
        raise ValueError('Solo is for collecting experience with the earlier network')
    torch.set_num_threads(1)
    out = out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    if propulsion and (ck.get('learn_speed') or ck.get('surge_weights')):
        raise ValueError('This comparison needs the original fish as its reference')
    vision = projection.resolve(ck)
    ck.update(_router=load(ck['route_weights'],vision),_open_water=True,glide=True,
              _interception=configure(ck['rim_state'],'pursuit',None))
    model = dict(models(ck))['world']
    policy = Policy(Path(ck['nav']),False)
    tasks = physical_cases(first,repeats,extra_loops) if physical else list(cases(first,repeats))
    seen = set(ck['rim_state']['seeds'])
    if network:
        from joint_intercept import restore
        head,meta = restore(network)
        seen.update(meta['seeds'])
        if meta['source']!=digest(checkpoint):
            raise ValueError('Different base checkpoint')
    if contact_network:
        from physical_intercept import load_contact
        touch,training = load_contact(contact_network)
        if training['parent']!=digest(network):
            raise ValueError('Incompatible interception checkpoint')
        seen.update(training['seeds'])
    if dynamics:
        if not contact_network:
            raise ValueError('Four-way motor experiment requires both interception networks')
        from motor_dynamics import restore as restore_motor
        motor,motor_meta = restore_motor(dynamics)
        if motor_meta['source']!=digest(checkpoint):
            raise ValueError('Motor checkpoint pilot mismatch')
        seen.update(motor_meta['seeds'])
        planners = cross_planners(head,touch,motor)
    if memory:
        if not dynamics:
            raise ValueError('Memory trial requires motor dynamics')
        from copy import deepcopy
        from track_memory import load as load_memory
        tasks = memory_cases(first,repeats,extra_loops)
        planners['memory'] = deepcopy(planners['D'])
        planners['memory'].memory,metadata = load_memory(memory)
        gap_only = gap_only or metadata.get('gap_only',False)
        planners['memory'].memory.gap_only = gap_only
        if metadata['source']!=digest(checkpoint):
            raise ValueError('Memory checkpoint mismatch')
        seen.update(metadata['seeds'])
    if timing:
        if not gap_only:
            raise ValueError('Timing comparison requires gap-only memory')
        from lead_timing import Window,restore
        planners['baseline'] = planners['memory']
        planners['timing'] = deepcopy(planners['baseline'])
        planners['timing'].timing,info = restore(timing,contact_network)
        seen.update(info['seeds'])
    if replan:
        if not timing:
            raise ValueError('Replanning trial needs timing and gap-only memory')
        from replanned_motion import Trace,restore as load_replan
        planners['replan'] = deepcopy(planners['timing'])
        planners['replan'].replan,meta = load_replan(replan)
        if meta['base']!=dict(source=digest(checkpoint),dynamics=digest(dynamics),contact=digest(contact_network)):
            raise ValueError('Mismatched rollout models')
        seen.update(meta['seeds'])
    if adaptive:
        from planner_selector import Selector
        planners['adaptive'] = deepcopy(planners['replan'])
        orders = [(a,b,c) for a in ('timing','replan','adaptive')
                  for b in ('timing','replan','adaptive') for c in ('timing','replan','adaptive')
                  if len({a,b,c})==3]
        rng = random.Random(first+31415)
        rng.shuffle(orders)
    if crossings:
        tasks = crossing_cases(first,repeats)
        if strategic:
            from strategic import Strategy,load_eta
            eta,training = load_eta(strategic)
            if training['timing']!=digest(timing):
                raise ValueError('Incompatible timing planner')
            seen.update(training['seeds'])
            planners['strategic'] = deepcopy(planners['timing'])
            if commitment:
                planners['committed'] = deepcopy(planners['timing'])
            if retarget:
                travel,updated = load_eta(retarget)
                if updated.get('parent_eta')!=digest(strategic) or updated['timing']!=training['timing']:
                    raise ValueError('Travel predictor was trained on another controller')
                seen.update(updated['seeds'])
                correction = (travel,updated['allowance_s'])
                planners['retarget'] = deepcopy(planners['timing'])
                if speed_change:
                    from speed_change import restore as load_motion
                    motion,learned = load_motion(speed_change,retarget)
                    seen.update(learned['seeds'])
                    tasks = speed_cases(first,repeats,seen)
                    planners['motion'] = deepcopy(planners['timing'])
                if course:
                    from course_hold import load_course
                    if ck.get('course_weights'):
                        raise ValueError('Expected a baseline without a course policy')
                    trim = load_course(course,ck['body'])
                if course or learn_speed:
                    tasks = [t for t in speed_cases(first,repeats,seen) if t[1]!='fast_decelerate']
                    planners['water' if learn_speed else 'course'] = deepcopy(planners['timing'])
    if seen.intersection(x[0] for x in tasks):
        raise ValueError('Held-out cases overlap training')
    from drive_response import KERNEL
    spec = dict(crossings=crossings,commitment=commitment,strategic=digest(strategic) if strategic else None,
                adaptive=adaptive,control_priority=control_priority,drive_kernel=digest(KERNEL) if parallel_drives and KERNEL.exists() else None,
                parallel_drives=parallel_drives,replan=digest(replan) if replan else None,timing=digest(timing) if timing else None,gap_only=gap_only,source=digest(checkpoint),memory=digest(memory) if memory else None,network=digest(network) if network else None,
                dynamics=digest(dynamics) if dynamics else None,
                physical=physical,solo=solo,extra_loops=extra_loops,
                contact=digest(contact_network) if contact_network else None,
                slot=slot,tasks=tasks,glide=True,vision=ck['vision'],first=first)
    if retarget:
        spec.update(retarget=digest(retarget),allowance_s=updated['allowance_s'],
                    original_proposals=original_proposals)
        if baseline_from:
            import os
            from report_track_memory import check_reference
            check_reference(json.loads(json.dumps(spec)),baseline_from)
            spec['baseline_from'] = os.path.relpath(baseline_from.resolve(),out)
    if speed_change:
        spec.update(speed_change=digest(speed_change))
    if course:
        spec.update(course=digest(course),body=digest(Path(ck['body'])))
    if learn_speed:
        spec.update(learn_speed=True,drag_scale=drag_scale)
    if propulsion:
        from propulsion_trial import run_trial
        if controller is not None:
            spec['controller'] = controller
            if transfer:
                spec['transfer'] = transfer
            if varied_water:
                spec['varied_water'] = True
            if student_weights:
                spec.update(student_file=str(student_weights.resolve()), student_sha256=digest(student_weights))
            if experience:
                spec.update(experience=1, stop_at_impact=True)
            if replay_from:
                spec['replay_from'] = str(replay_from.resolve())
        spec.update(surge=digest(propulsion),coral=coral,rotating=rotating)
        if rotation_seconds is not None:
            spec['rotation_ticks'] = spin_steps
        decision = None
        if arrival:
            from arrival import restore as load_arrival
            decision,meta = load_arrival(arrival,spec)
            spec.update(arrival=digest(arrival),pulse_only=pulse_only)
            seen.update(meta['training'])
            seen.update(meta['validation'])
        outline = trained = None
        if boundary:
            from boundary import restore as load_boundary
            outline,meta = load_boundary(boundary,spec['source'],spec['vision'])
            spec.update(boundary=digest(boundary),pulse_only=pulse_only)
            seen.update(meta['training'])
            seen.update(meta['validation'])
        if boundary_world:
            newer = torch.load(boundary_world,map_location='cpu',weights_only=True)
            validate_boundary_world(newer,spec,ck['passes'])
            # Only transfer the updated world. Keep gaze, memory, steering
            # and the external planner identical in both evaluation arms.
            trained = dict(models(newer))['world']
            seen.update(newer['boundary_training_seeds'])
            spec.update(boundary_world=digest(boundary_world),world_updates=newer['counters'][1])
        hybrid = None
        if hybrid_world:
            from hybrid import validate
            improved = torch.load(hybrid_world,map_location='cpu',weights_only=True)
            validate_boundary_world(improved,spec,ck['passes'])
            rim = improved['rim_state']
            if ('hybrid' not in rim or 'hybrid' in newer['rim_state']
                    or improved['counters'][1]<=newer['counters'][1]
                    or not set(newer['boundary_training_seeds'])<=set(improved['boundary_training_seeds'])):
                raise ValueError('Expected a hybrid continuation of the learned-only world')
            selector = validate(rim['hybrid'],spec['boundary_world'],rim)
            hybrid = selector,dict(models(improved))['world']
            seen.update(improved['boundary_training_seeds'])
            seen.update(rim['hybrid']['seeds'])
            if rotation_study:
                spec['rotation_study'] = True
            elif rotating and legacy_rotation:
                spec['legacy_rotation'] = True
            spec.update(hybrid_world=digest(hybrid_world),hybrid_hash=rim['hybrid_hash'],
                        hybrid_updates=improved['counters'][1])
        if rotation_panel:
            if hybrid is None:
                raise ValueError('Use the hybrid world for a rotating panel')
            spec.update(rotation_panel=rotation_panel,rotation_repeats=repeats)
            if contact_study:
                spec.update(contact_study=True,stop_at_impact=True)
            if rotation_timing:
                from tilted_contact import load_timing
                timing_model = load_timing(rotation_timing,spec)
                spec.update(rotation_timing=timing_model,rotation_timing_hash=digest(rotation_timing))
                seen.update(timing_model['training_seeds'])
            if rotation_panel=='steering':
                spec.update(steering_study=True,stop_at_impact=True)
                if steering_model:
                    from contact_feedback import load_model
                    model_data = load_model(steering_model,spec)
                    spec.update(steering_model=model_data,steering_hash=digest(steering_model))
                    seen.update(model_data['training_seeds'])
                    if decision_manifest:
                        from decision_panel import configure as configure_panel
                        if decision_part.startswith('window-'):
                            if decision_part.startswith('window-adv-'):
                                from advantage_panel import configure as configure_window
                            else:
                                from window_panel import configure as configure_window
                            configure_window(spec,decision_manifest,decision_part[7:],decision_rule)
                        else:
                            configure_panel(spec,decision_manifest,decision_part,decision_rule)
        return run_trial(ck,planners['timing'],travel,correction,trim,policy,model,vision,
                         out,spec,seen,propulsion,speed_cases(first,repeats,seen),decision,outline,trained,hybrid)
    (out/'experiment.json').write_text(json.dumps(spec,indent=2))
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}")
    if mem[:4]==b'COL1':
        raise RuntimeError('Slot busy')
    flags = [f'-DragScale={drag_scale}'] if learn_speed else []
    worker = start(slot,out,swim_crossing=True,vision=vision,
                   extra_flags=['-DirectionalReefs','-EightRoutes','-MultiReef','-OpenWater','-ReefPath=crossings' if crossings else '-ReefPath=curriculum',*flags])
    env = Colony(buffer=mem,timeout=420)
    try:
        if control_priority:
            raise_priority()
        env.read()
        projection.check_worker(slot,vision,out/f'worker-{slot}.log')
        if learn_speed:
            from school import check_drag
            check_drag(out/f'worker-{slot}.log',drag_scale)
        for i,(seed,path,shape) in enumerate(tasks):
            arms = ['current','joint'] if network else ['current']
            if (i//2+i%2+i//10)%2:
                arms.reverse()
            if solo:
                arms=['joint']
            if contact_network:
                arms=['current','joint','contact']
                arms=arms[i%3:]+arms[:i%3]
                if (i//3)%2:
                    arms.reverse()
            if dynamics:
                arms = list(('ABDC','BCAD','CDBA','DACB')[i%4])
            if memory:
                arms = ['current','D','memory']
                arms = arms[i%3:]+arms[:i%3]
                if (i//3)%2:
                    arms.reverse()
            if gap_only:
                arms = ['baseline','timing'] if timing else ['D','memory']
                if replan:
                    arms = ['timing','replan']
                if (i+i//2)%2:
                    arms.reverse()
            if adaptive:
                if i and i%6==0:
                    rng.shuffle(orders)
                arms = orders[i%6]
            if crossings:
                arms = ['timing','strategic'] if strategic else ['timing']
                if commitment:
                    arms = ['strategic','committed']
                if retarget:
                    arms = ['retarget'] if baseline_from else ['strategic','retarget']
                if speed_change:
                    arms = ['retarget','motion']
                if learn_speed or course:
                    arms = ['retarget','water' if learn_speed else 'course']
                if (i+i//2)%2:
                    arms.reverse()
            for arm in arms:
                torch.manual_seed(seed)
                np.random.seed(seed)
                if arm=='joint':
                    from joint_intercept import History
                    head.history = History()
                if arm=='contact':
                    touch.reset()
                selected = touch if arm=='contact' else head if arm=='joint' else None
                if dynamics and arm!='current':
                    from joint_intercept import History
                    selected = planners[arm]
                    selected.history = History()
                    if arm in ('strategic','committed'):
                        selected.strategy = Strategy(eta,commitment=arm=='committed')
                    if arm in ('retarget','course','water'):
                        selected.strategy = Strategy(eta if original_proposals else travel,retarget=correction)
                    if arm=='motion':
                        selected.strategy = Strategy(travel,retarget=correction,motion=motion)
                    if arm=='adaptive':
                        selected.selector = Selector()
                    if arm in ('replan','adaptive'):
                        selected.trace = Trace()
                    if hasattr(selected,'timing'):
                        selected.window = Window()
                    if hasattr(selected,'memory'):
                        selected.memory.reset()
                state = dict(ck,_beacon=shape,_joint=selected,_touch=physical,
                             _parallel_drives=parallel_drives and (crossings or adaptive or arm=='replan'))
                if course and (learn_speed or arm=='course'):
                    state['_course_net'] = trim
                if learn_speed:
                    state['_learn_speed'] = arm=='water'
                result = swim(env,state,policy,model,seed,out/f'{seed}-{arm}.json',4)
                rec = dict(arm=arm,path=path,shape=shape,**result)
                with (out/'swims.jsonl').open('a') as log:
                    print(json.dumps(rec),file=log)
                print(i,path,shape,arm,result['arrival'],round(result['closest'],3),result['drive']['glide'],flush=True)
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--network',type=Path)
    p.add_argument('--first',type=int,default=611)
    p.add_argument('--repeats',type=int,default=2)
    p.add_argument('--physical',action='store_true')
    p.add_argument('--solo',action='store_true')
    p.add_argument('--extra-loops',type=int,default=0)
    p.add_argument('--memory',type=Path)
    p.add_argument('--timing',type=Path)
    p.add_argument('--replan',type=Path)
    p.add_argument('--collect-crossings',action='store_true')
    p.add_argument('--strategic',type=Path)
    p.add_argument('--learn-speed',action='store_true',help='Compare fixed and online resistance forecasts')
    p.add_argument('--drag-scale',type=float,default=1.,help='Simulator only, scales translational drag')
    p.add_argument('--course',type=Path,help='Compare pectoral course holding with continuous aim')
    p.add_argument('--speed-change',type=Path,help='Pair continuous aim with the learned motion forecast')
    p.add_argument('--retarget',type=Path,help='Compare continuous aim using a resumed travel predictor')
    p.add_argument('--original-proposals',action='store_true',
                   help='Ablation using the old ETA to schedule but the updated ETA to recheck')
    p.add_argument('--baseline-from',type=Path,
                   help='Repeat candidate only and verify against a matching full paired trial')
    p.add_argument('--commitment',action='store_true',
                   help='Compare original and same-deadline crossing checks')
    p.add_argument('--adaptive',action='store_true')
    p.add_argument('--parallel-drives',action='store_true')
    p.add_argument('--control-priority',action='store_true',help='Above-normal Windows scheduling for this controller process only')
    p.add_argument('--gap-only',action='store_true',help='Pair D with memory active only during missing stereo fixes')
    p.add_argument('--dynamics',type=Path,help='Shared motor model for the four-way experiment')
    p.add_argument('--contact-network',type=Path)
    p.add_argument('--propulsion',type=Path,help='Run the four-arm actuator and planner comparison')
    p.add_argument('--controller',choices=('teacher','shadow','student'),
                   help='Audit the planner, also observe a silent probe, or drive with the Phase 0 probe alone')
    p.add_argument('--experience', action='store_true',
                   help='Record whole rotating-target lessons through first contact, including the final observation')
    p.add_argument('--student-weights', type=Path,
                   help='Use the Phase 1 actor and critic instead of the diagnostic probe')
    p.add_argument('--transfer', choices=('drive','joint','corrections'),
                   help='Student drive only, all movement with existing gaze, or collect assisted teacher labels')
    p.add_argument('--varied-water', action='store_true',
                   help='Pair normal, low and high resistance with steering lag on the four rotation cases')
    p.add_argument('--replay-from',type=Path,
                   help='Read a matching live trial instead of starting Unreal. Use a new output folder.')
    p.add_argument('--coral',action='store_true',help='Keep the reef and use the eight-route planner')
    p.add_argument('--pulse-only',action='store_true',help='Run only minimum and medium paired arrival trials')
    p.add_argument('--hybrid-world',type=Path,help='Compare previous full acquisition with hybrid continuation')
    p.add_argument('--boundary-world',type=Path,help='Use the resumed world model in the vision arm only')
    p.add_argument('--boundary',type=Path,help='Compare full acquisition and learned contours against current vision')
    p.add_argument('--arrival',type=Path,help='Compare learned first contact against the adaptive controller')
    p.add_argument('--rotation-seconds',type=float,help='Duration in 50 ms steps, default 67.75 s for painted spheres')
    p.add_argument('--rotation-period',type=float,help='Seconds per turn in tenths up to 25.5')
    p.add_argument('--rotation-path',choices=['fixed','horizontal','vertical','diagonal'])
    p.add_argument('--decision-manifest',type=Path)
    from advantage_panel import PARTS as ADV_PARTS
    from window_panel import PARTS
    p.add_argument('--decision-part',choices=('collect-a','collect-b','compare','validate',
                                             'window-adv-motor','window-adv-sweep','window-adv-fast',*('window-'+part for part in PARTS+ADV_PARTS)))
    p.add_argument('--decision-rule',type=Path)
    p.add_argument('--steering-model',type=Path,help='Compare a frozen steering/contact predictor with the combined fish')
    p.add_argument('--rotation-panel',choices=('oblique','oscillating','steering'),help='Angled spin in place or translating painted spheres and rings')
    p.add_argument('--rotation-timing',type=Path,help='Fit from separate oblique first-touch trials')
    p.add_argument('--contact-study',action='store_true',help='Cross swept contact and surface steering on moving marks')
    mode = p.add_mutually_exclusive_group()
    mode.add_argument('--legacy-rotation',action='store_true',help='Reproduce earlier paired surface-tracker comparisons')
    mode.add_argument('--rotation-study',action='store_true',help='Cross persistent rotation memory with launch scheduling on the frozen hybrid')
    mode.add_argument('--previous-rotation',action='store_true',help='Use the earlier hybrid contact planner')
    p.add_argument('--rotating',action='store_true',help='Rotating painted sphere with predictive interception')
    p.add_argument('--slot',type=int,default=8)
    args=p.parse_args()
    previous=vars(args).pop('previous_rotation')
    period=vars(args).pop('rotation_period')
    path=vars(args).pop('rotation_path')
    study=any((previous,args.legacy_rotation,args.rotation_study,args.rotation_panel,
               args.rotation_timing,args.controller,args.experience,args.transfer,args.varied_water,
               args.contact_study,args.coral,args.arrival,args.replay_from,args.steering_model,
               args.student_weights,args.decision_manifest,args.decision_part,args.decision_rule,
               args.pulse_only))
    if args.rotating and not study:
        from autonomous.rotate import launch
        launch(args.out,speed_cases(args.first,args.repeats,set()),args.slot,args.rotation_seconds,period,path)
    else:
        if period is not None or path or (previous and not args.rotating):
            p.error('Use rotation period and path only on ordinary rotating sphere runs')
        run(**vars(args))
