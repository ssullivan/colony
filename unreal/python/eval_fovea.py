"""Paired, exploration-free navigation on an isolated school slot."""
import argparse
import json
import mmap
from pathlib import Path
import time
import torch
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
from trials import PROFILES
from pursuit import Pursuit
from motion import orient_route,restore_motion
from gaze import restore_gaze
from attention import Scheduler
from curriculum import Curriculum,MIX


def models(ck):
    for key in ("control","world"):
        model = World()
        model.restore(ck[key])
        model.passes = ck["passes"]
        yield key,model.eval()


@torch.inference_mode()
def swim(env,ck,policy,model,seed,trace=None,stage=1,pursuit=None,motor=None,capture=False):
    f = Fish(ck["body"],model.retina is not None,model.horizon,
             discount_clearance=ck.get("discount_clearance",False),
             passage=ck.get("passage",False) and ck.get("intercept",False) and model.lead is not None and ck.get("gaze") is not None,
             intercept=ck.get("intercept",False) and model.lead is not None and ck.get("gaze") is not None)
    f.visual_odometry = f.passage and ck.get("odometry",False)
    if ck.get("reliability"):
        f.reliability = Reliability(ck["reliability"])
    if ck.get("descriptor") is not None:
        if not f.visual_odometry:
            raise ValueError("Descriptors require stereo odometry")
        from descriptor import Descriptor
        f.descriptor = Descriptor(ck["descriptor"]).eval()
    f.coordinate = bool(ck.get("coordinate"))
    f.lateral = bool(ck.get("pectoral"))
    f.refine = bool(ck.get('refine'))
    f.mapping = bool(ck.get("mapping") and f.visual_odometry)
    f.reacquire = f.visual_odometry and ck.get("reacquire",False)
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
    guidance = Pursuit(extended=pursuit=="extended",level=pursuit=="level") if pursuit else None
    diagnostic = []
    frames = []
    excursions = []
    modes = []
    tracked = predicted = 0
    joint = ck.get("joint_drive",False)
    drive_counts = dict(cruise=0,slow=0,brake=0,reverse=0,escape=0)
    combined = 0
    task = Curriculum.task(stage,seed)
    env.panel = panel(*task)
    obs,info = env.reset(seed=seed)
    best = info["distance"]
    while f.t<215 and f.elapsed<285:
        started = time.perf_counter()
        x,s,stable,body = f.look(obs,env,gaze,scheduler)
        if model.lead is not None:
            tracked += int(s[23]>.15)
            predicted += int(s[23]>.15 and s[24]>0)
        if scheduler is not None:
            modes.append(f.attention.mode)
        if gaze is not None:
            excursions.append(float(s[15:17].norm()))
        route = orient_route(motion,stable[None],f.route(body,policy)[None],s[None],[f])[0]
        proposal = guidance.guide(route,f.t,f.climb,s[19:],f.escape.phase or (f.decision is not None and not f.focus.pursue)) if guidance else route
        if f.lateral:
            f.stepper.steer(f)
        risk = None
        speed = torch.tensor([f.speed]) if joint else None
        if pursuit=="guarded":
            requests,choice,scores,chosen,ok,old,new = guarded_plan(
                model,x[None],s[None],route[None],proposal[None],f.previous[None],
                ck["counters"][1],f.drift[None],speed=speed)
            if guidance.rate.abs().max()>1e-6:
                risk = dict(original=old[0].tolist(),proposed=new[0].tolist(),accepted=bool(ok[0]))
            route = chosen[0]
            if not ok[0]:
                guidance.rate.zero_()
        else:
            route = proposal
            requests,choice,scores = plan(model,x[None],s[None],route[None],f.previous[None],
                                         ck["counters"][1],f.drift[None],speed=speed,
                                         passages=[f.map] if f.map is not None else None)
        escape = f.escape.step(obs["sensors"],f.pilot,bool(scores[0,3]>scores[0,4]))
        if escape is None:
            f.previous = requests[0,:2]-route[0]
            f.drift += .05*f.previous
            f.speed = float(requests[0,2]) if joint else 1.6
            cmd = [f.speed,0.,*requests[0,:2].tolist()]
            mode = ("reverse" if f.speed<0 else "brake" if f.speed==0 else
                    "slow" if f.speed<1.5 else "cruise")
            drive_counts[mode] += 1
            combined += int(mode!="cruise" and min(map(abs,cmd[2:]))>.01)
        else:
            f.previous.zero_()
            f.speed = escape[0]
            drive_counts["escape"] += 1
            cmd = [escape[0],0.,*escape[1:]]
        if f.lateral:
            f.stepper.send(env,escape is not None)
        if guidance:
            guidance.commit(escape is not None)
        if trace is not None and model.lead is not None:
            if capture and (f.elapsed<85 or f.visual_odometry):
                frames.append(obs["eyes"].copy())
            diagnostic.append(dict(sidestep=f.stepper.stats,sensing=f.lookout.stats,focus=f.focus.mode if f.decision else None,passage=f.map.stats if f.map is not None else None,risk=risk,t=f.t,turn=PROFILES[f.climb][2],track=s[19:].tolist(),
                                   ack=U32.unpack_from(env.mem,136)[0],pose=list(env.eye_pose),
                                   sensors=obs["sensors"].tolist(),intercept=f.memory is not None and f.memory.point is not None,
                                   drift=f.drift.tolist(),route=route[0].tolist(),
                                   guidance=guidance.rate.tolist() if guidance else [0.,0.],
                                   command=cmd[2:],speed=f.speed,escape=escape is not None,
                                   choice=int(choice[0]),distance=info["distance"]))
        action = f.escape.guard(f.pilot.command(obs["sensors"],cmd,route if escape is None else None))
        if motor is not None:
            action = motor.apply(action)
        issued = time.perf_counter()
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
        if motor is not None:
            motor.score(f.pilot,obs["sensors"])
        if scheduler is not None:
            f.attention.outcome(scheduler,torch.tensor(env.eye_pose))
        f.elapsed += 1
        f.t += int(f.escape.phase==0)
        best = min(best,info["distance"])
        if arrival:
            break
    if trace is not None and (scheduler is not None or diagnostic):
        if frames:
            np.save(trace.with_suffix(".npy"),frames)
        trace.write_text(json.dumps(dict(seed=seed,diagnostic=diagnostic,modes=modes,excursions=excursions,
                                         arrival=bool(arrival),contacts=info["hits"])))
    return dict(seed=seed,task=task,tracked=tracked,predicted=predicted,target_ticks=modes.count("target"),path_ticks=modes.count("path"),
                returns=sum(a=="target" and b=="path" for a,b in zip(modes,modes[1:])),
                drive=drive_counts,combined=combined,intercept_ticks=sum(row["intercept"] for row in diagnostic) if diagnostic else modes.count("intercept"),
                clean=bool(arrival and not info["hits"]),hits=info["hits"],
                arrival=bool(arrival),ticks=f.elapsed,closest=best,peak_gaze=max(excursions,default=0.))


def evaluate(checkpoint,count,ablate=False,compare_eyes=False,learned_only=False,first=5103001,mixed=False,against=None,moving=False,gaze_weights=None,slot=8,pursuit=None,swap_appearance=False,swim_crossing=False,ablate_intercept=False,intercept=False,legacy_intercept=False,discount_clearance=None,subpixel=None,odometry=None,reacquire=None,decision=None,obstacle=None,mapping=None,active=None,refine=None,lateral=None,coordinate=None,descriptor=None,descriptor_weights=None):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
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
        assert ck["nav"]==prior["nav"] and ck["body"]==prior["body"]
        pair = [("before",dict(models(prior))["world"]),("after",dict(pair)["world"])]
    policy = Policy(Path(ck["nav"]),False)
    folder = ROOT/"runs"/f"fovea-eval-{time.time_ns()}"
    folder.mkdir(parents=True)
    if ck.get("descriptor") is not None:
        torch.save(ck["descriptor"],folder/"descriptor.pt")
    print(folder,ck["counters"],flush=True)
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}")
    if mem[:4]==b"COL1":
        raise RuntimeError("Evaluation slot busy")
    proc = start(slot,folder,swim_crossing=swim_crossing)
    env = Colony(buffer=mem,timeout=420)
    try:
        env.read()
        assert mem[80:84]==b"SCH2"
        for i in range(count):
            for name,model in pair[::1 if i%2==0 else -1]:
                state = dict(ck,motion=None) if name=="off" else ck
                if name=="before":
                    state = prior
                if name=="fixed":
                    state = dict(ck,gaze=None)
                stage = (5,6,9,7,10,11)[i%6] if moving or swap_appearance else MIX[i%len(MIX)] if mixed else 1
                if swap_appearance:
                    stage += 4 if stage<8 else -4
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
    parser.add_argument("checkpoint",type=Path)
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
    parser.add_argument("--slot",type=int,choices=(7,8),default=8)
    steering = parser.add_mutually_exclusive_group()
    steering.add_argument("--pursuit",action=argparse.BooleanOptionalAction,default=None)
    steering.add_argument("--extended-pursuit",dest="pursuit",action="store_const",const="extended")
    steering.add_argument("--guarded-pursuit",dest="pursuit",action="store_const",const="guarded")
    steering.add_argument("--level-pursuit",dest="pursuit",action="store_const",const="level")
    args = parser.parse_args()
    evaluate(**vars(args))
