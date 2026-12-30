"""The teacher plans a swim. A shadow observes it or a student takes control."""
from copy import deepcopy
from time import perf_counter

import torch

from .contracts import Request
from .capture import encode_observation
from .policy import Swimmer


class WorldProbe:
    """Exercise the student wiring before we have an imitation checkpoint.

    Predict the next body rotation during a straight, slow swim and oppose
    it. This is a diagnostic for axis order and feedback, not a trained
    interception policy. It never receives a goal, route or teacher action.
    """

    def __init__(self, world):
        # A shadow is a second controller that observes but cannot act. Copy
        # the frozen weights once per episode. Constructing a new World would
        # draw random initial weights and change the teacher's random stream.
        self.world = deepcopy(world).eval()
        self.cruise = torch.tensor([[[0., 0., .8]]])

    def request(self, eyes, sensors, embedding):
        # The first 19 values are body sensors and measured eye poses. The
        # remaining fields contain the teacher's compensated target bearing.
        # Clone only the compact embedding when perception already made one.
        visual = self.world.visual_embedding(eyes[None].clone()) if embedding is None else embedding.clone()
        state = self.world.encode(None, sensors[None, :19].clone(), visual)
        prediction = self.world.imagine(state, self.cruise)[0, 0]
        # world.target divides the gyro by two. Positive sensor pitch means
        # nose down, but the pilot requests nose up. Yaw has the same sign.
        # Limit this diagnostic turn to half a radian per second so a bad
        # forecast cannot turn the wiring test into a full-speed spin.
        pitch, yaw = prediction[33:35].clamp(-.25, .25).tolist()
        return Request(2 * pitch, -2 * yaw, .8)


def escape_direction(sensors):
    # Keep turning with the measured yaw rather than reversing momentum
    # during a retreat. Straight swimming uses a repeatable right-hand tie.
    # Escape.step still decides whether the hull has stalled or hit anything.
    return float(sensors[7]) >= 0.


class DecisionAudit:
    """One swim. Keep audit fields out of the model's observation."""

    def __init__(self, mode, world, network=None, limit=215, transfer=None):
        if mode not in ('teacher', 'shadow', 'student'):
            raise ValueError('Unknown controller mode')
        self.mode = mode
        self.independent = mode == 'student'
        self.transfer = transfer
        self.teacher_calls = 0
        self.student = Swimmer(network, limit) if network is not None else None
        self.world = world
        self.probe = None if mode == 'teacher' or self.student else WorldProbe(world)
        self.overrides = 0

    def begin(self):
        # Make a fresh dictionary. Older ticks still reference their owners
        # while the episode is buffered for a single write after the swim.
        self.owners = dict(goal=None, timing=None, crossing=None, gaze=None,
                           route=None, pursuit=None, passage=None, candidates=None)
        self.previous_goal = self.previous_cost = self.previous_crossing = None
        self.proposed = None
        self.encoded = None
        self.teacher = None
        self.probe_ms = 0.

    def select(self, teacher):
        """Separate a teacher label from permission to command the pilot."""
        self.teacher_calls += 1
        self.teacher = teacher
        if self.transfer == 'drive':
            # Combine once before escape. A subsequent launch decision
            # must never silently change the student's tail request.
            return Request(teacher.pitch_rad_s, teacher.yaw_rad_s,
                           self.proposed.speed_mps, self.proposed.glide)
        if self.transfer == 'corrections':
            return self.proposed
        return teacher

    def guidance(self, name, target, passage):
        # Several planners can refine the same target during one exposure.
        # Goal arrays are updated in place, so comparing object identities
        # would silently credit the first planner with the last correction.
        goal = None if target.goal is None else tuple(target.goal)
        cost = None if target.cost is None else tuple(target.cost)
        crossing = getattr(passage, 'crossing', None)
        if goal != self.previous_goal:
            self.owners['goal'] = name if goal is not None else None
        if cost != self.previous_cost:
            self.owners['timing'] = name if cost is not None else None
        if crossing is not self.previous_crossing:
            self.owners['crossing'] = name if crossing is not None else None
        self.previous_goal, self.previous_cost, self.previous_crossing = goal, cost, crossing

    def observe(self, eyes, sensors, embedding):
        if self.student:
            start = perf_counter()
            # Reuse the frozen visual calculation when the teacher has
            # already done it. The student combines this encoding with its
            # own sensor inputs and command history, never the planned route.
            self.encoded = encode_observation(self.world, eyes, sensors, embedding)
            self.proposed = self.student.request(self.encoded, sensors)
            self.probe_ms = (perf_counter() - start) * 1000
        elif self.probe is not None:
            start = perf_counter()
            self.proposed = self.probe.request(eyes, sensors, embedding)
            self.probe_ms = (perf_counter() - start) * 1000

    def record(self, fish, env, selected, applied, preview, course):
        escaping = bool(fish.escape.phase)
        self.overrides += int(escaping)
        owner = 'WorldProbe' if self.independent else 'World.plan'
        if self.independent and self.student:
            owner = 'Student'
        if escaping:
            owner = 'Escape'
        fin = 'Sidestep' if fish.lateral else None
        if course is not None:
            fin = 'CourseHold' if course.stats['mode'] == 'hold' else 'Sidestep'
        self.owners.update(
            speed=owner, heading=owner, glide=owner,
            escape_direction='gyro' if self.independent else 'teacher scores',
            pilot_preview='teacher route' if preview is not None and fish.pilot.adapter.delay else None,
            fin='Escape' if escaping else fin, motors='Pilot', guard='Escape' if escaping else None)
        if self.transfer == 'drive' and not escaping:
            self.owners['heading'] = 'World.plan'
        return dict(owners=self.owners, before_escape=selected.record(), applied=applied.record(),
                    teacher=self.teacher.record() if self.teacher and self.transfer else None,
                    escape_phase=fish.escape.phase, gaze_deg=list(map(float, env.aim)),
                    success_probability=self.student.success if self.student else None,
                    probe=self.proposed.record() if self.proposed is not None else None,
                    probe_ms=self.probe_ms)
