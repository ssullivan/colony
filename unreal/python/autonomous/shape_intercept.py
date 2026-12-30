"""Select the tube or cap controller from early eye crops alone."""
from . import phase_guard
from .lead_control import LeadMotion
from .outer_split import MOTION
from .paint import Pace
from .pursuit import Motion
from .ring_rate import CircularFit, ContactTrack
from .spin_trial import RUNS
from .surface_reader import TORUS, SurfaceTrack, crop, load_reader


class ShapePace(Pace):
    def __init__(self, clock, optics, reader):
        super().__init__(clock, optics, track=True)
        self.reader = reader
        self.correction = phase_guard.control(clock, 'intercept', MOTION)
        self.frames = self.votes = 0
        self.decided = False

    def locate(self, rectified, pose, image):
        box, sight = super().locate(rectified, pose, image)
        if not self.decided and box is not None:
            logits, _, _ = self.reader(crop(rectified[0, 0], box))
            self.votes += int(float(logits.softmax(0)[TORUS]) > .95)
            if self.votes >= 3:
                self.surface = SurfaceTrack(self.reader)
                self.surface.rows.extend([(0., 0., 0., 0.)]*self.frames)
                self.surface.votes[TORUS] = self.votes
                self.ring_drive = True
                self.correction = None
        self.frames += 1
        self.decided = self.ring_drive or self.frames >= 20
        return box, sight


class ShapeMotion(LeadMotion):
    def __init__(self, lead, spin):
        super().__init__(lead)
        self.spin = spin

    def step(self, sight, pace):
        if not pace.ring_drive:
            return super().step(sight, pace)
        if self.ring_track is None:
            self.ring_track = ContactTrack(self.spin)
            self.ring_track.log.extend([(0., 0., 0.)]*(pace.frames-1))
        return Motion.step(self, sight, pace)


def make_factory(visual, clock, lead):
    reader = load_reader(RUNS/'reader-1/reader.pt', visual)
    spin = CircularFit(reader)

    def new_swim(*_):
        return dict(steering=visual, timing=ShapePace(clock, visual.sight, reader),
                    motion=ShapeMotion(lead, spin))
    return new_swim
