"""Synchronous parallel Unreal reefs. One shared online model and one visible fish."""
import argparse
from collections import deque
from concurrent.futures import ThreadPoolExecutor
import json
import mmap
import os
from pathlib import Path
import random
import struct
import subprocess
import sys
import time

import numpy as np
import torch

from bridge import Colony,SIZE
from online_study import Policy
from pilot import Pilot
from interception import Intercept
from passage import Passage
from pursuit import Pursuit
from curriculum import Curriculum,Escape,MIX
from study import pool
from trials import PROFILES,TURNS
from retina import pack, Retina,subtile
from gaze import body_view,restore_gaze
from attention import Scheduler,Attention
from decision import Decision,Focus
from obstacle import Obstacle,Outcomes
from spatial import Spatial
from refinement import Inspect,Sidestep
from reliability import Reliability
from active import Scout,Look
from motion import Orient,orient_route,restore_motion
from object_memory import Lead,Track,observe_object,rotation,LONG
from world import HORIZON,World,fit,plan,target

ROOT = Path(__file__).resolve().parent
PANEL = struct.Struct("<7I3f12I")


def start(slot,folder,calibrate=False,crossing=False,swim_crossing=False,stereo=False,audit=False,contact_replay=False):
    project = ROOT.parent/"Local"/"SchoolV2"
    if contact_replay:
        if slot!=6 or not swim_crossing or calibrate or audit or stereo or crossing:
            raise ValueError("Contact replay requires an isolated crossing worker")
        project = ROOT.parent/"Local"/"ContactAudit"
    editor = Path(os.environ.get("UE_ROOT","D:/UE_5.8"))/"Engine/Binaries/Win64/UnrealEditor.exe"
    if not (project/"Binaries/Win64/UnrealEditor-Colony.dll").exists():
        raise RuntimeError("Build the isolated project with build-school.ps1")
    flags = (["-BatchFish","-RenderOffscreen","-ResX=320","-ResY=200","-unattended"]
             if slot else ["-windowed","-ResX=1440","-ResY=900","-LabShot"])
    if contact_replay:
        flags.append("-ContactReplay")
    if audit:
        assert slot==9
        flags.append('-MapAudit')
    if calibrate:
        assert slot==9
        flags.append("-TargetCheck")
    if stereo:
        if not calibrate or slot!=9:
            raise ValueError("Depth labels require isolated calibration")
        flags.append("-StereoBench")
    if crossing:
        if not calibrate or slot!=9:
            raise ValueError("Crossing trials require the isolated optical bench")
        flags.append("-CoralCrossing")
    if swim_crossing:
        if calibrate:
            raise ValueError("Use separate swimming and optical trials")
        flags.append("-SwimCrossing")
    return subprocess.Popen([str(editor),str(project/"Colony.uproject"),"-game",
        "-Lockstep","-WatchTraining",f"-SchoolSlot={slot}","-NoSound","-NoSplash",
        "-NoLiveCoding","-NoVSync","-ddc=InstalledNoZenLocalFallback",
        f"-abslog={folder / f'worker-{slot}.log'}",*flags],cwd=project)


def observe(obs):
    return pool(obs["eyes"].copy()),torch.tensor(obs["sensors"])


class Fish:
    horizon = HORIZON
    def __init__(self,body,foveated=False,horizon=HORIZON,intercept=False,passage=False,discount_clearance=False):
        self.discount_clearance = discount_clearance
        self.visual_odometry = False
        self.reliability = None
        self.mapping = False
        self.descriptor = None
        self.refine = self.lateral = self.coordinate = False
        self.scout = None
        self.train_scout = False
        self.decision = self.obstacle = None
        self.reacquire = False
        self.subpixel = False
        self.passage = passage
        self.intercept = intercept
        self.horizon = horizon
        self.foveated = foveated
        self.pilot = Pilot(body)
        self.reset()

    def reset(self):
        self.spatial = None
        self.lookout = Look()
        self.stepper = Sidestep()
        self.odom = None
        self.map = Passage(self.pilot,self.discount_clearance) if self.passage else None
        self.memory = Intercept() if self.intercept else None
        self.speed = 1.6
        self.probe = -1
        self.probe_left = 0
        self.t = self.elapsed = self.contacts = 0
        self.fixation = 0
        self.focus = Focus()
        self.outcomes = Outcomes()
        self.attention = Attention()
        self.track = Track()
        self.guidance = Pursuit()
        self.escape = Escape()
        self.pictures = deque(maxlen=4)
        self.poses = deque(maxlen=4)
        self.gaze_history = deque(maxlen=4)
        self.stable = deque(maxlen=4)
        self.level = 0
        self.last_route_tick = -1
        self.climb,self.turn = 0,1
        self.history = []
        self.previous = torch.zeros(2)
        self.drift = torch.zeros(2)
        self.pending = deque()
        self.pilot.reset()
        self.corrections = 0
        self.noise = torch.zeros(2)

    def explore_drive(self):
        # Background fish supply short, coherent maneuvers for the replay
        # buffer. The visible swimmer and evaluation never use these probes.
        if self.escape.phase:
            self.probe_left = 0
            return -1
        if self.elapsed%80==32:
            self.probe = int(torch.randint(1,4,()).item())
            self.probe_left = (0,12,8,24)[self.probe]
        if self.probe_left:
            self.probe_left -= 1
            return self.probe
        return -1

    def temporal(self,obs):
        if self.foveated:
            eye,s = pack(torch.tensor(obs["eyes"])),torch.tensor(obs["sensors"])
        else:
            eye,s = observe(obs)
        pair = torch.cat((eye,self.pictures[0] if self.pictures else eye))
        self.pictures.append(eye)
        return pair,s

    def look(self,obs,env,gaze,scheduler=None,explore=False):
        x,s = self.temporal(obs)
        if gaze is None:
            return x,s,x,obs
        if env.eye_pose is None:
            raise RuntimeError("Eye encoder unavailable. Rebuild the school worker.")
        pose = torch.tensor(env.eye_pose)
        view = pool(obs["eyes"].copy())
        old = self.gaze_history[0] if self.gaze_history else view
        detail = subtile(x[:2]) if hasattr(gaze,"fine") else None
        demand = gaze.aim(view,pose,self.elapsed,self.gaze_history,detail)
        if self.escape.phase or abs(s[6])>.35:
            env.aim = (0.,0.)
            self.gaze_history.clear()
            self.attention.mode = "override"
            self.attention.context = None
            self.attention.action = self.attention.away = self.attention.age = 0
        elif self.decision is not None:
            self.attention.mode = "path"
            env.aim = demand.tolist()
        elif scheduler is not None:
            env.aim = self.attention.decide(scheduler,view,old,pose,s,demand,explore)
        else:
            env.aim = demand.tolist()
        aligned = body_view(view,pose)
        motion_view = torch.cat((aligned,self.stable[0] if self.stable else aligned))
        s = torch.cat((s,pose,self.poses[0] if self.poses else pose))
        if self.horizon==LONG:
            measurement = observe_object(gaze,view,pose,detail)
            s = torch.cat((s,self.track.step(measurement,s)))
            if self.visual_odometry:
                if self.odom is None:
                    from odometry import Odometry
                    self.odom = Odometry(env.optics,self.reacquire)
                    self.odom.descriptor = self.descriptor
                    if self.scout is not None:
                        self.odom.sector = 0
                self.odom.step(obs["eyes"],env.eye_pose,obs["sensors"])
                if self.mapping:
                    if self.spatial is None:
                        self.spatial = Spatial()
                        self.spatial.reliability = self.reliability
                        if self.refine:
                            self.spatial.inspect = Inspect()
                            if self.coordinate:
                                from fixation import Fixation
                                self.spatial.inspect.fix = Fixation()
                    self.spatial.step(self.odom,bool(self.escape.phase))
            if self.memory is not None and not self.escape.phase:
                m = self.memory
                m.step(obs["eyes"],env.eye_pose,obs["sensors"],self.pilot.velocity,self.odom)
                if self.map is not None:
                    if self.subpixel and getattr(env,"optics",None) is None:
                        raise RuntimeError("Subpixel matching requires camera calibration")
                    self.map.update(obs["eyes"],env.eye_pose,m,s[11],env.optics if self.subpixel else None,self.odom)
                if m.point is not None:
                    # Give the world model the compensated bearing, including
                    # through turns when the target leaves the retinal image.
                    s[19:21] = torch.as_tensor(m.point)
                    s[21:23] = torch.tensor([m.fit[2][0]/6.8,m.fit[2][1]/6.8])
                    s[23:26] = torch.tensor([.85*(1.-m.age/40),min(1.,m.age/LONG),.12])
                    if self.map is None:
                        env.aim = np.clip(np.degrees(m.point),[-32,-22],[32,22]).tolist()
                        self.attention.context = None
                        self.attention.mode = "intercept"
                if self.reacquire:
                    identity = self.odom.recognition
                    if identity.aim is not None and s[6]>0:
                        env.aim = identity.aim
                        self.attention.mode = "search"
                        self.attention.context = None
                    if identity.bearing is not None:
                        # Only a new, visually confirmed bearing can restart
                        # terminal pursuit. A prediction alone cannot do so.
                        s[19:21] = torch.as_tensor(identity.bearing)
                        s[21:26] = torch.tensor([0.,0.,.9,0.,min(1.,identity.radius/64)])
            elif self.memory is not None:
                self.memory = Intercept()
                if self.map is not None:
                    self.map = Passage(self.pilot,self.discount_clearance)
                    self.map.thrust = float(s[11])
        if self.map is not None:
            self.map.obstacle = self.obstacle
            self.map.spatial = self.spatial if not self.escape.phase else None
        if self.decision is not None:
            self.focus.apply(self.decision,self,env,s,explore)
        if self.scout is not None:
            self.lookout.update(self.scout,self,env,s,explore,self.train_scout)
        self.poses.append(pose)
        self.stable.append(aligned)
        # The existing frozen route selector pools to 32x32 internally.
        image = (aligned*255).round().byte().repeat_interleave(8,1).repeat_interleave(8,2)
        return x,s,motion_view,dict(obs,eyes=image.numpy())

    def route(self,obs,policy):
        _,dive,steer,_ = PROFILES[self.climb]
        if self.t!=self.last_route_tick and self.t in (0,3,6,24,42,dive,steer-10,steer):
            self.last_route_tick = self.t
            self.history.append((obs["eyes"],obs["sensors"]))
            if self.t in (6,steer):
                choice = policy(*(np.stack(x) for x in zip(*self.history)))
                if self.t==6:
                    self.climb = choice
                else:
                    self.turn = choice
        up,dive,steer,_ = PROFILES[self.climb]
        def option(t):
            pitch = 1 if t<up else -1 if dive<=t<dive+2*up else 0
            yaw = TURNS[self.turn] if steer<=t<steer+6 else 0
            return [pitch*650/420,yaw*820/440]
        route = torch.tensor([option(j) for j in range(self.t,self.t+self.horizon)])
        return self.memory.guide(route) if self.map is None and self.memory is not None and self.memory.point is not None else route

    def add(self,replay,observation,command,outcome,end):
        self.pending.append((*observation,command,outcome))
        while len(self.pending)>=self.horizon or (end and self.pending):
            eyes,sensors = self.pending[0][:2]
            k = len(self.pending)
            actions = torch.zeros(self.horizon,len(command))
            labels = torch.zeros(self.horizon,len(outcome))
            actions[:k] = torch.stack([r[2] for r in self.pending])
            labels[:k] = torch.stack([r[3] for r in self.pending])
            replay.append((eyes.clone(),sensors.clone(),actions,labels,torch.arange(self.horizon)<k))
            self.pending.popleft()


def run(args):
    torch.set_num_threads(1)
    torch.manual_seed(args.seed)
    rng = random.Random(args.seed)
    seeds = random.Random(args.seed+1)
    folder = ROOT/"runs"/f"school-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder,flush=True)
    policy = Policy(args.nav,False)
    model = World()
    control = None
    fish = [Fish(args.body) for _ in range(args.fish)]
    replay = deque(maxlen=8192)
    step,updates,wins,completed,loss = 0,0,0,0,0.
    curriculum = Curriculum()
    if args.resume:
        state = torch.load(args.resume,map_location="cpu",weights_only=True)
        legacy = model.restore(state["world"])
        curriculum = Curriculum(**state.get("curriculum",{}))
        if legacy:
            # New modules are appended, preserving all old Adam moments.
            group = state["optimizer"]["param_groups"][0]
            group["params"] = list(range(len(list(model.parameters()))))
            log_path = args.resume.parent/"metrics.jsonl"
            if log_path.exists():
                recent = deque(maxlen=20)
                last_completed = last_wins = 0
                with log_path.open() as old:
                    for line in old:
                        row = json.loads(line)
                        if row["samples"]>state["counters"][0]:
                            break
                        # Legacy timeouts have no event. Use completion deltas below.
                        if last_completed==0 and row["completed"]>2:
                            last_completed,last_wins = row["completed"],row["arrivals"]
                        n = row["completed"]-last_completed
                        wins_here = row["arrivals"]-last_wins
                        recent.extend([1]*wins_here+[0]*(n-wins_here))
                        last_completed,last_wins = row["completed"],row["arrivals"]
                for clean in recent:
                    curriculum.finish(0,clean)

        step,updates,wins,completed,loss = state["counters"]
        seeds.setstate(state["seeds"])
        rng.setstate(state["rng"])
        torch.set_rng_state(state["torch_rng"])
    opt = torch.optim.AdamW(model.parameters(),lr=.001)
    if args.resume:
        opt.load_state_dict(state["optimizer"])
    if getattr(args,"foveated",False) or model.retina is not None:
        control = World()
        if model.retina is None:
            control.load_state_dict(model.state_dict())
            control_opt = torch.optim.AdamW(control.parameters(),lr=.001)
            # Deep copy prevents the optimizers from sharing moving averages.
            from copy import deepcopy
            control_opt.load_state_dict(deepcopy(opt.state_dict()))
            model.retina = Retina()
            opt.param_groups[0]["params"].extend(model.retina.parameters())
        else:
            control.load_state_dict(state["control"])
            control_opt = torch.optim.AdamW(control.parameters(),lr=.001)
            control_opt.load_state_dict(state["control_optimizer"])
        for f in fish:
            f.foveated = True
        print("Foveated planner + paired 32x32 control",flush=True)
    model.passes = getattr(args,"passes",None)
    if model.passes is None:
        model.passes = state.get("passes",2) if args.resume else 2
    with torch.random.fork_rng(devices=[]):
        motion = restore_motion(state) if args.resume else None
        if getattr(args,"motion",None):
            motion = Orient()
            motion.load_state_dict(torch.load(args.motion,map_location="cpu",weights_only=True))
            motion.eval()
        gaze = restore_gaze(state) if args.resume else None
        if getattr(args,"gaze",None):
            gaze = restore_gaze(dict(gaze=torch.load(args.gaze,map_location="cpu",weights_only=True)))
        if gaze is not None and model.eye_encoder is None:
            if model.retina is None:
                raise ValueError("Train gaze with --foveated")
            model.eye_encoder = torch.nn.Linear(4,48,bias=False)
            torch.nn.init.zeros_(model.eye_encoder.weight)
            opt.param_groups[0]["params"].extend(model.eye_encoder.parameters())
    if getattr(args,"anticipate",False) or model.lead is not None:
        if gaze is None or model.retina is None:
            raise ValueError("Anticipation requires trained gaze and foveated vision")
        if model.lead is None:
            model.lead = Lead()
            if getattr(args,"lead_weights",None):
                model.lead.load_state_dict(torch.load(args.lead_weights,map_location="cpu",weights_only=True))
            opt.param_groups[0]["params"].extend(model.lead.parameters())
        model.horizon = LONG
        for f in fish:
            f.horizon = LONG
        print("Persistent object memory, horizon",model.horizon,flush=True)
    if gaze is not None:
        print("Learned gaze and eye encoders enabled",flush=True)
    if motion is not None:
        print("Peripheral orienting enabled",flush=True)
    saved = state.get("scheduler") if args.resume else None
    scheduler = None
    if saved is not None or getattr(args,"schedule_gaze",False):
        if gaze is None:
            raise ValueError("Scheduling requires gaze weights")
        scheduler = Scheduler(saved)
        print("Online target/path scheduling enabled",scheduler.counts.tolist(),flush=True)
    control_loss = None
    if control is not None:
        control.passes = model.passes
    budget = step+args.frames*args.fish
    offset = step
    rate = 0.
    mixed = getattr(args,"mixed",False) or (bool(args.resume) and state.get("mixed",False))
    mix_index = state.get("mix_index",0) if args.resume else 0
    pursuit = getattr(args,"pursuit",None)
    if pursuit is None:
        pursuit = state.get("pursuit",False) if args.resume else False
    if pursuit:
        if model.lead is None or gaze is None:
            raise ValueError("Visual pursuit requires gaze and object memory")
        print("Horizontal" if pursuit=="level" else "Moderate","visual pursuit enabled",flush=True)
    print("Per-swim motor adaptation enabled",flush=True)
    print("Joint speed, pitch and yaw planning enabled",flush=True)
    intercept = getattr(args,"intercept",False) or (bool(args.resume) and state.get("intercept",False))
    passage = getattr(args,"passage",False) or (bool(args.resume) and state.get("passage",False))
    discount_clearance = getattr(args,"discount_clearance",None)
    if discount_clearance is None:
        discount_clearance = bool(args.resume) and state.get("discount_clearance",False)
    subpixel = getattr(args,"subpixel",None)
    if subpixel is None:
        subpixel = bool(args.resume) and state.get("subpixel",False)
    visual_odometry = getattr(args,"odometry",None)
    if visual_odometry is None:
        visual_odometry = bool(args.resume) and state.get("odometry",False)
    reacquire = getattr(args,"reacquire",None)
    if reacquire is None:
        reacquire = bool(args.resume) and state.get("reacquire",False)
    decision = None
    saved = state.get("decision") if args.resume else None
    enabled = getattr(args,"decision",None)
    if enabled or (enabled is None and saved):
        if not pursuit or not args.resume or not reacquire:
            raise ValueError("Decision training requires a resumed recognition fish with pursuit")
        decision = Decision(saved)
        if not saved:
            decision.warm_start(args.resume.parent/"metrics.jsonl")
        for f in fish:
            f.decision = decision
    visual_odometry = visual_odometry or reacquire
    passage = passage or discount_clearance or subpixel or visual_odometry
    if passage:
        intercept = True
        print("Stereo trajectory scoring enabled",flush=True)
        for f in fish:
            f.passage = True
            f.visual_odometry = visual_odometry
            f.reacquire = reacquire
            f.subpixel = subpixel
            f.discount_clearance = discount_clearance
    crossing = getattr(args,"swim_crossing",False)
    if intercept:
        if model.lead is None or gaze is None:
            raise ValueError("Interception requires gaze and anticipatory planning")
        print("Predictive interception enabled",flush=True)
        for f in fish:
            f.intercept = True
    obstacle = None
    previous = state.get("obstacle") if args.resume else None
    use = getattr(args,"obstacle",None)
    if use or (use is None and previous):
        if not passage or not visual_odometry:
            raise ValueError("Obstacle training needs stereo odometry")
        obstacle = Obstacle(previous)
        if not previous:
            obstacle.pretrain()
        for f in fish:
            f.obstacle = obstacle
        print("Opening network enabled",flush=True)
    mapping = getattr(args,"mapping",None)
    if mapping is None:
        mapping = bool(args.resume and state.get("mapping"))
    if mapping and not (visual_odometry and passage):
        raise ValueError("Mapping needs visual odometry and stereo planning")
    calibration = state.get("reliability") if args.resume else None
    geometry_train = state.get("geometry_train",[]) if args.resume else []
    reliability = Reliability(calibration) if calibration else None
    for f in fish:
        f.mapping = mapping
        f.reliability = reliability
    prior = state.get("active") if args.resume else None
    active = getattr(args,"active",None)
    scout = None
    if active or (active is None and prior):
        if not mapping or decision is None:
            raise ValueError("Active gaze requires mapping and attention")
        scout = Scout(prior)
        for f in fish:
            f.scout,f.train_scout = scout,True
    refine = getattr(args,"refine",None)
    if refine is None:
        refine = bool(args.resume and state.get("refine"))
    if refine and (scout is None or reliability is None):
        raise ValueError("Refinement requires calibrated active mapping")
    lateral = getattr(args,"lateral",None)
    if lateral is None:
        lateral = bool(args.resume and state.get("pectoral") and refine)
    if lateral and not refine:
        raise ValueError("Lateral inspection requires refinement")
    coordinate = getattr(args,"coordinate",None)
    if coordinate is None:
        coordinate = bool(args.resume and state.get("coordinate") and lateral)
    if coordinate and not lateral:
        raise ValueError("Coordinated fixation requires lateral inspection")
    descriptor = state.get("descriptor") if args.resume else None
    if getattr(args,"descriptor_weights",None):
        descriptor = torch.load(args.descriptor_weights,map_location="cpu",weights_only=True)
    encoder = None
    if descriptor is not None:
        if not visual_odometry:
            raise ValueError("Descriptors require stereo odometry")
        from descriptor import Descriptor
        with torch.random.fork_rng(devices=[]):
            encoder = Descriptor(descriptor).eval()
    for f in fish:
        f.descriptor = encoder
        f.coordinate = coordinate
        f.lateral = lateral
        f.refine = refine
    watch = getattr(args,"map_view",False)
    if watch:
        if not mapping:
            raise ValueError("Use --mapping with --map-view")
        from map_view import record as write_frame
        (folder/"frames").mkdir()
        subprocess.Popen([sys.executable,str(ROOT/"map_view.py"),str(folder)])
    def save():
        torch.save(dict(world=model.state_dict(),optimizer=opt.state_dict(),intercept=intercept,passage=passage,
                   discount_clearance=discount_clearance,subpixel=subpixel,odometry=visual_odometry,reacquire=reacquire,
                   refine=refine,pectoral=lateral,coordinate=coordinate,descriptor=descriptor,reliability=calibration,geometry_train=geometry_train,
                   active=scout.state() if scout else None, mapping=mapping,obstacle=obstacle.state() if obstacle else None,
                   decision=decision.state() if decision else None,
                   horizon=model.horizon,pursuit=pursuit,mixed=mixed,mix_index=mix_index,motor_adaptation=True,joint_drive=True,
                   scheduler=scheduler.state() if scheduler is not None else None,
                   gaze=gaze.state_dict() if gaze is not None else None,
                   motion=motion.state_dict() if motion is not None else None,
                   control=control.state_dict() if control is not None else None,
                   control_optimizer=control_opt.state_dict() if control is not None else None,
                   counters=(step,updates,wins,completed,loss),seeds=seeds.getstate(),
                   rng=rng.getstate(),torch_rng=torch.get_rng_state(),
                   curriculum=curriculum.state(),passes=model.passes,
                   nav=str(args.nav),body=str(args.body)),folder/"writing.tmp")
        (folder/"writing.tmp").replace(folder/"latest.pt")

    ids = range(args.fish)
    envs,processes = [],[]
    ready = False
    def panel(i,stage=1):
        f = fish[i]
        level,moving,code = Curriculum.task(f.level,f.seed)
        envs[i].panel = PANEL.pack(stage,step,budget,envs[i].last["episode"] if envs[i].last else 1,
            updates,wins,completed,*f.request,rate,args.fish,f.elapsed,int(loss*10000),
            level,f.escape.phase,sum(curriculum.recent),len(curriculum.recent),
            moving,code,0,0,0)
    def prepare(i):
        f = fish[i]
        f.reset()
        f.guidance.level = pursuit=="level"
        nonlocal mix_index
        f.level = 4 if crossing else MIX[mix_index%len(MIX)] if mixed else curriculum.stage
        if mixed:
            mix_index += 1
        f.seed = seeds.randrange(1,2**30)
        f.request = (0.,0.)
        panel(i)
        return f.seed

    def reset(i,seed):
        return envs[i].reset(seed=seed)

    try:
        for i in ids:
            mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{i}")
            if mem[:4]==b"COL1" and not args.attach:
                mem.close()
                raise RuntimeError(f"Slot {i} already in use")
            envs.append(Colony(timeout=600,buffer=mem))
        if not args.attach:
            for i in ids:
                processes.append(start(i,folder,swim_crossing=crossing))
                print("started",i,processes[-1].pid,flush=True)
                time.sleep(2)
        limit = time.monotonic()+420
        while not all(env.mem[:4]==b"COL1" and env.mem[80:84]==b"SCH2" and
                      struct.unpack_from("<I",env.mem,4)[0]>=2 for env in envs):
            if time.monotonic()>limit or any(p.poll() is not None for p in processes):
                raise RuntimeError("Check worker logs in "+str(folder))
            time.sleep(.25)
        ready = True
        with ThreadPoolExecutor(max_workers=args.fish) as workers, (folder/"metrics.jsonl").open("w") as log:
            # Assign reef streams before scheduling asynchronous resets. Only
            # background swimmers explore, so worker order affects training.
            initial = [prepare(i) for i in ids]
            states = list(workers.map(reset,ids,initial))
            then = time.monotonic()
            for frame in range(args.frames):
                if (folder/"stop").exists():
                    break
                views = [fish[i].look(states[i][0],envs[i],gaze,scheduler,i>0 or args.fish==1) for i in ids]
                observations = [v[:2] for v in views]
                routes = torch.stack([fish[i].route(views[i][3],policy) for i in ids])
                eyes,sensors = (torch.stack(x) for x in zip(*observations))
                original = routes
                routes = orient_route(motion,torch.stack([v[2] for v in views]),original,sensors,fish)
                oriented = routes
                if pursuit:
                    routes = torch.stack([f.guidance.guide(routes[i],f.t,f.climb,sensors[i,19:],f.escape.phase or (decision is not None and not f.focus.pursue))
                                          for i,f in enumerate(fish)])
                if lateral:
                    for f in fish:
                        f.stepper.steer(f)
                speeds = torch.tensor([f.speed for f in fish])
                probes = torch.tensor([f.explore_drive() if i else -1 for i,f in enumerate(fish)])
                requests,choices,scores = plan(model,eyes,sensors,routes,
                    torch.stack([f.previous for f in fish]),updates,torch.stack([f.drift for f in fish]),
                    speed=speeds,explore=probes,passages=[f.map for f in fish] if passage else None)
                if watch and fish[0].elapsed%3==0:
                    write_frame(folder,frame,fish[0],states[0][0]["eyes"][0])
                shadow = None
                if control is not None:
                    _,shadow,_ = plan(control,eyes,sensors,original,
                        torch.stack([f.previous for f in fish]),updates,torch.stack([f.drift for f in fish]),
                        speed=speeds,explore=probes)
                actions = []
                issued = []
                for i,f in enumerate(fish):
                    # Only background fish receive exploratory control noise.
                    if i and f.t%6==0:
                        f.noise = (torch.rand(2)-.5)*.12
                    limit_rate = torch.tensor([650/420,820/440])
                    request = (requests[i,:2]+f.noise).clamp(-limit_rate,limit_rate)
                    bounds = torch.tensor([.035,.065])
                    adjustment = (f.drift+.05*(request-routes[i,0])).clamp(-bounds,bounds)
                    request = routes[i,0]+(adjustment-f.drift)/.05
                    escape = f.escape.step(states[i][0]["sensors"],f.pilot,
                                           bool(scores[i,3]>scores[i,4]))
                    if pursuit:
                        f.guidance.commit(escape is not None)
                    f.speed = float(requests[i,2])
                    if escape is None:
                        f.drift = adjustment
                    else:
                        f.speed = escape[0]
                        request = torch.tensor(escape[1:])
                    f.request = tuple(request.tolist())
                    f.previous = request-routes[i,0]
                    if escape is not None:
                        f.previous.zero_()
                    f.corrections += int(choices[i]!=0)
                    issued.append(f.request)
                    preview = routes[i] if escape is None else None
                    actions.append(f.escape.guard(f.pilot.command(states[i][0]["sensors"],[f.speed,0.,*f.request],preview)))
                    if lateral:
                        f.stepper.send(envs[i],escape is not None)
                    panel(i)
                futures = [workers.submit(envs[i].step,actions[i]) for i in ids]
                if len(replay)>=32 and frame%2==0:
                    batch = rng.sample(list(replay),32)
                    loss = fit(model,opt,batch)
                    if control is not None:
                        control_loss = fit(control,control_opt,batch)
                    updates += 1
                results = [job.result() for job in futures]
                step += args.fish
                rate = (step-offset)/(time.monotonic()-then)
                step_seeds = [f.seed for f in fish]
                resets = {}
                finished = []
                for i,(obs,_,arrival,_,info) in enumerate(results):
                    f = fish[i]
                    f.elapsed += 1
                    f.t += int(f.escape.phase==0)
                    hit = info["hits"]>f.contacts
                    f.contacts = info["hits"]
                    end = arrival or f.t>=215 or f.elapsed>=285
                    delta = states[i][1]["distance"]-info["distance"]
                    if obstacle is not None:
                        sample = None if f.escape.phase else f.map.sample
                        f.outcomes.step(obstacle,sample,hit,end)
                    if decision is not None:
                        decision_visible = f.odom.recognition.confirmed is not None
                        f.focus.outcome(decision,delta,hit,arrival,end,decision_visible,not f.contacts)
                    if scheduler is not None:
                        f.attention.outcome(scheduler,torch.tensor(envs[i].eye_pose),
                                            delta,hit,arrival,end,train=True)
                    label = target(*observe(obs),delta,hit,arrival)
                    if model.lead is not None:
                        view,body_sensors = observe(obs)
                        fine = subtile(pack(torch.tensor(obs["eyes"]))) if hasattr(gaze,"fine") else None
                        point,weight,_,_ = observe_object(gaze,view,torch.tensor(envs[i].eye_pose),fine)
                        label = torch.cat((label,point,weight[None],rotation(body_sensors)))
                    f.add(replay,observations[i],torch.tensor([*f.request,f.speed]),label,end)
                    states[i] = (obs,info)
                    if end:
                        completed += 1
                        clean = arrival and not f.contacts
                        wins += int(clean)
                        curriculum.finish(f.level,clean)
                        print("episode",i,f.seed,f.t,"arrival",arrival,"contacts",f.contacts,"escapes",f.escape.count,
                              "corrected",f.corrections,flush=True)
                        finished.append(i)
                record = dict(samples=step,updates=updates,loss=loss,rate=rate,
                         focus=[f.focus.mode for f in fish] if decision else None,
                         sidestep=[f.stepper.stats for f in fish] if lateral else None,
                         sensing=[f.lookout.stats for f in fish] if scout else None,
                         decision_updates=decision.updates if decision else None,
                         control_plan=shadow.tolist() if shadow is not None else None,
                         control_loss=control_loss,seeds=step_seeds,plan=choices.tolist(),
                         tasks=[Curriculum.task(f.level,f.seed) for f in fish],
                         stages=[f.level for f in fish],escape=[f.escape.phase for f in fish],
                         speed=[f.speed for f in fish],probe=probes.tolist(),loop_gate=float(model.loop.gate.detach()),
                         object_memory=sensors[:,19:].tolist() if model.lead is not None else None,
                         passage=[f.map.stats for f in fish] if passage else None,
                         attention=[f.attention.mode for f in fish] if scheduler is not None else None,
                         attention_updates=scheduler.counts.tolist() if scheduler is not None else None,
                         eye_pose=sensors[:,15:17].tolist() if gaze is not None else None,
                         eye_command=[e.aim for e in envs] if gaze is not None else None,
                         guidance=[f.guidance.rate.tolist() for f in fish] if pursuit else None,
                         orient_yaw=(oriented[:,0,1]-original[:,0,1]).tolist(),
                         steering=issued,base=routes[:,0].tolist(),gain=(scores.max(1).values-scores[:,0]).tolist(),
                         arrivals=wins,completed=completed,
                         events=[[bool(r[2]),bool(r[4]["hits"])] for r in results])
                print(json.dumps(record),file=log,flush=True)
                for i in finished:
                    resets[i] = workers.submit(reset,i,prepare(i))
                for i,job in resets.items():
                    states[i] = job.result()
                if frame%50==49 or resets:
                    save()
                    print(step,updates,round(loss,4),round(rate,2),wins,completed,flush=True)
    finally:
        if watch:
            (folder/"frames"/"done").touch()
        if ready:
            save()
            for i,env in enumerate(envs):
                if env.mem[:4]==b"COL1" and env.last is not None:
                    panel(i,2)
                    env.timeout=3
                    try:
                        env.exchange([0.]*4)
                    except (TimeoutError,ConnectionError):
                        pass
        for env in envs:
            env.close()


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fish",type=int,default=2)
    ap.add_argument("--frames",type=int,default=18000)
    ap.add_argument("--seed",type=int,default=631)
    ap.add_argument("--nav",type=Path,default=ROOT/"runs/choices/fit-48-12-42-60/F.pt")
    ap.add_argument("--body",type=Path,default=ROOT/"runs/body/1798342014917905100/latest.pt")
    ap.add_argument("--passes",type=int,choices=(0,1,2,3))
    ap.add_argument("--resume",type=Path)
    steering = ap.add_mutually_exclusive_group()
    steering.add_argument("--pursuit",action=argparse.BooleanOptionalAction,default=None)
    steering.add_argument("--level-pursuit",dest="pursuit",action="store_const",const="level")
    ap.add_argument("--anticipate",action="store_true")
    ap.add_argument("--lead-weights",type=Path)
    ap.add_argument("--mixed",action="store_true")
    ap.add_argument("--discount-clearance",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--descriptor-weights",type=Path)
    ap.add_argument("--coordinate",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--lateral",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--refine",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--active",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--mapping",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--map-view",action="store_true")
    ap.add_argument("--obstacle",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--decision",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--reacquire",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--odometry",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--subpixel",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--passage",action="store_true")
    ap.add_argument("--intercept",action="store_true")
    ap.add_argument("--swim-crossing",action="store_true")
    ap.add_argument("--schedule-gaze",action="store_true")
    ap.add_argument("--gaze",type=Path,help="Initial learned fixation map")
    ap.add_argument("--motion",type=Path,help="Initialize peripheral orientation from fitted camera weights")
    ap.add_argument("--foveated",action="store_true")
    ap.add_argument("--attach",action="store_true")
    args = ap.parse_args()
    if min(args.fish,args.frames)<1:
        ap.error("Positive fish and frames required")
    run(args)
