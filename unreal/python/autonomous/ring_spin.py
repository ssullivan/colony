"""Remember how paint travels around a torus, independently of its center."""
import torch
from torch import nn

from .benchmark import fingerprint
from .policy import DT
from .pursuit import FUTURE, INTERVAL

# At 20 exposures per second this holds ten seconds of paint sightings.
# Each observation is a unit vector (right, up). A missing one is (0, 0).
# Keeping both signs distinguishes clockwise and counterclockwise motion.
WINDOW = 200


class RingSpin(nn.Module):
    """Learn angular velocity from a noisy, incomplete sequence of directions."""

    def __init__(self, *, contrast=False):
        super().__init__()
        self.contrast = contrast
        age = torch.arange(WINDOW) * DT
        # Project onto a range of steady rotations, much as a microphone
        # signal can be broken down into different pitches. A projection
        # is strong if the readings line up after undoing that rotation.
        # Store the table once. Small matrix products handle all frames.
        phases = age[:, None] * torch.linspace(-1.8, 1.8, 37)
        self.register_buffer('ages', age, persistent=False)
        self.register_buffer('cosines', phases.cos(), persistent=False)
        self.register_buffer('sines', phases.sin(), persistent=False)
        self.rate = nn.Sequential(nn.Linear(37, 64), nn.SiLU(), nn.Linear(64, 32),
                                  nn.SiLU(), nn.Linear(32, 1))

    def estimate(self, samples):
        """Return the signed rate and the direction at the newest sample.

        Samples run newest first. Keeping zero rows preserves elapsed time
        through holes in the history. A skipped frame is not a pause in spin.
        """
        right, up = samples.unbind(-1)
        count = samples.square().sum((-1, -2)).clamp_min(1.)
        x = right @ self.cosines - up @ self.sines
        y = up @ self.cosines + right @ self.sines
        strength = (x.square() + y.square()) / count[..., None].square()
        if self.contrast:
            # In the first half second many rates fit almost equally
            # well. Magnify their small differences so the network can
            # learn which way the paint is moving from a short glimpse.
            # The floor keeps roundoff from looking like strong evidence.
            low = strength.amin(-1, keepdim=True)
            spread = strength.amax(-1, keepdim=True) - low
            strength = (strength - low) / spread.clamp_min(.02)
        # Reflecting the image reverses rotation. Give both orientations
        # the same weights so this is true even for a short, noisy glimpse.
        both = torch.stack((strength, strength.flip(-1)), dim=-2)
        forward, reverse = self.rate(both).squeeze(-1).unbind(-1)
        omega = forward - reverse

        # Bring every sighting forward to the time of the newest one.
        # Averaging these vectors reduces noise without mixing angles
        # from different moments or jumping at the +180/-180 boundary.
        angle = omega[..., None] * self.ages
        c, s = angle.cos(), angle.sin()
        x = (right * c - up * s).sum(-1)
        y = (up * c + right * s).sum(-1)
        return omega, torch.stack((x, y), -1) / count[..., None]

    @staticmethod
    def project(omega, direction, seconds):
        """Advance a single learned rotation to all requested future times."""
        angle = omega[..., None] * seconds
        c, s = angle.cos(), angle.sin()
        x, y = direction.unbind(-1)
        x, y = x[..., None], y[..., None]
        return torch.stack((x * c - y * s, y * c + x * s), dim=-1)


def load_spin(path, reader=None):
    data = torch.load(path, map_location='cpu', weights_only=True)
    if (data['schema'] != 1 or data['dt'] != DT or
            (reader is not None and data['reader'] != reader.sha256)):
        raise ValueError('Ring rotation requires the recorded camera rate and surface reader')
    model = RingSpin(contrast=data.get('contrast', False))
    model.reader = data['reader']
    model.load_state_dict(data['weights'])
    model.sha256 = fingerprint(path)
    return model.eval().requires_grad_(False)


class SpinMemory:
    """Keep the last learned rotation alive while the paint is out of sight."""

    def __init__(self, model):
        self.model = model
        # Duplicate the rolling window so even across its seam the network
        # reads one contiguous view. An update writes two tiny rows instead
        # of shifting the entire history on every exposure.
        self.window = torch.zeros(2 * WINDOW, 2)
        self.cursor = 0
        self.rate = self.anchor = None
        self.age = 0
        self.seconds = torch.arange(FUTURE) * INTERVAL

    def step(self, direction):
        """Accept a measured (right, up) pair or None for one missing frame."""
        self.cursor = (self.cursor - 1) % WINDOW
        if direction is not None:
            row = torch.as_tensor(direction, dtype=torch.float32)
            self.window[self.cursor] = self.window[self.cursor + WINDOW] = row
            samples = self.window[self.cursor:self.cursor + WINDOW]
            self.rate, self.anchor = self.model.estimate(samples)
            self.age = 0
        else:
            self.window[self.cursor] = self.window[self.cursor + WINDOW] = 0.
            if self.anchor is None:
                return None
            self.age += 1

        # Only real measurements may revise the rate. Reusing a prediction
        # as a new sighting would make the fish increasingly confident in
        # its own errors. During a gap just advance the time of evaluation.
        return self.model.project(self.rate, self.anchor, self.seconds + self.age * DT)


class RingTrack:
    """Separate two motions that need not have the same speed or period."""

    def __init__(self, model):
        from .intercept_models import Harmonic

        self.spin = SpinMemory(model)
        self.center = Harmonic()
        self.log = []

    def step(self, surface, center):
        ring = surface is not None and surface.ring
        if not ring and self.spin.anchor is None:
            # Most sphere swims never need any rotation work. Preserve
            # one log row per exposure for exact replay of mixed panels.
            self.log.append((0., 0., 0.))
            return None, None
        direction = surface.direction[1:] if ring and surface.direction is not None else None
        curve = self.spin.step(direction)
        # Log the predicted direction separately from the reader. This
        # makes it possible to score the blind interval without counting
        # predictions as successful detections.
        if curve is None:
            self.log.append((0., 0., 0.))
        else:
            self.log.append((*curve[0].tolist(), float(self.spin.rate)))
        if not ring:
            return None, None
        # Fit the existing crossing model to the outline alone. Even when
        # the paint is hidden the rim can still give a new center estimate.
        point = None if center is None else (center[2], center[1])
        positions = self.center.update(point)
        if positions is not None:
            positions = torch.as_tensor(positions.T, dtype=torch.float32)
        # Paint is measured as (right, up). The fins expect (pitch, yaw),
        # so the first steering row must be the vertical component.
        offset = None if curve is None else curve.T.flip(0)
        return positions, offset
