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
import projection
import matched_retina
import torch
import control_fast as fast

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


def start(slot,folder,calibrate=False,crossing=False,swim_crossing=False,stereo=False,audit=False,contact_replay=False,recognition=False,surface=False,identity_study=False,vision=None,extra_flags=(),headless=False,main_project=False):
    project = ROOT.parent/"Local"/"SchoolV2"
    if "-FineSpin" in extra_flags:
        if main_project or contact_replay or not swim_crossing or slot not in (7,8):
            raise ValueError("FineSpin requires an isolated crossing worker")
        project = ROOT.parent/"Local"/"FineSpin"
    if main_project:
        project = ROOT.parent
    if contact_replay:
        if slot!=6 or not swim_crossing or calibrate or audit or stereo or crossing:
            raise ValueError("Contact replay requires an isolated crossing worker")
        project = ROOT.parent/"Local"/"ContactAudit"
    editor = Path(os.environ.get("UE_ROOT","D:/UE_5.8"))/"Engine/Binaries/Win64/UnrealEditor.exe"
    if not (project/"Binaries/Win64/UnrealEditor-Colony.dll").exists():
        raise RuntimeError("Build the isolated project with build-school.ps1")
    flags = (["-BatchFish","-RenderOffscreen","-ResX=320","-ResY=200","-unattended"]
             if slot or headless else ["-windowed","-ResX=1440","-ResY=900","-LabShot"])
    if vision is not None:
        flags.extend(vision.flags())
    flags.extend(extra_flags)
    if identity_study:
        if not surface:
            raise ValueError("Identity study requires surface export")
        flags.append("-IdentityStudy")
    if surface:
        if not recognition:
            raise ValueError("Surface study requires recognition bench")
        flags.append("-SurfaceStudy")
    if recognition:
        if slot!=9 or not stereo or not calibrate or crossing or swim_crossing or audit or contact_replay:
            raise ValueError("Recognition capture requires isolated stereo bench")
        flags.append("-RecognitionBench")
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


def check_drag(path,requested):
    lines = path.read_text(errors='replace').splitlines()
    scales = [float(line.split('COLONY_DRAG ')[1]) for line in lines if 'COLONY_DRAG ' in line]
    if not scales or not np.isclose(scales[-1],requested):
        raise ValueError('Unverified water resistance. Rebuild the school worker.')


def observe(obs):
    return pool(obs["eyes"].copy()),torch.tensor(obs["sensors"])


class Fish:
    horizon = HORIZON
    def __init__(self,body,foveated=False,horizon=HORIZON,intercept=False,passage=False,discount_clearance=False):
        self.discount_clearance = discount_clearance
        self.visual_odometry = False
        self.reliability = None
        self.mapping = False
        self.vision = None
        self.native = False
        self.cue = None
        self.tracker = "current"
        self.router = None
        self.parallel_model = None
        self.embedding = None
        self.interception_config = None
        self.audit = None
        self.interception = None
        self.predictive = False
        self.descriptor = self.reef = None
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
        self.learn_speed = False
        self.surge_net = None
        self.course_net = None
        self.pilot = Pilot(body)
        self.reset()

    def reset(self):
        if self.reef is not None:
            self.reef.reset()
        if self.cue is not None:
            self.cue.reset()
        self.last_native = self.last_rectified = None
        self.spatial = None
        self.lookout = Look()
        self.stepper = Sidestep()
        self.course = None
        if self.course_net is not None:
            from course_hold import CourseHold
            self.course = CourseHold(self.course_net)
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
        self.direction = self.direction_scores = None
        self.climb,self.turn = 0,1
        self.history = []
        self.previous = torch.zeros(2)
        self.drift = torch.zeros(2)
        self.pending = deque()
        self.pilot.reset()
        if self.surge_net is not None:
            from envelope import Envelope
            self.pilot.envelope = self.pilot.speed_estimate = Envelope(self.pilot,self.surge_net,True)
        elif self.learn_speed:
            from speed_estimate import SpeedEstimate
            self.pilot.speed_estimate = SpeedEstimate(self.pilot.net)
        self.corrections = 0
        self.noise = torch.zeros(2)

    def explore_drive(self,glide=False):
        # Background fish supply short, coherent maneuvers for the replay
        # buffer. The visible swimmer and evaluation never use these probes.
        if self.escape.phase:
            self.probe_left = 0
            return -1
        if self.elapsed%80==32:
            self.probe = int(torch.randint(1,5 if glide else 4,()).item())
            self.probe_left = (0,12,8,24,8)[self.probe]
        if self.probe_left:
            self.probe_left -= 1
            return self.probe
        return -1

    def temporal(self,obs):
        encoder = self.vision.encoder if self.vision else ('foveated' if self.foveated else 'uniform')
        if encoder != 'uniform':
            compress = matched_retina.pack if encoder == 'matched' else pack
            eye,s = compress(torch.tensor(obs["eyes"])),torch.tensor(obs["sensors"])
        else:
            eye,s = observe(obs)
        pair = torch.cat((eye,self.pictures[0] if self.pictures else eye))
        self.pictures.append(eye)
        return pair,s

    def geometry(self,obs):
        if self.vision is None or self.vision.mode != "warped":
            return obs
        # The same immutable COL1 frame supplies the previous step's training
        # label and the next step's geometric features. Cache by object identity.
        if self.last_native is not obs["eyes"]:
            self.last_rectified = projection.rectify(obs["eyes"],self.vision)
            self.last_native = obs["eyes"]
        return dict(obs,eyes=self.last_rectified)

    def _perceive(self,obs,eye_pose,raw_eyes,pending):
        before = time.perf_counter()
        self.odom.step(obs["eyes"],eye_pose,obs["sensors"],raw_eyes,pending)
        mapped = time.perf_counter()
        if pending is not None:
            hint,self.tracking = pending.result()
            if hint is not None:
                self.tracking["reason"] = self.odom.reason
        self.tracking.update(odometry_ms=1000*(mapped-before)-self.odom.wait_ms,
                             wait_ms=self.odom.wait_ms, source=self.odom.source)
        if self.reef is not None:
            self.reef.update(obs["eyes"][0], self.odom)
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
        self.tracking["mapping_ms"] = 1000*(time.perf_counter()-mapped)

    def _track_target(self,frame,detector,eyes):
        """Read the completed odometry estimate. Only update the target trackers."""
        peaks = fast.join(frame,detector)[0] if detector is not None else None
        start = time.perf_counter()
        c = self.interception
        c.boundary_ms = 0.
        c.observe(self.odom,eyes,self.exit_aim.range,peaks)
        elapsed = 1000*(time.perf_counter()-start)
        strategy = getattr(getattr(self,'joint_intercept',None),'strategy',None)
        if strategy is not None:
            strategy.step(c.meta,self.odom)
            if getattr(strategy,'surface',None) is not None:
                strategy.surface.observe(c,self.odom,eyes)
                if 'study_ms' in c.meta:
                    c.meta['study_ms'].update(intercept=elapsed,boundary=c.boundary_ms)

    def _init_odometry(self, env):
        if self.odom is None:
            from odometry import Odometry
            self.odom = Odometry(env.optics,self.reacquire)
            self.odom.descriptor = self.descriptor
            self.odom.retina = self.vision if self.native else None
            if self.reacquire:
                self.odom.recognition.predictive = self.predictive
            if self.scout is not None:
                self.odom.sector = 0

    def student_observation(self, obs, env):
        """Use the same camera, body sensors and pose history without running the teacher.

        The normal look path can schedule a launch and change the next camera
        pose. Skipping just the final route selection would leak both decisions.
        Keep odometry for the independent telemetry and leave the eyes centered.
        """
        x, sensors = self.temporal(obs)
        pose = torch.tensor(env.eye_pose)
        sensors = torch.cat((sensors, pose, self.poses[0] if self.poses else pose))
        self.poses.append(pose)
        self._init_odometry(env)
        self.tracking = {}
        self._perceive(self.geometry(obs), env.eye_pose, obs['eyes'], None)
        env.aim = (0., 0.)
        self.audit.owners['gaze'] = 'centered'
        return x, sensors

    def _initial_gaze(self, env, s, scheduler, view, old, pose, demand, explore):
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
        if self.audit:
            self.audit.owners['gaze'] = ('override' if self.attention.mode == 'override'
                                         else 'Scheduler' if scheduler and self.decision is None else 'Gaze')

    def _focus_gaze(self, env, s, explore):
        previous = env.aim
        if self.decision is not None:
            self.focus.apply(self.decision,self,env,s,explore)
        if self.audit and env.aim is not previous:
            self.audit.owners['gaze'] = 'Focus'
        previous = env.aim
        if self.scout is not None:
            self.lookout.update(self.scout,self,env,s,explore,self.train_scout)
        if self.audit and env.aim is not previous:
            self.audit.owners['gaze'] = 'Look'
        previous = env.aim
        if self.predictive:
            tracker = self.odom.recognition
            self.guidance.visual_lock = tracker.lock if tracker.bearing is not None else 0
            if not self.escape.phase:
                glance = tracker.glance(self.odom)
                if glance is not None:
                    env.aim = glance
                    self.attention.mode = "search"
                elif tracker.bearing is not None and tracker.lock >= 4 and self.focus.pursue:
                    env.aim = np.clip(np.degrees(tracker.bearing+.12*tracker.angular),
                                      [-32,-22],[32,22]).tolist()
        if self.audit and env.aim is not previous:
            self.audit.owners['gaze'] = 'Predictive pursuit'

    def _guide_interception(self, obs, env, s):
        """Only the teacher can refine a target, schedule thrust or redirect the eyes."""
        self.interception.guide(self.odom, self.exit_aim.range)
        audit = self.audit
        if audit:
            audit.guidance('Interceptor', self.interception, self.map)
        if getattr(self,'joint_intercept',None) is not None:
            self.map.dynamics = getattr(self.joint_intercept,'dynamics',None)
            strategy = getattr(self.joint_intercept,'strategy',None)
            if strategy is not None:
                self.map.crossing = None
            surface = getattr(strategy,'surface',None)
            prepare = getattr(surface,'prepare_window',None)
            finish = prepare(self.interception,self.odom,self.map) if prepare and not self.escape.phase else None
            try:
                self.joint_intercept.apply(self.interception,self.odom,self.map)
                if audit:
                    audit.guidance(type(self.joint_intercept).__name__, self.interception, self.map)
                if strategy is not None and not self.escape.phase:
                    strategy.guide(self.interception,self.odom,self.map)
                    if audit:
                        audit.guidance(type(strategy).__name__, self.interception, self.map)
            finally:
                if finish:
                    finish()
            if strategy is not None and not self.escape.phase:
                if surface is not None and not finish:
                    surface.guide(self.interception,self.odom,self.map)
                if audit and surface is not None:
                    audit.guidance(type(surface).__name__, self.interception, self.map)
                if getattr(strategy,'arrival',None) is not None:
                    strategy.arrival.guide(self.interception,self.odom,self.map,obs['eyes'],strategy)
                    if audit:
                        audit.guidance('ArrivalDecision', self.interception, self.map)
        if (not self.escape.phase and abs(s[6])<=.35 and self.attention.mode in ('watch','pursue')
                and (self.scout is None or not np.any(self.lookout.shift))):
            previous = env.aim
            env.aim = self.interception.gaze(self.odom,previous)
            if audit and env.aim is not previous:
                audit.owners['gaze'] = 'Interceptor'
        memory = getattr(getattr(self,'joint_intercept',None),'memory',None)
        if memory is not None and not self.escape.phase and abs(s[6])<=.35:
            previous = env.aim
            env.aim = memory.gaze(self.odom,previous)
            if audit and env.aim is not previous:
                audit.owners['gaze'] = 'TrackMemory'

    def look(self,obs,env,gaze,scheduler=None,explore=False):
        raw_eyes = obs["eyes"]
        choosing = self.router is not None and self.direction is None
        if choosing:
            from directional_policy import choose, ExitAim
            self.exit_aim = ExitAim()
            if self.interception_config:
                from interceptor import Interceptor
                self.interception = Interceptor(self.interception_config)
            self.direction,self.direction_scores = choose(self.router,raw_eyes)
        pending = None
        self.tracking = dict(recognition_ms=0., reason="current")
        if self.cue is not None:
            pending = self.cue.submit(raw_eyes,env.frame_ack,self.tracker)
        x,s = self.temporal(obs)
        if self.parallel_model is not None:
            encoding = fast.submit(id(x),self.parallel_model.visual_embedding,x[None])
        obs = self.geometry(obs)
        if choosing and self.router.multi:
            if getattr(self,'open_water',False):
                self.exit_aim.multi = True
                self.exit_aim.range = 0.
            else:
                self.exit_aim.calibrate(obs["eyes"],self.router.depth_bias)
        if gaze is None:
            return x,s,x,obs
        if env.eye_pose is None:
            raise RuntimeError("Eye encoder unavailable. Rebuild the school worker.")
        frame = (id(self),id(raw_eyes),self.elapsed)
        work = detector = tracking = None
        overlap = torch.is_inference_mode_enabled() and fast.enabled('overlap')
        if self.horizon==LONG and self.visual_odometry:
            self._init_odometry(env)
            if overlap and pending is None:
                work = fast.submit(frame,self._perceive,obs,env.eye_pose,raw_eyes,pending)
            if self.interception is not None and fast.enabled('detector') and torch.is_inference_mode_enabled():
                detect = (self.interception.detect_and_fit if getattr(self,'launch_prefit',False)
                          else self.interception.detect)
                detector = fast.submit(frame,detect,obs['eyes'])
        pose = torch.tensor(env.eye_pose)
        view = pool(obs["eyes"].copy())
        old = self.gaze_history[0] if self.gaze_history else view
        detail = None
        if hasattr(gaze,"fine"):
            # The legacy gaze network, optical flow and binocular geometry all
            # operate in calibrated rectilinear coordinates, independent of the planner.
            reuse = not self.vision or (self.vision.mode != "warped" and self.vision.encoder == "foveated")
            detail = subtile(x[:2] if reuse else pack(torch.tensor(obs["eyes"])))
        cached = None
        if self.horizon==LONG and fast.enabled('reuse') and torch.is_inference_mode_enabled():
            features = gaze.features(view[None],None if detail is None else detail[None])
            cached = features,gaze.readout(features)
            demand = gaze.aim(view,pose,self.elapsed,self.gaze_history,detail,logits=cached[1])
        else:
            demand = gaze.aim(view,pose,self.elapsed,self.gaze_history,detail)
        self._initial_gaze(env, s, scheduler, view, old, pose, demand, explore)
        aligned = body_view(view,pose)
        motion_view = torch.cat((aligned,self.stable[0] if self.stable else aligned))
        s = torch.cat((s,pose,self.poses[0] if self.poses else pose))
        if self.horizon==LONG:
            measurement = observe_object(gaze,view,pose,detail,cached)
            s = torch.cat((s,self.track.step(measurement,s)))
            if self.visual_odometry:
                if work is None:
                    self._perceive(obs,env.eye_pose,raw_eyes,pending)
                else:
                    fast.join(frame,work)
                if detector is not None and getattr(self,'launch_overlap',False):
                    # Mapping and gaze decisions read this same exposure and
                    # odometry, but neither consumes the target fit yet.
                    tracking = fast.submit(frame,self._track_target,frame,detector,obs['eyes'])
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
                        if self.audit:
                            self.audit.owners['gaze'] = 'Intercept'
                        self.attention.context = None
                        self.attention.mode = "intercept"
                if self.reacquire:
                    identity = self.odom.recognition
                    if identity.aim is not None and s[6]>0:
                        env.aim = identity.aim
                        if self.audit:
                            self.audit.owners['gaze'] = 'Recognition'
                        self.attention.mode = "search"
                        self.attention.context = None
                    if identity.bearing is not None:
                        # Only a new, visually confirmed bearing can restart
                        # terminal pursuit. A prediction alone cannot do so.
                        s[19:21] = torch.as_tensor(identity.bearing)
                        s[21:26] = torch.tensor([0.,0.,.9,0.,min(1.,identity.radius/64)])
                        if self.predictive:
                            s[21:23] = torch.as_tensor(identity.angular)
            elif self.memory is not None:
                self.memory = Intercept()
                if self.map is not None:
                    self.map = Passage(self.pilot,self.discount_clearance)
                    self.map.thrust = float(s[11])
        if self.map is not None:
            self.map.landmark = (self.reef.near if self.reef is not None and not self.escape.phase else None)
            self.map.obstacle = self.obstacle
            self.map.spatial = self.spatial if not self.escape.phase else None
        self._focus_gaze(env, s, explore)
        if self.interception is not None:
            if tracking is None:
                self._track_target(frame,detector,obs['eyes'])
            else:
                fast.join(frame,tracking)
            self._guide_interception(obs, env, s)
        if self.parallel_model is not None:
            self.embedding,_ = fast.join(id(x),encoding)
        if fast.enabled('gaze'):
            env.aim = fast.stable_gaze(env.aim)
        self.poses.append(pose)
        self.stable.append(aligned)
        # The existing frozen route selector pools to 32x32 internally.
        image = (aligned*255).round().byte().repeat_interleave(8,1).repeat_interleave(8,2)
        return x,s,motion_view,dict(obs,eyes=image.numpy())

    def route(self,obs,policy):
        if self.router is not None:
            from directional_policy import reference
            return reference(self.direction,self.odom,self.horizon,self.exit_aim,self.interception)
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
    # Deliberate independent continuation, retaining trained weights and Adam moments.
    if getattr(args,"experiment_seed",None) is not None:
        seeds.seed(args.experiment_seed+1)
        rng.seed(args.experiment_seed)
        torch.manual_seed(args.experiment_seed)
    vision_args = {k: getattr(args,k,None) for k in ("vision_mode","vision_encoder","retina_source_size",
                    "retina_center_scale","retina_exponent","allow_vision_transfer")}
    if getattr(args, "foveated", False) and not vision_args["vision_mode"]:
        vision_args["vision_mode"] = "foveated"
        if args.resume and state.get("vision",{}).get("mode","uniform")=="uniform":
            vision_args["allow_vision_transfer"] = True
    cfg = projection.resolve(state if args.resume else {}, **vision_args)
    (folder/"vision.json").write_text(json.dumps(projection.asdict(cfg),indent=2))
    for f in fish:
        f.vision = cfg
    opt = torch.optim.AdamW(model.parameters(),lr=.001)
    if args.resume:
        opt.load_state_dict(state["optimizer"])
    if cfg.encoder != "uniform" or model.retina is not None:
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
        print(cfg.mode,cfg.encoder,"planner + paired 32x32 control",flush=True)
    model.matched = cfg.encoder == "matched"
    if control is not None:
        control.matched = model.matched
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
    native = getattr(args,"native_retina",None)
    if native is None:
        native = bool(args.resume and state.get("native_retina"))
    if native and (cfg.mode!="warped" or not visual_odometry or not intercept):
        raise ValueError("Native perception needs warped optics, odometry and interception")
    for f in fish:
        f.native = native
    multi = getattr(args,"multi_reef",False)
    eight = getattr(args,"eight_routes",False) or multi
    directional = getattr(args,"directional_reefs",False) or eight
    crossing = getattr(args,"swim_crossing",False) or directional
    challenges = getattr(args,"challenges",False)
    if directional and challenges:
        raise ValueError('Select one reef challenge family')
    if challenges and not crossing:
        raise ValueError("Use --swim-crossing with --challenges")
    (folder/"perception.json").write_text(json.dumps(dict(native_retina=native,challenges=challenges)))
    if directional:
        (folder/"perception.json").write_text(json.dumps(dict(native_retina=native,challenges=False,directional=True,eight_routes=eight)))
    passage = passage or discount_clearance or subpixel or visual_odometry
    from glide import enabled as glide_enabled
    glide = glide_enabled(True,passage,getattr(args,'glide',None))
    if passage:
        intercept = True
        print("Stereo trajectory scoring enabled",flush=True)
        for f in fish:
            f.passage = True
            f.visual_odometry = visual_odometry
            f.reacquire = reacquire
            f.subpixel = subpixel
            f.discount_clearance = discount_clearance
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
    learn_speed = getattr(args,'learn_speed',None)
    if learn_speed is None:
        learn_speed = bool(args.resume and state.get('learn_speed'))
    surge_weights = getattr(args,'propulsion',None)
    if not surge_weights and args.resume:
        surge_weights = state.get('surge_weights')
    surge_hash = None
    if surge_weights:
        from course_hold import body_hash
        from surge import restore as load_surge
        if not glide or getattr(args,'learn_speed',None) is False:
            raise ValueError('Adaptive propulsion requires glide and online speed estimation')
        surge_hash = body_hash(surge_weights)
        if args.resume and not getattr(args,'propulsion',None) and surge_hash!=state['surge_hash']:
            raise ValueError('Propulsion weights changed since training')
        learn_speed = True
        surge_net = load_surge(surge_weights,args.body)
        for f in fish:
            f.surge_net = surge_net
    drag_scale = getattr(args,'drag_scale',1.)
    if not .5<=drag_scale<=2.5 or (args.attach and drag_scale!=1.):
        raise ValueError('Set a drag scale from 0.5 to 2.5 on a worker launched here')
    if learn_speed and not passage:
        raise ValueError('Online speed forecasting requires passage planning')
    for f in fish:
        f.learn_speed = learn_speed
    course_weights = getattr(args,'course',None)
    if not course_weights and args.resume:
        course_weights = state.get('course_weights')
    course_hash = None
    if course_weights:
        from course_hold import CourseHold,load_course,body_hash
        course_hash = body_hash(course_weights)
        if args.resume and not getattr(args,'course',None) and course_hash!=state['course_hash']:
            raise ValueError('Course weights changed since training')
        fin_net = load_course(course_weights,args.body)
        for f in fish:
            f.course_net = fin_net
            f.course = CourseHold(fin_net)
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
    predictive = getattr(args, "predictive", None)
    if predictive is None:
        predictive = bool(args.resume and state.get("predictive"))
    if predictive and not (reacquire and pursuit and intercept and decision is not None):
        raise ValueError("Predictive pursuit requires pursuit, decision and reacquisition")
    reef = state.get("reef") if args.resume else None
    if getattr(args, "reef_weights", None):
        reef = torch.load(args.reef_weights, map_location="cpu", weights_only=True)
    assist = getattr(args, "reef_assist", False)
    if assist and reef is None:
        raise ValueError("Reef assistance requires recognition weights")
    if reef is not None and not visual_odometry:
        raise ValueError("Reef classifier requires stereo odometry")
    for f in fish:
        if reef is not None:
            from reef_observer import ReefObserver
            f.reef = ReefObserver(reef, assist)
        f.predictive = predictive
        f.descriptor = encoder
        f.coordinate = coordinate
        f.lateral = lateral
        f.refine = refine
    from tracker_control import configure, DEFAULT, digest
    route_weights = getattr(args,"route_weights",None)
    if route_weights is None and args.resume:
        route_weights = state.get("route_weights")
    route_hash = None
    if route_weights:
        from directional_policy import load
        if not (directional and visual_odometry and gaze and model.horizon==LONG):
            raise ValueError("Route weights require directional reefs with gaze and odometry")
        route_hash = digest(route_weights)
        if args.resume and not getattr(args,"route_weights",None) and state.get("route_hash") != route_hash:
            raise ValueError("Route weights changed since checkpoint")
        router = load(route_weights,cfg)
        if router.classes != (8 if eight else 4):
            raise ValueError("Route checkpoint and reef direction count must agree")
        for f in fish:
            f.router = router
    from interceptor import configure as setup_interceptor
    detector = state.get('rim_state') if args.resume else None
    if getattr(args,'interceptor',None):
        detector = torch.load(args.interceptor,map_location='cpu',weights_only=True)
    if getattr(args,'attention_mode',None):
        if detector is None:
            raise ValueError('Predictive attention requires a stereo interceptor')
        detector = dict(detector,attention_mode=args.attention_mode)
    training_seeds = set()
    if getattr(args,'boundary',None):
        if detector is None or not args.resume or getattr(args,'interceptor',None):
            raise ValueError('Use --boundary when resuming its source fish with the original detector')
        from boundary import restore as load_boundary
        edge,meta = load_boundary(args.boundary,digest(args.resume),projection.asdict(cfg))
        detector = dict(detector,boundary=dict(model=edge.state_dict(),meta=meta),
                        boundary_hash=digest(args.boundary))
    if getattr(args,'hybrid_selector',None):
        if (not args.resume or not detector or 'boundary' not in detector
                or getattr(args,'boundary',None) or getattr(args,'interceptor',None)):
            raise ValueError('Use --hybrid-selector with its full-resolution parent checkpoint')
        from hybrid import validate
        selector_data = json.loads(Path(args.hybrid_selector).read_text())
        validate(selector_data,digest(args.resume),detector)
        detector = dict(detector,hybrid=selector_data,hybrid_hash=digest(args.hybrid_selector))
    if detector and 'boundary' in detector:
        if detector['boundary']['meta']['vision']!=projection.asdict(cfg):
            raise ValueError('Boundary calibration changed since training')
        training_seeds.update(state.get('boundary_training_seeds',[]))
    objective = getattr(args,'objective','pursuit')
    size = getattr(args,'size',None)
    config = setup_interceptor(detector,objective,size)
    task_flags = []
    if config:
        task_flags = (['-ReefPath=curriculum'] if objective=='pursuit' else
                      ['-ReefPath=fixed'] if objective=='touch' else ['-ReefPath=pulse','-PulseTraining'])
    if config:
        if not (multi and route_weights and router.multi):
            raise ValueError('Use the multi-opening router with the stereo interceptor')
        for f in fish:
            f.interception_config = config
    tracker = getattr(args,"tracker",None) or (state.get("tracker","current") if args.resume else "current")
    weights = getattr(args,"tracker_weights",None) or (state.get("tracker_weights") if args.resume else None) or DEFAULT
    tracker_hash = digest(weights) if tracker != "current" else None
    if args.resume and tracker != "current" and not getattr(args,"tracker_weights",None) and state.get("tracker_hash") not in (None,tracker_hash):
        raise ValueError("Tracker checkpoint changed. Specify --tracker-weights explicitly.")
    for f in fish:
        configure(f,tracker,weights)
    watch = getattr(args,"map_view",False)
    if watch:
        if not mapping:
            raise ValueError("Use --mapping with --map-view")
        from map_view import record as write_frame
        (folder/"frames").mkdir()
        subprocess.Popen([sys.executable,str(ROOT/"map_view.py"),str(folder)])
    def save(name="latest"):
        torch.save(dict(control_settings=fast.settings(),rim_state=detector,
                   boundary_training_seeds=sorted(training_seeds),objective=objective,size=size,multi_reef=multi,eight_routes=eight,route_weights=str(route_weights) if route_weights else None,route_hash=route_hash,directional=directional,tracker=tracker,tracker_weights=str(weights),tracker_hash=tracker_hash,native_retina=native,challenges=challenges,vision=projection.asdict(cfg),experiment_seed=getattr(args,"experiment_seed",None),world=model.state_dict(),optimizer=opt.state_dict(),intercept=intercept,passage=passage,
                   discount_clearance=discount_clearance,subpixel=subpixel,odometry=visual_odometry,reacquire=reacquire,
                   learn_speed=learn_speed,training_drag_scale=drag_scale,
                   surge_weights=str(Path(surge_weights).resolve()) if surge_weights else None,surge_hash=surge_hash,
                   course_weights=str(Path(course_weights).resolve()) if course_weights else None,course_hash=course_hash,
                   refine=refine,pectoral=lateral,coordinate=coordinate,descriptor=descriptor,reef=reef,predictive=predictive,reliability=calibration,geometry_train=geometry_train,
                   active=scout.state() if scout else None, mapping=mapping,obstacle=obstacle.state() if obstacle else None,
                   decision=decision.state() if decision else None,
                   horizon=model.horizon,pursuit=pursuit,mixed=mixed,mix_index=mix_index,motor_adaptation=True,joint_drive=True,glide=glide,
                   scheduler=scheduler.state() if scheduler is not None else None,
                   gaze=gaze.state_dict() if gaze is not None else None,
                   motion=motion.state_dict() if motion is not None else None,
                   control=control.state_dict() if control is not None else None,
                   control_optimizer=control_opt.state_dict() if control is not None else None,
                   counters=(step,updates,wins,completed,loss),seeds=seeds.getstate(),
                   rng=rng.getstate(),torch_rng=torch.get_rng_state(),
                   curriculum=curriculum.state(),passes=model.passes,
                   nav=str(args.nav),body=str(args.body)),folder/"writing.tmp")
        (folder/"writing.tmp").replace(folder/(name+".pt"))

    ids = range(args.fish)
    first_slot = getattr(args,"first_slot",0)
    if first_slot < 0 or first_slot+args.fish>10:
        raise ValueError("School slots must lie in 0..9")
    envs,processes = [],[]
    ready = False
    def panel(i,stage=1):
        f = fish[i]
        level,moving,code = Curriculum.task(f.level,f.seed)
        if multi:
            code = 193 if f.seed & 8 else 0
        envs[i].panel = PANEL.pack(stage,step,budget,envs[i].last["episode"] if envs[i].last else 1,
            updates,wins,completed,*f.request,rate,args.fish,f.elapsed,int(loss*10000),
            level,f.escape.phase,sum(curriculum.recent),len(curriculum.recent),
            moving,code,0,0,0)
    challenge_index = 0
    def prepare(i):
        f = fish[i]
        f.reset()
        f.guidance.level = pursuit=="level"
        nonlocal mix_index,challenge_index
        f.level = 4 if crossing else MIX[mix_index%len(MIX)] if mixed else curriculum.stage
        if mixed:
            mix_index += 1
        f.seed = seeds.randrange(1,2**30)
        if directional:
            n_routes = 8 if eight else 4
            f.seed = (f.seed & ~(n_routes-1)) + challenge_index%n_routes
            challenge_index += 1
        if challenges:
            f.seed += (challenge_index-f.seed)%3
            challenge_index += 1
        f.request = (0.,0.)
        panel(i)
        return f.seed

    def reset(i,seed):
        return envs[i].reset(seed=seed)

    try:
        for i in ids:
            mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{first_slot+i}")
            if mem[:4]==b"COL1" and not args.attach:
                mem.close()
                raise RuntimeError(f"Slot {first_slot+i} already in use")
            envs.append(Colony(timeout=600,buffer=mem))
        if not args.attach:
            flags = (["-DirectionalReefs","-EightRoutes","-MultiReef"]+task_flags if multi else
                     ["-DirectionalReefs","-EightRoutes"] if eight else ["-DirectionalReefs"] if directional
                     else ["-RetinaChallenges"] if challenges else [])
            if drag_scale!=1.:
                flags.append(f'-DragScale={drag_scale}')
            for i in ids:
                processes.append(start(first_slot+i,folder,swim_crossing=crossing,vision=cfg,
                    extra_flags=flags,
                    main_project=getattr(args,"main_project",False),
                    headless=getattr(args,"headless",False)))
                print("started",i,processes[-1].pid,flush=True)
                time.sleep(2)
        limit = time.monotonic()+420
        while not all(env.mem[:4]==b"COL1" and env.mem[80:84]==b"SCH2" and
                      struct.unpack_from("<I",env.mem,4)[0]>=2 for env in envs):
            if time.monotonic()>limit or any(p.poll() is not None for p in processes):
                raise RuntimeError("Check worker logs in "+str(folder))
            time.sleep(.25)
        ready = True
        for i in ids:
            projection.check_worker(first_slot+i,cfg,folder/f"worker-{first_slot+i}.log")
            if drag_scale!=1.:
                check_drag(folder/f"worker-{first_slot+i}.log",drag_scale)
        with ThreadPoolExecutor(max_workers=args.fish) as workers, (folder/"metrics.jsonl").open("w") as log:
            # Assign reef streams before scheduling asynchronous resets. Only
            # background swimmers explore, so worker order affects training.
            initial = [prepare(i) for i in ids]
            states = list(workers.map(reset,ids,initial))
            then = time.monotonic()
            wall = getattr(args,"wall_probe",None)
            snapshots = []
            for frame in range(args.frames):
                if (folder/"stop").exists() or (getattr(args, "seconds", None) and
                        time.monotonic()-then >= args.seconds):
                    break
                if learn_speed:
                    for i in ids:
                        fish[i].pilot.speed_estimate.observe(states[i][0]['sensors'])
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
                probes = torch.tensor([f.explore_drive(glide) if i else -1 for i,f in enumerate(fish)])
                inference_start = time.perf_counter()
                requests,choices,scores = plan(model,eyes,sensors,routes,
                    torch.stack([f.previous for f in fish]),updates,torch.stack([f.drift for f in fish]),
                    speed=speeds,explore=probes,glide=glide,timing=[f.interception for f in fish],passages=[f.map for f in fish] if passage else None)
                inference_ms = (time.perf_counter()-inference_start)*1000
                if watch and fish[0].elapsed%3==0:
                    write_frame(folder,frame,fish[0],fish[0].geometry(states[0][0])["eyes"][0])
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
                    f.gliding = glide and escape is None and bool(requests[i,3])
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
                    actions.append(f.escape.guard(f.pilot.command(states[i][0]["sensors"],[f.speed,0.,*f.request],preview,glide=f.gliding)))
                    if lateral or f.course is not None:
                        f.stepper.send(envs[i],escape is not None,f.course,states[i][0]["sensors"],f.request[1])
                    if f.pilot.envelope is not None:
                        f.pilot.envelope.sent(actions[-1][0],envs[i].sway)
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
                if detector and 'boundary' in detector:
                    training_seeds.update(step_seeds)
                resets = {}
                finished = []
                for i,(obs,_,arrival,_,info) in enumerate(results):
                    f = fish[i]
                    f.elapsed += 1
                    f.t += int(f.escape.phase==0)
                    hit = info["hits"]>f.contacts
                    f.contacts = info["hits"]
                    if objective!='pursuit':
                        # Goal proximity is not a terminal event in contact tasks.
                        arrival = False
                    end = arrival or f.t>=215 or f.elapsed>=(285 if objective=='pursuit' else 215)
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
                    # Prediction targets use the planner projection. Gaze labels stay rectified.
                    label = target(*observe(obs),delta,hit,arrival)
                    if model.lead is not None:
                        label_obs = f.geometry(obs)
                        view,body_sensors = observe(label_obs)
                        fine = subtile(pack(torch.tensor(label_obs["eyes"]))) if hasattr(gaze,"fine") else None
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
                record = dict(directions=[f.direction for f in fish],planner_ms=inference_ms,samples=step,updates=updates,loss=loss,rate=rate,
                         focus=[f.focus.mode for f in fish] if decision else None,
                         sidestep=[f.stepper.stats for f in fish] if lateral else None,
                         sensing=[f.lookout.stats for f in fish] if scout else None,
                         decision_updates=decision.updates if decision else None,
                         control_plan=shadow.tolist() if shadow is not None else None,
                         control_loss=control_loss,seeds=step_seeds,plan=choices.tolist(),
                         tasks=[Curriculum.task(f.level,f.seed) for f in fish],
                         stages=[f.level for f in fish],escape=[f.escape.phase for f in fish],
                         speed=[f.speed for f in fish],glide=[f.gliding for f in fish],probe=probes.tolist(),loop_gate=float(model.loop.gate.detach()),
                         object_memory=sensors[:,19:].tolist() if model.lead is not None else None,
                         passage=[f.map.stats for f in fish] if passage else None,
                         reef=[f.reef.status for f in fish] if reef is not None else None,
                         attention=[f.attention.mode for f in fish] if scheduler is not None else None,
                         attention_updates=scheduler.counts.tolist() if scheduler is not None else None,
                         eye_pose=sensors[:,15:17].tolist() if gaze is not None else None,
                         eye_command=[e.aim for e in envs] if gaze is not None else None,
                         guidance=[f.guidance.rate.tolist() for f in fish] if pursuit else None,
                         orient_yaw=(oriented[:,0,1]-original[:,0,1]).tolist(),
                         steering=issued,base=routes[:,0].tolist(),gain=(scores.max(1).values-scores[:,0]).tolist(),
                         arrivals=wins,completed=completed,
                         events=[[bool(r[2]),bool(r[4]["hits"])] for r in results])
                if detector and 'boundary' in detector:
                    record['detector_px'] = [f.interception.meta.get('detector_px') for f in fish]
                    record['rim_fit'] = ['boundary' in f.interception.meta for f in fish]
                    if 'hybrid' in detector:
                        record['boundary_method'] = [f.interception.meta.get('boundary_method') for f in fish]
                print(json.dumps(record),file=log,flush=True)
                for i in finished:
                    resets[i] = workers.submit(reset,i,prepare(i))
                for i,job in resets.items():
                    states[i] = job.result()
                if wall and time.monotonic()-then >= wall:
                    snapshots.append(("wall",frame+1,time.monotonic()-then))
                    save("wall")
                    wall = None
                if frame%50==49 or resets:
                    save()
                    print(step,updates,round(loss,4),round(rate,2),wins,completed,flush=True)
            if getattr(args,"probe_count",0):
                import eval_fovea
                snapshots.append(("latest",(step-offset)//args.fish,time.monotonic()-then))
                save()
                for name,n,seconds in snapshots:
                    check = torch.load(folder/(name+".pt"),map_location="cpu",weights_only=True)
                    net = World()
                    net.restore(check["world"])
                    net.passes = check["passes"]
                    net.eval()
                    rows = []
                    for j in range(args.probe_count):
                        result = eval_fovea.swim(envs[0],check,policy,net,args.probe_first+j*75653,
                            folder/f"{name}-{j}.json",stage=4 if crossing else 1)
                        rows.append(result)
                        print(name,j,result["arrival"],result["hits"],result["ticks"],flush=True)
                    (folder/(name+"-probe.json")).write_text(json.dumps(dict(
                        vision=check["vision"],frames=n,elapsed=seconds,results=rows),indent=2))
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
    projection.options(ap)
    ap.add_argument("--native-retina",action=argparse.BooleanOptionalAction,default=None)
    import interceptor
    interceptor.options(ap)
    ap.add_argument('--hybrid-selector',type=Path,help='Calibrated stereo boundary confidence model')
    ap.add_argument('--boundary',type=Path,help='Freeze a learned boundary network for the resumed school')
    ap.add_argument('--attention-mode',choices=('legacy','predictive','stereo','shape'))
    ap.add_argument("--multi-reef",action="store_true")
    ap.add_argument("--eight-routes",action="store_true")
    ap.add_argument("--route-weights",type=Path)
    ap.add_argument("--directional-reefs",action="store_true")
    ap.add_argument("--challenges",action="store_true")
    ap.add_argument("--main-project",action="store_true")
    ap.add_argument("--first-slot",type=int,default=0)
    ap.add_argument("--experiment-seed",type=int)
    ap.add_argument("--headless",action="store_true")
    ap.add_argument("--wall-probe",type=float)
    ap.add_argument("--probe-count",type=int,default=0)
    ap.add_argument("--probe-first",type=int,default=98306021)
    ap.add_argument("--seconds",type=float)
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
    ap.add_argument("--predictive",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--reef-weights",type=Path)
    ap.add_argument("--reef-assist",action="store_true")
    ap.add_argument("--descriptor-weights",type=Path)
    ap.add_argument("--coordinate",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--propulsion",type=Path,help="Frozen surge policy with online capability forecasting")
    ap.add_argument("--learn-speed",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--drag-scale",type=float,default=1.,help="Worker translational resistance multiplier")
    ap.add_argument("--course",type=Path,help="Frozen pectoral course network for the body pilot")
    ap.add_argument("--lateral",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--refine",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--active",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--mapping",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--map-view",action="store_true")
    ap.add_argument("--obstacle",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--decision",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--tracker",choices=("current","shadow","temporal"))
    ap.add_argument("--tracker-weights",type=Path)
    ap.add_argument("--reacquire",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--odometry",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--subpixel",action=argparse.BooleanOptionalAction,default=None)
    ap.add_argument("--glide",action=argparse.BooleanOptionalAction)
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
