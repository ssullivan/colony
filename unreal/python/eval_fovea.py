"""Paired, exploration-free navigation on an isolated school slot."""
import argparse
import projection
import json
import mmap
from pathlib import Path
import time
import torch
import control_fast as fast
from bridge import Colony,SIZE,U32
import numpy as np
from check_targets import panel
from school import ROOT,Fish,start
from decision import Decision
from reliability import Reliability
from active import Scout,fan,evidence
from obstacle import Obstacle
from online_study import Policy
from world import World,plan,guarded_plan
from glide import enabled as glide_enabled
from trials import PROFILES
from pursuit import Pursuit
from motion import orient_route,restore_motion
from gaze import restore_gaze
from attention import Scheduler
from curriculum import Curriculum,MIX
from autonomous.contracts import Request
from autonomous.controller import DecisionAudit, escape_direction


# Existing Beacon.cpp forms. A common vertical stripe, one appearance per pair.
ROUTE_FORMS = (1,2,5,6,7,10,11,15)


def route_code(index):
    return 1+12*ROUTE_FORMS[index%len(ROUTE_FORMS)]+2


def models(ck):
    for key in ("control","world"):
        model = World()
        model.restore(ck[key])
        model.passes = ck["passes"]
        yield key,model.eval()


def _teacher_request(f, model, policy, motion, guidance, pursuit, x, s, stable, body,
                     updates, joint, precompute, glide):
    """All route and candidate selection lives on the teacher side of the boundary."""
    # Route is the starting sequence of pitch and yaw rates. Motion and
    # pursuit can bend that sequence before World compares nearby paths.
    # The leading dimension of one is a batch containing just this fish.
    route = orient_route(motion, stable[None], f.route(body, policy)[None], s[None], [f])[0]
    proposal = route
    if guidance:
        suppress = f.escape.phase or (f.decision is not None and not f.focus.pursue)
        proposal = guidance.guide(route, f.t, f.climb, s[19:], suppress)
    if f.lateral:
        f.stepper.steer(f)
    risk = None
    speed = torch.tensor([f.speed]) if joint else None
    if pursuit == "guarded":
        # Guarded pursuit evaluates the original and changed routes. The
        # pilot must see whichever route won when compensating for delay.
        requests,choice,scores,chosen,ok,old,new = guarded_plan(
            model,x[None],s[None],route[None],proposal[None],f.previous[None],
            updates,f.drift[None],speed=speed)
        if guidance.rate.abs().max()>1e-6:
            risk = dict(original=old[0].tolist(),proposed=new[0].tolist(),accepted=bool(ok[0]))
        route = chosen[0]
        if not ok[0]:
            guidance.rate.zero_()
    else:
        route = proposal
        requests,choice,scores = plan(model,x[None],s[None],route[None],f.previous[None],
                                     updates,f.drift[None],speed=speed,
                                     passages=[f.map] if f.map is not None else None,timing=[f.interception],
                                     embedding=f.embedding,precompute=precompute,glide=glide)
    if f.audit:
        f.audit.owners.update(
            route='directional_policy' if f.router is not None else 'Fish.route',
            pursuit='Pursuit' if guidance else None,
            candidates='guarded_plan' if pursuit == 'guarded' else 'World.plan',
            passage='Passage.adjust' if f.map is not None and joint and pursuit != 'guarded' else None)
    # These two columns are the right and left heading candidates in World.
    # A student has no score table and must never silently rely on this vote.
    prefer_right = bool(scores[0, 3] > scores[0, 4])
    return requests[0], route, prefer_right, choice[0], risk


@torch.inference_mode()
def swim(env,ck,policy,model,seed,trace=None,stage=1,pursuit=None,motor=None,capture=False):
    f = Fish(ck["body"],model.retina is not None,model.horizon,
             discount_clearance=ck.get("discount_clearance",False),
             passage=ck.get("passage",False) and ck.get("intercept",False) and model.lead is not None and ck.get("gaze") is not None,
             intercept=ck.get("intercept",False) and model.lead is not None and ck.get("gaze") is not None)
    learn_speed = ck.get('_learn_speed',ck.get('learn_speed',False))
    if ck.get('surge_weights'):
        from course_hold import body_hash
        from surge import restore as load_surge
        from envelope import Envelope
        if ck.get('_experiment') is not None or not learn_speed:
            raise ValueError('Expected a bare control checkpoint for a propulsion comparison')
        if body_hash(ck['surge_weights'])!=ck['surge_hash']:
            raise ValueError('Propulsion weights changed since training')
        net = load_surge(ck['surge_weights'],ck['body'])
        f.pilot.envelope = f.pilot.speed_estimate = Envelope(f.pilot,net,True)
    elif learn_speed:
        from speed_estimate import SpeedEstimate
        f.pilot.speed_estimate = SpeedEstimate(f.pilot.net)
    experiment = ck.get('_experiment')
    if experiment is not None:
        from envelope import Envelope
        from propulsion_trial import publish
        estimate = Envelope(f.pilot,experiment['policy'],experiment['planning'])
        estimate.fast_launch = experiment.get('fast_launch',False)
        f.launch_overlap = experiment.get('launch_overlap',False)
        f.launch_prefit = experiment.get('launch_prefit',False)
        f.pilot.envelope = estimate
        if estimate.planning:
            f.pilot.speed_estimate = estimate
    f.open_water = ck.get("_open_water",False)
    f.joint_intercept = ck.get("_joint")
    f.native = ck.get("native_retina",False)
    f.router = ck.get("_router")
    f.interception_config = ck.get('_interception')
    f.vision = projection.Vision(**ck["vision"]) if ck.get("vision") else None
    if f.router is None and ck.get("route_weights"):
        from directional_policy import load
        f.router = load(ck["route_weights"],f.vision)
    model.matched = bool(f.vision and f.vision.encoder == "matched")
    mode = experiment.get('controller') if experiment else None
    transfer = experiment.get('transfer') if experiment else None
    audit = f.audit = DecisionAudit(mode, model, experiment.get('student'),
                                    experiment.get('ticks', 215), transfer) if mode else None
    independent = mode == 'student'
    # Assisted collection asks for labels even when the student supplies every movement.
    consult_teacher = not independent or transfer in ('drive', 'corrections')
    use_gaze = consult_teacher or transfer == 'joint'
    f.visual_odometry = f.passage and ck.get("odometry",False)
    if f.native and (not f.visual_odometry or not f.vision or f.vision.mode!="warped"):
        raise ValueError("Native perception requires the warped odometry checkpoint")
    if ck.get("reliability"):
        f.reliability = Reliability(ck["reliability"])
    if ck.get("descriptor") is not None:
        if not f.visual_odometry:
            raise ValueError("Descriptors require stereo odometry")
        from descriptor import Descriptor
        f.descriptor = Descriptor(ck["descriptor"]).eval()
    if ck.get("reef") is not None:
        if not f.visual_odometry:
            raise ValueError("Reef recognition requires stereo odometry")
        from reef_observer import ReefObserver
        f.reef = ReefObserver(ck["reef"], ck.get("reef_assist", False))
    f.coordinate = bool(ck.get("coordinate"))
    f.lateral = bool(ck.get("pectoral"))
    course = None
    if ck.get('_course_net') is not None or ck.get('course_weights'):
        from course_hold import CourseHold,load_course,body_hash
        net = ck.get('_course_net')
        if net is None:
            if body_hash(ck['course_weights'])!=ck['course_hash']:
                raise ValueError('Course weights changed since training')
            net = load_course(ck['course_weights'],ck['body'])
        course = CourseHold(net)
    f.refine = bool(ck.get('refine'))
    f.mapping = bool(ck.get("mapping") and f.visual_odometry)
    f.reacquire = f.visual_odometry and ck.get("reacquire",False)
    from tracker_control import configure, DEFAULT
    configure(f,ck.get("tracker","current"),ck.get("tracker_weights") or DEFAULT,ck.get("_cue"))
    if f.reacquire and ck.get("decision"):
        f.decision = Decision(ck["decision"])
    if f.visual_odometry and ck.get("obstacle"):
        f.obstacle = Obstacle(ck["obstacle"])
    if ck.get("active"):
        if not f.mapping or f.decision is None:
            raise ValueError("Active gaze requires mapping and attention")
        f.scout = Scout(ck["active"])
    f.subpixel = ck.get("subpixel",False)
    motion = restore_motion(ck) if model.retina is not None else None
    gaze = restore_gaze(ck) if model.retina is not None else None
    scheduler = Scheduler(ck["scheduler"]) if gaze and ck.get("scheduler") else None
    if pursuit is None:
        pursuit = ck.get("pursuit",False) if gaze is not None and model.lead is not None else False
    if fast.enabled('encode') and gaze is not None and pursuit!='guarded':
        f.parallel_model = model
    precompute = fast.enabled('drive')
    guidance = Pursuit(extended=pursuit=="extended",level=pursuit=="level") if pursuit else None
    f.predictive = bool(ck.get("predictive"))
    if f.predictive and not (guidance and f.decision and f.reacquire and f.intercept):
        raise ValueError("Predictive pursuit requires pursuit, decision and reacquisition")
    if guidance:
        f.guidance = guidance
    if not consult_teacher:
        # Neither a route preview nor a delayed pursuit update may sneak
        # into the pilot when testing the student on its own.
        guidance = scheduler = f.router = f.joint_intercept = None
        f.lateral = False
    diagnostic = []
    frames = []
    excursions = []
    modes = []
    tracked = predicted = 0
    joint = ck.get("joint_drive",False)
    drive_counts = dict(cruise=0,slow=0,brake=0,reverse=0,escape=0)
    combined = 0
    glide = glide_enabled(joint,f.passage,ck.get('glide'))
    if glide:
        if not joint or not f.passage or pursuit=='guarded':
            raise ValueError('Use a joint stereo passage checkpoint with glide')
        drive_counts['glide'] = 0
    task = Curriculum.task(stage,seed)
    if ck.get('_beacon'):
        task = (*task[:2],ck['_beacon'])
    env.panel = panel(*task)
    obs,info = env.reset(seed=seed)
    best = info["distance"]
    limit = experiment.get('ticks',215) if experiment is not None else 215
    lesson = None
    if experiment and experiment.get('experience'):
        from autonomous.capture import Lesson
        lesson = Lesson(limit, model.horizon)
    swim_started = time.perf_counter()
    while f.t<limit and f.elapsed<(limit if ck.get("_touch") else 285):
        started = time.perf_counter()
        if audit:
            audit.begin()
        if learn_speed:
            f.pilot.speed_estimate.observe(obs['sensors'])
        if experiment is not None:
            estimate.observe(obs['sensors'])
        if not independent and ck.get('_parallel_drives') and glide and torch.is_inference_mode_enabled():
            from drive_response import FrameDrives
            f.map.frame_drives = FrameDrives(f.pilot,obs['sensors'][11])
        if use_gaze:
            x,s,stable,body = f.look(obs,env,gaze,scheduler)
        else:
            x,s = f.student_observation(obs,env)
        if model.lead is not None and use_gaze:
            tracked += int(s[23]>.15)
            predicted += int(s[23]>.15 and s[24]>0)
        if scheduler is not None:
            modes.append(f.attention.mode)
        if gaze is not None:
            excursions.append(float(s[15:17].norm()))
        planning = time.perf_counter()
        if audit:
            audit.observe(x, s, f.embedding)
        if not consult_teacher:
            selected = audit.proposed
            route = risk = choice = None
        else:
            row, route, prefer_right, choice, risk = _teacher_request(
                f, model, policy, motion, guidance, pursuit, x, s, stable, body,
                ck['counters'][1], joint, precompute, glide)
            selected = Request.from_world(row)
            if audit:
                selected = audit.select(selected)
        if independent:
            prefer_right = escape_direction(obs['sensors'])
        planned = time.perf_counter()

        # Capture what the controller wanted separately from what the
        # emergency reflex let through. Never imitate a forced retreat as
        # though it were the planner's preferred approach to a target.
        escape = f.escape.step(obs['sensors'], f.pilot, prefer_right)
        if escape is None:
            applied = selected
            if consult_teacher:
                # The student's actual turn determines how far the fish
                # has drifted from the teacher's intended route.
                rates = route.new_tensor([applied.pitch_rad_s, applied.yaw_rad_s]) if transfer == 'corrections' else row[:2]
                f.previous = rates - route[0]
                f.drift += .05 * f.previous
        else:
            f.previous.zero_()
            applied = Request.from_escape(escape)
        preview = route if escape is None and transfer != 'corrections' else None
        cmd = applied.pilot_command()
        f.speed, passive = applied.speed_mps, applied.glide
        if escape is None:
            drive_mode = ("glide" if passive else "reverse" if f.speed<0 else "brake" if f.speed==0 else
                          "slow" if f.speed<1.5 else "cruise")
            drive_counts[drive_mode] += 1
            combined += int(drive_mode!="cruise" and min(map(abs,cmd[2:]))>.01)
        else:
            drive_counts["escape"] += 1
        if f.lateral or course is not None:
            f.stepper.send(env,escape is not None,course,obs['sensors'],cmd[3])
        if guidance:
            guidance.commit(escape is not None)
        if trace is not None and model.lead is not None:
            if capture and (f.elapsed<85 or f.visual_odometry):
                frames.append(obs["eyes"].copy())
            diagnostic.append(dict(lock=f.guidance.visual_lock if f.predictive else 0,reef=f.reef.status if f.reef else None,sidestep=f.stepper.stats,sensing=f.lookout.stats,focus=f.focus.mode if f.decision else None,passage=f.map.stats if f.map is not None else None,risk=risk,t=f.t,turn=PROFILES[f.climb][2],track=s[19:].tolist(),
                                   ack=U32.unpack_from(env.mem,136)[0],pose=list(env.eye_pose),
                                   sensors=obs["sensors"].tolist(),intercept=f.memory is not None and f.memory.point is not None,
                                   drift=f.drift.tolist(),route=route[0].tolist() if route is not None else None,
                                   guidance=guidance.rate.tolist() if guidance else [0.,0.],
                                   command=cmd[2:],speed=f.speed,escape=escape is not None,
                                   choice=int(choice) if choice is not None else None,distance=info["distance"]))
        action = f.escape.guard(f.pilot.command(obs["sensors"],cmd,preview,glide=passive))
        if audit and diagnostic:
            diagnostic[-1]['decision'] = audit.record(f, env, selected, applied, preview, course)
            if lesson is not None:
                lesson.record(model, x, s, f.embedding, preview, info['seconds'], audit.encoded)
            if not consult_teacher:
                diagnostic[-1]['prediction'] = {}
        if diagnostic and learn_speed:
            diagnostic[-1]['water'] = f.pilot.speed_estimate.stats()
        if diagnostic and course is not None:
            diagnostic[-1]['course'] = course.stats
        if (glide or audit) and diagnostic:
            diagnostic[-1]['glide'] = passive
        if motor is not None:
            action = motor.apply(action)
        if audit and audit.student:
            audit.student.sent(applied, action, env.sway)
        if diagnostic:
            if f.interception is not None:
                diagnostic[-1]['prediction'] = f.interception.meta
                diagnostic[-1]['observation_clock'] = started
            diagnostic[-1].update(direction=f.direction,direction_scores=f.direction_scores,passage_range=f.exit_aim.range if f.router is not None else None,tracking=f.tracking,action=list(map(float,action)),
                                  planning_ms=1000*(planned-planning),
                                  perception_ms=1000*(planning-started),
                                  age=f.odom.tick-f.odom.recognition.last if f.reacquire else None)
        if f.pilot.envelope is not None:
            f.pilot.envelope.sent(action[0],env.sway)
        if experiment is not None:
            diagnostic[-1].update(capability=estimate.stats(),position=f.odom.x.tolist(),
                                  steering_gain=f.pilot.adapter.gain,fin=float(env.sway))
        issued = time.perf_counter()
        if diagnostic and f.interception is not None:
            diagnostic[-1]['command_clock'] = issued
        obs,_,arrival,_,info = env.step(action)
        if diagnostic and f.odom is not None:
            if f.descriptor is not None and f.odom.tick%3==0:
                diagnostic[-1]["descriptor_updates"] = int(f.odom.adjusted.sum())
            diagnostic[-1]["contacts_after"] = info["hits"]
            if f.coordinate:
                diagnostic[-1]["fix"] = f.spatial.inspect.fix.stats
            if f.refine:
                o = f.odom
                target_cell = f.spatial.inspect.target
                diagnostic[-1]["viewpoint"] = dict(body=o.x.tolist(),right=o.R[:,1].tolist(),
                    camera=(o.x+o.R@o.mount).tolist(),
                    cell=None if target_cell is None else target_cell.tolist())
            if f.refine and f.odom.tick in (30,60,90,120,150):
                diagnostic[-1]["detail"] = f.spatial.inspect.detail.tolist()
            if f.spatial is not None and f.odom.tick%3==0 and f.scout is None:
                # Passive measurement for matched comparison, after issuing control.
                o = f.odom
                grid = f.spatial.grids[1]
                keys = np.floor((fan@o.R.T+o.x)/grid.size).astype(np.int32)
                diagnostic[-1]["sensing"] = dict(matches=len(o.scans[0]),
                    coverage=float(evidence(grid,keys,o.tick).mean()))
            identity = f.odom.recognition
            if identity is not None:
                diagnostic[-1].update(search=f.attention.mode=="search",
                                      confirmed=None if identity.confirmed is None else identity.confirmed.tolist(),
                                      returns=identity.returns,near=identity.near)
            diagnostic[-1].update(control_ms=1000*(issued-started),cycle_ms=1000*(time.perf_counter()-started),
                                  landmarks=f.odom.landmarks,refined=f.odom.refined,
                                  motion=f.odom.state,target_speed=f.odom.speed,
                                  observed=None if f.odom.observed is None else f.odom.observed.tolist())
            if experiment is not None and not experiment.get('replay') and f.elapsed%3==0:
                publish(experiment,seed,diagnostic,frames[-1] if frames else None)
            if ck.get("_monitor") is not None:
                from tracker_view import publish
                publish(ck["_monitor"],frames[-1],seed,ck.get("_display",f.tracker),diagnostic[-1],info["hits"])
        if motor is not None:
            motor.score(f.pilot,obs["sensors"])
        if scheduler is not None:
            f.attention.outcome(scheduler,torch.tensor(env.eye_pose))
        f.elapsed += 1
        f.t += int(f.escape.phase==0)
        best = min(best,info["distance"])
        # The open-water factorial ends on physical collision, regardless
        # of paint. Only the offline worker log can award a marked hit.
        if experiment is not None and experiment.get('stop_at_impact') and info['hits']:
            break
        if arrival and not ck.get("_touch"):
            break
    # Timed swims run the entire horizon. Only the offline impact audit can score them.
    arrival = None if ck.get("_touch") else bool(arrival)
    measurements = {}
    if audit:
        measurements = dict(controller=mode, override_ticks=audit.overrides, teacher_calls=audit.teacher_calls,
                            elapsed_s=time.perf_counter()-swim_started, optics=list(env.optics))
    if trace is not None and (scheduler is not None or diagnostic):
        if lesson is not None:
            lesson.save(trace, obs, env, info['seconds'])
        if frames:
            np.save(trace.with_suffix(".npy"),frames)
        trace.write_text(json.dumps(dict(seed=seed,beacon=task[2],diagnostic=diagnostic,modes=modes,excursions=excursions,
                                         arrival=arrival,contacts=info["hits"])))
    return dict(**measurements,seed=seed,task=task,tracked=tracked,predicted=predicted,target_ticks=modes.count("target"),path_ticks=modes.count("path"),
                returns=sum(a=="target" and b=="path" for a,b in zip(modes,modes[1:])),
                drive=drive_counts,combined=combined,intercept_ticks=sum(row["intercept"] for row in diagnostic) if diagnostic else modes.count("intercept"),
                clean=None if arrival is None else bool(arrival and not info["hits"]),hits=info["hits"],
                arrival=arrival,ticks=f.elapsed,closest=best,peak_gaze=max(excursions,default=0.))


def factor_order(row):
    # Williams square balances execution position and immediate predecessors.
    return [(row+j)%4 for j in (0,1,3,2)]


def evaluate(checkpoint,count,ablate=False,compare_eyes=False,learned_only=False,first=5103001,mixed=False,against=None,moving=False,gaze_weights=None,slot=8,pursuit=None,swap_appearance=False,swim_crossing=False,ablate_intercept=False,intercept=False,legacy_intercept=False,discount_clearance=None,subpixel=None,odometry=None,reacquire=None,decision=None,obstacle=None,mapping=None,active=None,refine=None,lateral=None,coordinate=None,descriptor=None,descriptor_weights=None,reef_weights=None,reef_assist=False,predictive=None,challenges=False,native_retina=None,tracker=None,tracker_weights=None,watch_tracker=False,directional_reefs=False,eight_routes=False,route_weights=None,compare_routes=False,route_shapes=False,multi_reef=False,targets='sphere',target_path='wander',objective='pursuit',size=None,interceptor=None,pulse_offset=0.,factorial=None,timing_trial=False,glide=None,**vision_args):
    torch.set_num_threads(1)
    if timing_trial and factorial is None:
        raise ValueError('Specify a balanced order with --factorial')
    if factorial is not None:
        if not multi_reef or against or interceptor or tracker not in (None,'current'):
            raise ValueError('Factorial trials require one multi-reef checkpoint and its own detector')
        against,compare_routes,tracker = checkpoint,True,'current'
    if multi_reef:
        eight_routes = True
        if route_shapes:
            raise ValueError('Use --targets for multi-opening reefs')
    if (targets!='sphere' or target_path!='wander') and not multi_reef:
        raise ValueError('Use --multi-reef with --targets or --target-path')
    if not 0<=pulse_offset<=10 or (pulse_offset and target_path not in ('pulse','medium','mediumslow')):
        raise ValueError('Offset requires a pulsing target and 0 to 10 seconds')
    if objective=='timed-touch' and target_path not in ('pulse','medium','mediumslow'):
        raise ValueError('Timed contact requires a pulsing target')
    if objective=='touch' and target_path not in ('fixed','pulse','medium','mediumslow'):
        raise ValueError('Physical contact trials require a stationary target')
    def beacon_for(i):
        if route_shapes:
            return route_code(i)
        ring = targets=='torus' or (targets=='mixed' and i%4 in (1,2))
        if targets=='reverse-mixed':
            ring = i%4 in (0,3)
        return 193 if ring else 0
    if compare_routes and against:
        learned_only = True
    if route_shapes and not (compare_routes and eight_routes):
        raise ValueError("Use --route-shapes with --compare-routes and --eight-routes")
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    from interceptor import configure as setup_interceptor
    detector = torch.load(interceptor,map_location="cpu",weights_only=True) if interceptor else ck.get('rim_state')
    ck['_interception'] = setup_interceptor(detector,objective,size)
    if ck['_interception']:
        if not multi_reef:
            raise ValueError('Use --multi-reef with the stereo interceptor')
        if set(detector['seeds']).intersection(first+i*75653 for i in range(count)):
            raise ValueError('Detector training or validation seed in trial')
    directional_reefs = directional_reefs or eight_routes
    if directional_reefs:
        if challenges or mixed or moving or swap_appearance:
            raise ValueError("Select one reef challenge family")
        swim_crossing = True
    if challenges and not swim_crossing:
        raise ValueError("Use --swim-crossing with --challenges")
    cfg = projection.resolve(ck, **vision_args)
    ck["vision"] = projection.asdict(cfg)
    if native_retina is not None:
        ck["native_retina"] = native_retina
    if cfg.encoder != "uniform" and not any(k.startswith("retina.") for k in ck["world"]):
        raise ValueError("A packed encoder requires trained retinal weights")
    if predictive is not None:
        ck["predictive"] = predictive
    if reef_weights:
        ck["reef"] = torch.load(reef_weights, map_location="cpu", weights_only=True)
    if reef_assist and ck.get("reef") is None:
        raise ValueError("Missing reef classifier")
    ck["reef_assist"] = reef_assist
    if descriptor_weights:
        ck["descriptor"] = torch.load(descriptor_weights,map_location="cpu",weights_only=True)
    if descriptor is False:
        ck["descriptor"] = None
    elif descriptor and not ck.get("descriptor"):
        raise ValueError("No descriptor weights")
    if refine is not None:
        ck["refine"] = refine
    ck["pectoral"] = lateral if lateral is not None else bool(ck.get("pectoral") and ck.get("refine"))
    ck["coordinate"] = coordinate if coordinate is not None else bool(ck.get("coordinate") and ck["pectoral"])
    if ck["coordinate"] and not ck["pectoral"]:
        raise ValueError("Coordinated fixation requires lateral inspection")
    if ck["pectoral"] and (not ck.get("refine") or pursuit=="guarded"):
        raise ValueError("Lateral inspection requires refinement and the passage planner")
    if ck.get("refine") and (active is False or not ck.get("active") or not ck.get("reliability")):
        raise ValueError("Refinement requires calibrated active mapping")
    if active is False:
        ck["active"] = None
    elif active and not ck.get("active"):
        raise ValueError("No trained gaze sampler")
    if mapping is not None:
        ck["mapping"] = mapping
    if obstacle is False:
        ck["obstacle"] = None
    elif obstacle and not ck.get("obstacle"):
        raise ValueError("Missing obstacle weights")
    if decision is False:
        ck["decision"] = None
    elif decision and not ck.get("decision"):
        raise ValueError("No learned decision weights in checkpoint")
    if reacquire is not None:
        if reacquire and odometry is False:
            raise ValueError("Reacquisition requires odometry")
        ck["reacquire"] = reacquire
        if reacquire:
            odometry = True
    if odometry is not None:
        if not learned_only or not ck.get("passage") or legacy_intercept or ablate_intercept:
            raise ValueError("Use --learned-only with an active stereo planner")
        ck["odometry"] = odometry
    if subpixel is not None:
        if not learned_only or not ck.get("passage") or legacy_intercept or ablate_intercept:
            raise ValueError("Use --learned-only with an active stereo planner")
        ck["subpixel"] = subpixel
    if discount_clearance is not None:
        if not learned_only or not ck.get("passage"):
            raise ValueError("Use --learned-only with a stereo trajectory checkpoint")
        ck["discount_clearance"] = discount_clearance
    if legacy_intercept:
        if not learned_only or not ck.get("passage"):
            raise ValueError("Use --learned-only with a stereo trajectory checkpoint")
        ck["passage"] = False
    if ck.get("passage") and pursuit=="guarded":
        raise ValueError("Guarded pursuit and stereo trajectory scoring are separate planner modes")
    if intercept:
        if not learned_only or ck.get("gaze") is None or "lead.inject.weight" not in ck["world"]:
            raise ValueError("Interception requires --learned-only with gaze and anticipation")
        ck["intercept"] = True
    if ablate_intercept:
        if not learned_only or not ck.get("intercept"):
            raise ValueError("Interception ablation needs a predictive checkpoint and --learned-only")
        ck["intercept"] = False
    def configure_glide(state):
        state['glide'] = glide_enabled(state.get('joint_drive'),state.get('passage') and state.get('intercept'),glide)
    configure_glide(ck)
    if gaze_weights:
        if not learned_only or ck.get("gaze") is None:
            raise ValueError("A gaze override requires --learned-only and a trained gaze checkpoint")
        ck["gaze"] = torch.load(gaze_weights,map_location="cpu",weights_only=True)
        print("Using gaze weights",gaze_weights,flush=True)
    pair = list(models(ck))
    if pursuit and (not learned_only or pair[1][1].lead is None):
        raise ValueError("Use --learned-only with an object memory checkpoint")
    if ablate:
        assert ck.get("motion") is not None
        pair = [("off",pair[1][1]),("on",pair[1][1])]
    if compare_eyes or learned_only:
        assert ck.get("gaze") is not None
        pair = [("fixed",pair[1][1]),("learned",pair[1][1])]
    if learned_only:
        pair = pair[1:]
    if against:
        prior = torch.load(against,map_location="cpu",weights_only=True)
        configure_glide(prior)
        before = projection.resolve(prior)
        if before.flags()[1:] != cfg.flags()[1:] or (before.mode=="warped") != (cfg.mode=="warped"):
            raise ValueError("Different camera projections require separate paired worker runs")
        assert ck["nav"]==prior["nav"] and ck["body"]==prior["body"]
        pair = [("before",dict(models(prior))["world"]),("after",pair[-1][1])]
    from tracker_control import DEFAULT, Cue, manifest, digest
    weights = tracker_weights or ck.get("tracker_weights") or DEFAULT
    mode = tracker or ck.get("tracker","current")
    arms = {"development":["current","shadow","temporal"],"paired":["current","temporal"]}.get(mode,[mode])
    route_weights = route_weights or ck.get("route_weights")
    if compare_routes and not route_weights:
        raise ValueError("Specify --route-weights for the candidate")
    if compare_routes and against and (mode!="current" or (prior.get("route_weights") and not multi_reef)):
        raise ValueError("Paired checkpoint comparison requires the original route and current tracker")
    if multi_reef and compare_routes:
        if not against or not prior.get("route_weights"):
            raise ValueError("Multi-opening comparison needs the prior eight-way checkpoint")
        from directional_policy import load
        if digest(prior["route_weights"])!=prior["route_hash"]:
            raise ValueError("Baseline route checkpoint changed")
        prior["_router"] = load(prior["route_weights"],cfg)
        previous_detector = prior.get('rim_state')
        if previous_detector is not None:
            if set(previous_detector['seeds']).intersection(first+i*75653 for i in range(count)):
                raise ValueError('Baseline detector seed in trial')
            prior['_interception'] = setup_interceptor(previous_detector,objective,size)
    if route_weights:
        from directional_policy import load
        if not (learned_only and directional_reefs and ck.get("odometry") and (not against or compare_routes) and len(arms)==1):
            raise ValueError("Use learned-only directional reefs with odometry and one fixed tracker")
        if ck.get("route_weights")==str(route_weights) and ck.get("route_hash")!=digest(route_weights):
            raise ValueError("Route checkpoint changed")
        ck["_router"] = load(route_weights,cfg)
        if ck["_router"].classes != (8 if eight_routes else 4):
            raise ValueError("Route checkpoint and reef direction count must agree")
        ck["route_weights"] = str(route_weights)
        if compare_routes:
            arms = ["current","directional"]
            saved = torch.load(route_weights,map_location="cpu",weights_only=True)
            seen = set(saved["train"]+saved["validation"])
            while saved.get("parent"):
                parent = torch.load(saved["parent"],map_location="cpu",weights_only=True)
                if seen.intersection(parent["train"]+parent["validation"]):
                    raise ValueError("Repeated selector training or validation seed")
                seen.update(parent["train"]+parent["validation"])
                saved = parent
            if seen.intersection(first+i*75653 for i in range(count)):
                raise ValueError("Training or validation seed included in paired trial")
    if len(arms)>1:
        if not (learned_only and swim_crossing and (challenges or directional_reefs) and (not against or compare_routes)):
            raise ValueError("Tracker trials require learned-only challenge crossings")
        if compare_routes and against:
            pair = list(zip(arms,[m for _,m in pair]))
        else:
            pair = [(arm,pair[0][1]) for arm in arms]
    if factorial is not None:
        if detector is None:
            raise ValueError('A stereo detector is required')
        from swim_timing import variant, trial_order
        if timing_trial:
            if set(detector['swim_training']['seeds']).intersection(first+i*75653 for i in range(count)):
                raise ValueError('Swim training or validation seed in evaluation')
            arms = ['shape','stereo','learned']
            orders = [trial_order(factorial+i) for i in range(count)]
        else:
            arms = ['legacy','predictive','stereo','shape']
            orders = [factor_order(factorial+i) for i in range(count)]
        pair = [(name,pair[-1][1]) for name in arms]
        configs = {name:setup_interceptor(variant(detector,name),objective,size) for name in arms}
    if mode != "current":
        if not tracker_weights and ck.get("tracker_hash") not in (None,digest(weights)):
            raise ValueError("Tracker weights changed since training")
        ck["_cue"] = Cue(weights,cfg)
    ck["tracker_weights"] = str(weights)
    ck["tracker"] = mode
    if watch_tracker:
        if not (swim_crossing and ck.get("reacquire") and learned_only):
            raise ValueError("Monitor needs learned-only crossing with reacquisition")
        from tracker_view import channel
        ck["_monitor"] = channel(slot)
    policy = Policy(Path(ck["nav"]),False)
    folder = ROOT/"runs"/f"fovea-eval-{time.time_ns()}"
    folder.mkdir(parents=True)
    (folder/"perception.json").write_text(json.dumps(dict(native_retina=ck.get("native_retina",False),challenges=challenges)))
    (folder/"vision.json").write_text(json.dumps(ck["vision"],indent=2))
    if ck.get("descriptor") is not None:
        torch.save(ck["descriptor"],folder/"descriptor.pt")
    if directional_reefs:
        (folder/"perception.json").write_text(json.dumps(dict(native_retina=ck.get("native_retina",False),
                                                             challenges=False,directional=True,eight_routes=eight_routes)))
    if len(arms)>1:
        manifest(folder,checkpoint,weights,cfg,[first+i*75653 for i in range(count)],arms,slot,directional_reefs)
    if len(arms)>1 and eight_routes:
        path = folder/"trial.json"
        trial = json.loads(path.read_text())
        trial["eight_routes"] = True
        path.write_text(json.dumps(trial,indent=2))
    if compare_routes:
        path = folder/"trial.json"
        trial = json.loads(path.read_text())
        trial['multi_reef'] = multi_reef
        trial['candidate_checkpoint'] = str(checkpoint)
        trial['glide'] = ck.get('glide',False)
        trial['baseline_glide'] = prior.get('glide',False) if against else False
        if trial['glide'] or trial['baseline_glide']:
            trial['code']['glide.py'] = digest(ROOT/'glide.py')
        trial['beacons'] = [beacon_for(i) for i in range(count)]
        if multi_reef:
            trial['baseline_route_hash'] = prior['route_hash']
            trial['target_path'] = target_path
            trial.update(objective=objective,size=size,pulse_offset=pulse_offset,stereo_interceptor=detector is not None)
            trial['attention_modes'] = [s.get('attention_mode','legacy') if s else None
                                        for s in (prior.get('rim_state'),detector)]
            for module in ('interceptor.py','intercept_motion.py','rim_detector.py','dragonfly.py'):
                trial['code'][module] = digest(ROOT/module)
        trial.update(tracker=mode,route_weights=str(route_weights),route_hash=digest(route_weights))
        if against:
            trial['baseline'] = str(against)
            trial['files'][str(against)] = digest(against)
        if factorial is not None:
            trial.update(attention_modes=arms,order=orders,factorial=True,timing_trial=timing_trial)
            trial['code']['swim_timing.py'] = digest(ROOT/'swim_timing.py')
        trial["code"]["directional_policy.py"] = digest(ROOT/"directional_policy.py")
        path.write_text(json.dumps(trial,indent=2))
    print(folder,ck["counters"],flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}")
    if mem[:4]==b"COL1":
        raise RuntimeError("Evaluation slot busy")
    proc = start(slot,folder,swim_crossing=swim_crossing,vision=cfg,extra_flags=["-DirectionalReefs","-EightRoutes","-MultiReef",f"-ReefPath={target_path}",f"-PulseOffset={pulse_offset}"] if multi_reef else ["-DirectionalReefs","-EightRoutes"] if eight_routes else ["-DirectionalReefs"] if directional_reefs else ["-RetinaChallenges"] if challenges else [])
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        projection.check_worker(slot,cfg,folder/f"worker-{slot}.log")
        for i in range(count):
            ordered = [pair[j] for j in orders[i]] if factorial is not None else pair[::1 if i%2==0 else -1]
            for name,model in ordered:
                state = dict(ck,motion=None) if name=="off" else ck
                if name=="before":
                    state = prior
                if name=="fixed":
                    state = dict(ck,gaze=None)
                stage = (5,6,9,7,10,11)[i%6] if moving or swap_appearance else MIX[i%len(MIX)] if mixed else 1
                if swap_appearance:
                    stage += 4 if stage<8 else -4
                if len(arms)>1:
                    if factorial is not None:
                        state = dict(ck,_interception=configs[name])
                    elif compare_routes:
                        if name=="current":
                            if multi_reef:
                                state = dict(prior,tracker=mode)
                            else:
                                state = dict(prior if against else ck,_router=None,route_weights=None,tracker=mode)
                        else:
                            state = ck
                    else:
                        state = dict(ck,tracker=name)
                    torch.manual_seed(first+i*75653)
                    np.random.seed(first+i*75653)
                if route_shapes or multi_reef:
                    state = dict(state,_beacon=beacon_for(i),
                                 _touch=target_path in ("fixed","pulse","medium","mediumslow"))
                if watch_tracker and multi_reef:
                    label = "prior" if name=="current" and compare_routes else "new"
                    state = dict(state,_monitor=ck["_monitor"],_display=f"{target_path} / {label}")
                result = swim(env,state,policy,model,first+i*75653,folder/f"gaze-{i}-{name}.json",
                              4 if swim_crossing else stage,pursuit,capture=swim_crossing)
                print(json.dumps(dict(model=name,**result)),flush=True)
    finally:
        if env.last:
            env.panel = panel(stage=2)
            env.timeout = 3
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    projection.options(parser)
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("--native-retina",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--challenges",action="store_true")
    parser.add_argument("--predictive",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--reef-weights",type=Path)
    parser.add_argument("--reef-assist",action="store_true")
    parser.add_argument("--descriptor-weights",type=Path)
    parser.add_argument("--descriptor",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--coordinate",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--lateral",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--refine",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--active",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--mapping",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--obstacle",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--decision",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--reacquire",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--odometry",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--subpixel",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--count",type=int,default=8)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--ablate",action="store_true")
    mode.add_argument("--compare-eyes",action="store_true")
    mode.add_argument("--learned-only",action="store_true")
    parser.add_argument("--first",type=int,default=5103001)
    parser.add_argument("--mixed",action="store_true")
    tracking = parser.add_mutually_exclusive_group()
    tracking.add_argument("--ablate-intercept",action="store_true")
    tracking.add_argument("--discount-clearance",action=argparse.BooleanOptionalAction,default=None)
    tracking.add_argument("--legacy-intercept",action="store_true")
    tracking.add_argument("--intercept",action="store_true")
    mode.add_argument("--against",type=Path)
    tasks = parser.add_mutually_exclusive_group()
    tasks.add_argument("--moving",action="store_true")
    tasks.add_argument("--swim-crossing",action="store_true")
    tasks.add_argument("--swap-appearance",action="store_true")
    parser.add_argument("--gaze-weights",type=Path)
    parser.add_argument("--slot",type=int,choices=(0,7,8),default=8,help="0 shows the Unreal game window, 7 and 8 run offscreen")
    steering = parser.add_mutually_exclusive_group()
    steering.add_argument("--pursuit",action=argparse.BooleanOptionalAction,default=None)
    steering.add_argument("--extended-pursuit",dest="pursuit",action="store_const",const="extended")
    steering.add_argument("--guarded-pursuit",dest="pursuit",action="store_const",const="guarded")
    steering.add_argument("--level-pursuit",dest="pursuit",action="store_const",const="level")
    parser.add_argument("--tracker",choices=("current","shadow","temporal","development","paired"))
    import interceptor
    interceptor.options(parser)
    parser.add_argument("--pulse-offset",type=float,default=0.)
    parser.add_argument("--multi-reef",action="store_true")
    parser.add_argument("--target-path",choices=("wander","zigzag","loop","accelerate","decelerate","rectangle","fixed","pulse","medium","mediumslow"),default="wander")
    parser.add_argument("--targets",choices=("sphere","torus","mixed","reverse-mixed"),default="sphere")
    parser.add_argument("--eight-routes",action="store_true")
    parser.add_argument("--route-weights",type=Path)
    parser.add_argument("--route-shapes",action="store_true")
    parser.add_argument("--compare-routes",action="store_true")
    parser.add_argument("--directional-reefs",action="store_true")
    parser.add_argument("--glide",action=argparse.BooleanOptionalAction)
    parser.add_argument("--timing-trial",action="store_true")
    parser.add_argument("--factorial",type=int,choices=range(4),help="Start row of balanced four-mode evaluation")
    parser.add_argument("--watch-tracker",action="store_true")
    parser.add_argument("--tracker-weights",type=Path)
    args = parser.parse_args()
    evaluate(**vars(args))
