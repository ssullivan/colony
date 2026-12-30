"""Read a small, scale-normalized crop of the target from the left eye."""
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .benchmark import fingerprint
from .paint import RING_FRACTION, read_cap

# Leave background around the target. The edge, hole and raised spikes
# distinguish shapes even when the paint has turned out of sight.
SIDE = 24
_axis = torch.linspace(-1.22, 1.22, SIDE)
_y, _x = torch.meshgrid(_axis, _axis, indexing='ij')
_GRID = torch.stack((_x, _y), -1)
SMOOTH, SPIKY, TORUS = range(3)


def crop(image, box):
    """Sample exactly the same patch in live swims and offline training."""
    cx, cy, radius = box
    # grid_sample maps the center of pixel 127.5 to zero in a 256 px eye.
    center = _GRID.new_tensor((cx - 127.5, cy - 127.5))
    grid = (_GRID * radius + center) / 128.
    return F.grid_sample(image[None, None], grid[None], align_corners=False)[0, 0]


def basis(box, focal, rotation):
    """Axes pointing towards the eye, to image right and up, in tank coordinates."""
    x, y, _ = box
    forward = np.array([focal, x - 127.5, 127.5 - y])
    forward /= np.linalg.norm(forward)
    right = np.array([-forward[1], forward[0], 0.])
    right /= np.linalg.norm(right)
    return rotation @ np.stack((-forward, right, np.cross(forward, right)), axis=1)


class SurfaceReader(nn.Module):
    """Separate the question 'can I see paint?' from 'where is it?'."""

    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(SIDE * SIDE, 128), nn.SiLU(),
                                 nn.Linear(128, 64), nn.SiLU(), nn.Linear(64, 7))

    def forward(self, patches):
        # One small pass produces three scores for the shape, one for
        # visibility and three components of a direction. A direction
        # is a vector, so +179° and -179° are nearly the same answer.
        # Working in angles would place them at opposite ends of a scale.
        return self.net(((patches - 128.) / 64.).flatten(-2)).split((3, 1, 3), -1)


def load_reader(path, visual):
    data = torch.load(path, weights_only=True, map_location='cpu')
    if data['schema'] != 1 or data['steering'] != visual.sha256:
        raise ValueError('Surface reader needs its original eye calibration')
    net = SurfaceReader()
    net.load_state_dict(data['weights'])
    net.sha256 = fingerprint(path)
    return net.eval().requires_grad_(False)


class SurfaceTrack:
    """One swimmer's measurements. Only the frozen reader is shared."""

    def __init__(self, reader, *, paint_frames=None):
        self.reader = reader
        self.paint_frames = paint_frames
        self.votes = torch.zeros(3)
        self.shape = SMOOTH
        self.direction = None
        self.rows = []

    @torch.inference_mode()
    def observe(self, image, box, focal, rotation):
        self.direction = None
        if box is not None:
            classes, confidence, vector = self.reader(crop(image, box))
            # The object does not change during a swim. Accumulate evidence
            # so one blurred outline cannot turn a solid ball into a ring.
            self.votes.add_(classes.softmax(0))
            self.shape = int(self.votes.argmax())
            # Optional experiment. The outline and shape are still
            # available after the cutoff, but no measured paint vector
            # may reach the clock, the rotation memory or the log.
            hidden = self.paint_frames is not None and len(self.rows) >= self.paint_frames
            if not hidden and self.shape == SMOOTH:
                # Smooth spheres have a clean circular paint boundary.
                # Keep the existing geometric fit for that familiar case.
                self.direction = read_cap(image.numpy(), box, focal, rotation, signed=True)
            elif not hidden and confidence.sigmoid().item() > .75:
                axes = basis(box, focal, rotation)
                direction = axes @ vector.numpy()
                if self.shape == TORUS:
                    # The tube rotates in the plane across the tank. Undo
                    # the camera turn before measuring direction in that plane.
                    direction[0] = 0.
                length = np.linalg.norm(direction)
                # Conflicting directions can average to almost zero.
                # Normalizing that vector would turn tiny pixel noise
                # into an apparently definite instruction to steer.
                if length > .5:
                    self.direction = direction / length
        # Zero is a missing measurement. A real direction has length one.
        # Record both signs for independent angular checks after the swim.
        xyz = self.direction if self.direction is not None else (0., 0., 0.)
        self.rows.append((self.shape, *xyz))
        if self.direction is None or self.shape == TORUS:
            # Ring paint is visible as it circles the hole. Its sideways
            # position belongs to pursuit, not the cap's visibility clock.
            return None
        if self.shape == SPIKY and self.direction @ axes[:, 0] < .83:
            # Keep this detection for evaluation. The speed model learned
            # from the inner arc only. Feeding it sightings at the limb
            # makes the sweep appear wider and changes the predicted rate.
            return None
        return abs(xyz[1]), abs(xyz[2]), 1.

    @property
    def rim_scale(self):
        # The outline fit passes between the 42.5 cm base and 51 cm tips.
        # Using the base alone made the fish think it had arrived too soon.
        return 1.08 if self.shape == SPIKY else 1.

    @property
    def ring(self):
        return self.shape == TORUS

    @property
    def has_target(self):
        # A detected ring with no paint direction gives a valid depth,
        # but feeding its center to steering would point through the hole.
        return not self.ring or self.direction is not None

    def aim(self, center, gap, radius):
        """Express both shapes in the coordinates the pursuit head learned."""
        if self.shape != TORUS:
            return center, gap
        # Steering at a torus center would send the nose through the hole.
        # Track the moving paint on the tube's center line. The learned
        # forecaster can then lead this point exactly as it leads a ball.
        # Only the tube thickness extends towards the fish, so it has to
        # travel farther than it would to reach a sphere of the same width.
        major = RING_FRACTION * radius
        if self.direction is not None:
            center = center + major * self.direction
        return center, max(0., gap + major)
