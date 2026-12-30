"""Learn where the sphere will move and how much to turn before it gets there."""
import math

import numpy as np
import torch
from torch import nn

from course_hold import InertialTrack
from .benchmark import fingerprint
from .paint import CAMERA_FORWARD, NOSE, RADIUS, RING_RADIUS
from .policy import DT

# Train one model for a single transverse axis, then evaluate up and
# right together. Both have the same units and the same lead problem.
PAST = 65
SPACING = 2
FUTURE = 7
INTERVAL = .5


def sphere_center(box, optics, radius_m=RADIUS):
    """Recover the sphere center in body coordinates from its left-eye rim.

    A sphere near the edge of a perspective image projects to an ellipse.
    Its apparent center lies farther from the image center than the ray
    to the actual sphere center. The error grows quickly as we get close.
    """
    x, y, radius = box
    u = (x - 127.5) / optics.focal
    v = (127.5 - y) / optics.focal
    r = radius / optics.focal
    # The circle fit measures roughly the mean of the two apparent
    # radii. Use their ratio to estimate the short one. In the plane
    # through the short axis, a ray tangent to the sphere makes a
    # right triangle with its radius, giving the forward depth.
    aspect = math.sqrt(1. + (u * u + v * v) / (1. + r * r))
    minor = r / math.sqrt(aspect)
    depth = radius_m * math.hypot(1., 1. / minor)
    # Undo the shift of the ellipse center, then translate from the
    # left eye back to the body. All three components are in meters.
    scale = depth / (1. + minor * minor)
    return np.array([depth + CAMERA_FORWARD, u * scale - optics.half_baseline_m, v * scale])


class Pursuit(nn.Module):
    """Forecast displacement and learn steering through simulated approaches."""

    def __init__(self, past=PAST):
        super().__init__()
        self.past = past
        self.predict = nn.Sequential(
            nn.Linear(2 * past, 96), nn.SiLU(), nn.Linear(96, 64), nn.SiLU(),
            nn.Linear(64, FUTURE))
        self.turn = nn.Sequential(
            nn.Linear(FUTURE + 5, 48), nn.SiLU(), nn.Linear(48, 32), nn.SiLU(),
            nn.Linear(32, 1))

    def forecast(self, positions, valid):
        # The last reliable fix can be several ticks old if the sphere
        # fills the eye. Keep its age in the mask. Relative motion is
        # the same no matter where in the tank the fish started.
        index = valid.float().argmax(-1, keepdim=True)
        anchor = positions.gather(-1, index)
        delta = (positions - anchor) * valid
        # A reflected trajectory should give a reflected prediction.
        # Applying the network to both signs also cancels its offset
        # when all the visible samples are stationary.
        mirrored = torch.cat((delta, -delta))
        features = torch.cat((mirrored, valid.repeat(2, 1)), -1)
        plus, minus = self.predict(features).chunk(2)
        return anchor + (plus - minus) * .5

    def rates(self, offsets, heading, rate, lateral, gap, speed):
        # The fish might already be turning or drifting toward the mark.
        # Give the network both velocities so it can learn when to ease
        # off the fins. Distance and speed do not flip in a mirror.
        signed = torch.cat((offsets, torch.stack((heading, rate, lateral), -1)), -1)
        common = torch.stack((gap, speed), -1)
        mirrored = torch.cat((signed, -signed))
        features = torch.cat((mirrored, common.repeat(2, 1)), -1)
        plus, minus = self.turn(features).squeeze(-1).chunk(2)
        return (plus - minus) * .5


def load_pursuit(path, steering):
    data = torch.load(path, map_location='cpu', weights_only=True)
    if data['schema'] != 1 or data['steering'] != steering.sha256 or data['dt'] != DT:
        raise ValueError('Pursuit requires its matching eyes and sampling clock')
    # The first trials used 33 samples. Keep their exact input shape
    # available when replaying saved decisions.
    model = Pursuit(past=data.get('past', 33))
    model.load_state_dict(data['weights'])
    model.sha256 = fingerprint(path)
    return model.eval().requires_grad_(False)


class Motion:
    """Per-swim observations in a frame that stays level as the fish turns."""

    def __init__(self, model, *, perspective=True, forward_range=True, spin=None):
        self.model = model
        self.ring_track = None
        if spin is not None:
            from .ring_spin import RingTrack
            self.ring_track = RingTrack(spin)
        self.perspective = perspective
        self.forward_range = forward_range
        self.depth = None
        self.track = InertialTrack()
        self.origin = np.zeros(3)
        self.width = model.past * SPACING
        # Duplicate the ring so two strided slices cover the history,
        # even across a wrap. Columns hold up, right and a validity flag.
        self.history = torch.zeros(2 * self.width, 3)
        self.cursor = 0

    def observe(self, sensors):
        # The pilot consumes this exposure *after* steering. Integrate
        # our own current gyro and acceleration without advancing its
        # state twice. A camera turn alone then leaves a fixed disk still.
        self.track.update(sensors)
        self.origin += self.track.velocity * DT
        return self.track.R

    def step(self, sight, pace):
        rotation = self.track.R
        surface = getattr(pace, 'surface', None)
        if pace.box is None:
            relative = np.zeros(3)  # Masked below. No reliable depth.
        elif getattr(self, 'filtered', None) is not None:
            relative = self.filtered
        elif self.perspective:
            scale = surface.rim_scale if surface is not None else 1.
            relative = sphere_center(pace.box, pace.optics, RADIUS * scale)
        else:
            # Replay the original approximation for earlier recordings.
            pitch, yaw = sight[:2].tolist()
            ray = np.array([math.cos(yaw) * math.cos(pitch),
                            math.sin(yaw) * math.cos(pitch), math.sin(pitch)])
            relative = ray * (pace.gap + RADIUS + NOSE)
        center = self.origin + rotation @ relative
        fallback = getattr(getattr(pace,'correction',None),'center_track',None)
        if fallback is not None:
            fallback.observe(center if pace.box is not None else None,self.origin,self.track.velocity,rotation)
        if self.forward_range:
            # The sphere crosses the tank. Swimming sideways toward it
            # does not bring us closer to its depth. Keep the measured
            # depth in the starting frame and subtract the fish's actual
            # forward travel, even when the outline leaves the camera.
            if pace.box is not None:
                if self.depth is None:
                    self.depth = center[0]
                elif surface is not None and self.depth - self.origin[0] < 2.:
                    # At close range the rim can become a single spike
                    # or the inner edge of the tube. The target crosses
                    # at a fixed depth, so preserve the earlier estimate
                    # and use the new measurement only for its bearing.
                    distance = center[0] - self.origin[0]
                    if distance > .1:
                        center = self.origin + (center - self.origin) * (
                            (self.depth - self.origin[0]) / distance)
                else:
                    self.depth += .35 * (center[0] - self.depth)
            if self.depth is not None:
                nose = self.origin[0] + NOSE * rotation[0, 0]
                # Keep signed distance until we account for the tube.
                # Clamping first leaves a permanent 33 cm gap even when
                # the nose has already reached the ring.
                pace.gap = self.depth - RADIUS - nose
        usable = pace.box is not None
        crossing = orbit = None
        if self.ring_track is not None:
            crossing, orbit = self.ring_track.step(surface, center if usable else None)
        if self.ring_track is not None and surface is not None and surface.ring:
            # The history must contain the rim center alone. Add the tube
            # displacement once, at the corresponding future time below.
            pace.gap += RING_RADIUS
        elif surface is not None:
            center, pace.gap = surface.aim(center, pace.gap, RADIUS)
            usable = usable and surface.has_target
        pace.gap = max(0., pace.gap)
        self.cursor = (self.cursor - 1) % self.width
        sample = sight.new_tensor([center[2], center[1], float(usable)])
        self.history[self.cursor] = self.history[self.cursor + self.width] = sample
        rows = self.history[self.cursor:self.cursor + self.width:SPACING]
        valid = rows[:, 2].bool().expand(2, -1)
        if crossing is not None:
            prediction = crossing
        elif valid.any():
            prediction = self.model.forecast(rows[:, :2].T, valid)
        else:
            # No trustworthy contour yet. Let the ordinary visual head
            # acquire the sphere. Never extrapolate from an empty history.
            return None, sight.new_zeros(2, FUTURE)
        if orbit is not None:
            if hasattr(self.ring_track, 'contact_offset'):
                orbit = self.ring_track.contact_offset(orbit, pace.gap, self.track.velocity[0])
            prediction = prediction + RING_RADIUS * orbit
        offsets = prediction - sight.new_tensor(self.origin[[2, 1]])[:, None]
        forward = rotation[:, 0]
        heading = sight.new_tensor([math.asin(np.clip(forward[2], -1., 1.)),
                                    math.atan2(forward[1], forward[0])])
        gyro = sight.new_tensor([-self.track.gyro[1], self.track.gyro[2]])
        lateral = sight.new_tensor(self.track.velocity[[2, 1]])
        if getattr(getattr(pace,'correction',None),'arm',None):
            pace.crossing = offsets,lateral,gyro,float(self.track.velocity[0])
        rates = self.model.rates(offsets, heading, gyro, lateral,
                                 sight.new_full((2,), pace.gap), sight.new_full((2,), pace.speed))
        if hasattr(type(getattr(pace,'correction',None)),'aim_offset'):
            bias=pace.correction.aim_offset(pace)
            if bias is not None:
                shifted=offsets+offsets.new_tensor(bias)[:,None]
                oblique=self.model.rates(shifted,heading,gyro,lateral,
                                         sight.new_full((2,),pace.gap),sight.new_full((2,),pace.speed))
                rates=rates+(oblique-rates).clamp(-.32,.32)
        return rates, prediction
