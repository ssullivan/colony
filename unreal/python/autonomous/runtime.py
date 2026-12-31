"""The independent fish. Only sensor processing, the student and motor control run here."""
from collections import deque
from time import perf_counter

import torch

import matched_retina
from course_hold import CourseHold, load_course
from curriculum import Escape
from envelope import Envelope
from pilot import Pilot
from surge import restore
from world import World

from .contracts import Request
from .controller import escape_direction
from .policy import DT, HISTORY_WIDTH, bounded, inputs, request_values


def make_world(bundle):
    model = World()
    model.restore(bundle['weights'])
    model.passes = bundle['passes']
    model.matched = True
    model.horizon = bundle['horizon']
    return model.eval().requires_grad_(False)


class Body:
    """Share the trained weights, reset every integrator and delay estimate per swim."""

    def __init__(self, paths):
        self.pilot = Pilot(paths['body'])
        self.surge = restore(paths['surge'], paths['body'])
        self.course_net = load_course(paths['course'], paths['body'])

    def reset(self):
        self.escape = Escape()
        self.course = CourseHold(self.course_net)
        pilot = self.pilot
        pilot.reset()
        pilot.envelope = pilot.speed_estimate = Envelope(pilot, self.surge, True)

    def execute(self, sensors, selected, plan=None):
        pilot = self.pilot
        pilot.envelope.observe(sensors)
        override = self.escape.step(sensors, pilot, escape_direction(sensors))
        forced = override is not None
        applied = Request.from_escape(override) if forced else selected
        fin = self.course.step(sensors, applied.yaw_rad_s, escape=forced)
        # No future route is available to the motor delay compensator.
        # Giving it even a single teacher turn here would steer the fish.
        motors = self.escape.guard(pilot.command(sensors, applied.pilot_command(), glide=applied.glide))
        if plan is not None and not forced:
            motors = self.escape.guard(plan[:4].astype('float32'))
            fin = float(plan[4])
        pilot.envelope.sent(motors[0], fin)
        return applied, motors, fin, forced


class Independent:
    """A single swim. No reset seed, target geometry or simulator reward enters this object."""

    def __init__(self, world, student, body, limit, painted, *, choose=None, gaze=None,
                 ablate=None, steering=None, timing=None, motion=None):
        self.world, self.student, self.body = world, student, body
        if steering is not None and (choose is not None or ablate is not None):
            # An action sampled by PPO or chosen by lookahead must not be
            # rewritten after its probability or return has been computed.
            raise ValueError('Visual steering requires direct actor inference')
        self.steering = steering
        if timing is not None and (steering is None or gaze is not None or not painted):
            raise ValueError('Paint timing requires centered visual steering on a painted target')
        self.timing = timing
        if motion is not None and timing is None:
            raise ValueError('Pursuit requires paint timing and optical range')
        self.motion = motion
        self.choose, self.gaze, self.ablate = choose, gaze, ablate
        body.reset()
        self.remaining = limit
        self.painted = painted
        self.state = None
        self.previous = torch.zeros(HISTORY_WIDTH)
        self.pictures = deque(maxlen=4)
        self.poses = deque(maxlen=4)

    def observe(self, eyes, sensors, eye_pose):
        # World was trained on two stereo pairs 200 ms apart. Before four
        # ticks have elapsed, repeat the first available pair, just as Fish
        # does. Retain the measured pose, since a gaze request can lag.
        image = matched_retina.pack(torch.as_tensor(eyes))
        pose = torch.tensor(eye_pose)
        pair = torch.cat((image, self.pictures[0] if self.pictures else image))
        poses = torch.cat((pose, self.poses[0] if self.poses else pose))
        self.pictures.append(image)
        self.poses.append(pose)
        # The bridge exposes a read-only view of shared memory. Copy the
        # fifteen floats before the worker replaces them on the next step.
        body = torch.tensor(sensors)
        if hasattr(type(self.student),'encode_eyes'):
            encoded = self.student.encode_eyes(eyes)
        else:
            encoded = self.world.encode(pair[None], torch.cat((body, poses))[None])[0]
        row = inputs(encoded, body, poses, encoded.new_tensor([self.remaining * DT]),
                     self.previous, self.painted)
        if self.ablate == 'history':
            row[-HISTORY_WIDTH:] = self.student.center[-HISTORY_WIDTH:]
        if self.ablate == 'vision':
            row[:64] = self.student.center[:64]
        return row

    @torch.inference_mode()
    def step(self, eyes, sensors, pose):
        row = self.observe(eyes, sensors, pose)
        sight = None
        if self.timing is not None:
            # Envelope has seen the previous exposure. Its speed estimate
            # is available now, before the pilot integrates the new frame.
            speed = self.body.pilot.envelope.speed
            correction = getattr(self.timing,'correction',None)
            if hasattr(correction,'body_state'):
                correction.body_state(sensors,self.body.pilot.envelope,self.remaining)
            # Read body motion once. Both the cap and the center of the
            # moving sphere belong to the same camera exposure.
            rotation = self.motion.observe(sensors) if self.motion is not None else None
            sight = self.timing.observe(eyes, self.poses[-1], speed, rotation=rotation)
        elif self.steering is not None:
            sight = self.steering.measure(eyes, self.poses[-1])
        started = perf_counter()
        if self.ablate == 'reset':
            self.state = None
        features, self.state = self.student.beliefs(row.view(1, 1, -1), self.state)
        belief = features[0, 0]
        movement, glide, value = self.student.decode(belief, row[-HISTORY_WIDTH:])
        motion_record = None
        if sight is not None:
            # Until we have a reliable outline, the original turn head
            # can still acquire a target using the stereo detector.
            rates = None
            if self.motion is not None:
                rates, motion_record = self.motion.step(sight, self.timing)
            if rates is None:
                rates = self.steering.head(sight)
            correction = getattr(self.timing,'correction',None)
            if hasattr(type(correction),'redirect'):
                rates = correction.redirect(rates)
            movement = torch.cat((rates, movement[2:]))
        timing_record = None
        mentor = None
        learner = None
        use_learner = False
        if self.timing is not None:
            # The timing head was trained on speed-controlled approaches.
            # Keep feedback engaged so slowing down can command reverse
            # thrust. Cutting power instead would let the fish coast.
            movement[2], timing_record = self.timing.request(movement[2])
            if vars(self.timing).get('recurrent') is not None:
                mentor = bounded(movement).clone()
                proposal,value = self.timing.recurrent.step(
                    sight,timing_record,motion_record,row[64:79],self.timing,self.motion)
                control = self.timing.recurrent
                if control.approach is not None:
                    base = mentor if control.approach.guided else proposal
                    proposal = control.approach.apply(control.tick,base)
                learner = bounded(proposal)
                movement,use_learner = self.timing.recurrent.choose(learner,mentor)
            glide = glide.new_tensor(-1.)
        sample = None
        if self.choose is None:
            selected = Request(*bounded(movement).tolist(), bool(glide >= 0))
        else:
            selected, sample = self.choose(row, belief, movement, glide)
        aim = (0., 0.) if self.gaze is None else self.gaze(belief).tolist()
        actor_ms = (perf_counter() - started) * 1000
        planner = vars(self.timing).get('hull_plan') if self.timing is not None else None
        if planner is None:
            applied, motors, fin, forced = self.body.execute(sensors, selected)
        else:
            plan = planner.request(self.timing,self.motion,sensors,float(self.previous[-1]),eyes,motion_record)
            applied, motors, fin, forced = self.body.execute(sensors,selected,plan)
        history = torch.tensor((*request_values(applied), *motors, fin), dtype=torch.float32)
        self.previous = history
        self.remaining -= 1
        probability = value.sigmoid()
        if getattr(self.choose, 'prediction', None) is not None:
            probability = value.new_tensor(self.choose.prediction)
        return dict(x=row, proposed=request_values(selected), executed=history, forced=forced,
                    value=probability, sample=sample, aim=aim, actor_ms=actor_ms,
                    sight=sight, timing=timing_record, motion=motion_record, mentor=mentor,
                    learner=learner,use_learner=use_learner)
