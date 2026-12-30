"""Measure the visible paint without fitting a rotation or choosing an arrival time."""
import math
import numpy as np
import torch

from rotation_memory import mark
from surface_aim import dark_center, silhouette

from .policy import DT
from .timing import PaintHistory

# Physical dimensions in meters. The forward camera is ahead of the
# body's center, and contact occurs at the nose, before centers coincide.
RADIUS = .425
# The center of the torus tube lies 78% of the way from the hole's
# center to the outside edge. The remaining 22% is the tube's radius.
RING_FRACTION = .78
RING_RADIUS = RING_FRACTION * RADIUS
CAMERA_FORWARD = .12
NOSE = .15


def read_cap(image, box, focal, rotation=None, *, signed=False):
    """Return transverse magnitudes and visibility, or the signed stabilized normal.

    A dark rim shadow can resemble paint. Require a bounded dark patch
    and a closed contrasting edge. The edge fit gives a camera-relative
    normal, a unit vector from the sphere center toward the mark.
    """
    if dark_center(image, *box) is None:
        return None
    detection = mark(image, box, focal)
    if detection is None:
        return None
    normal, _ = detection
    cx, cy, _ = box
    forward = np.array([focal, cx - 127.5, 127.5 - cy])
    forward /= np.linalg.norm(forward)
    # At the limb an almost edge-on patch is indistinguishable from
    # shading. Use only the well-resolved inner part of the visible arc.
    if -normal @ forward < .83:
        return None
    if rotation is not None:
        # A turn of the fish can sweep the paint across the image even
        # if the ball is still. Undo the camera turn using only the
        # measured orientation. The network must infer the spin itself.
        stabilized = rotation @ normal
        if signed:
            return stabilized
        _, right, up = stabilized
        return abs(right), abs(up), 1.
    right = np.array([-forward[1], forward[0], 0.])
    right /= np.linalg.norm(right)
    up = np.cross(forward, right)
    return abs(normal @ right), abs(normal @ up), 1.


class Pace:
    """One swimmer's optical range estimate and history of actual observations."""

    def __init__(self, model, optics, *, blind=False, track=False, reader=None,
                 ring_drive=False, paint_frames=None):
        self.model = model
        if (ring_drive or paint_frames is not None) and reader is None:
            raise ValueError('Ring speed and paint cutoffs require the surface reader')
        self.ring_drive = ring_drive
        self.surface = None
        if reader is not None:
            from .surface_reader import SurfaceTrack
            if blind or not model.stabilized:
                raise ValueError('Surface vision needs stabilized timing and unmasked paint')
            self.surface = SurfaceTrack(reader, paint_frames=paint_frames)
        self.correction = None
        self.normal = self.crossing = None
        self.optics = optics
        self.focal = optics.focal
        self.blind = blind
        self.track = track
        self.detections = 0
        self.history = PaintHistory()
        self.box = self.gap = None
        self.confidence = 0.

    def observe(self, eyes, pose, speed, *, rotation=None):
        if self.correction is not None:
            self.forward = float(rotation[0, 0])
        if self.model.stabilized and rotation is None:
            raise ValueError('Stabilized paint timing needs the measured orientation from pursuit')
        rectified = self.optics.rectify(torch.as_tensor(eyes)[None])
        image = rectified[0, 0].numpy()
        self.speed = speed
        if self.gap is not None:
            # Once the disk fills the image its outer edge is lost. Carry
            # range with measured forward motion until a plausible fit
            # returns. This integrates the body, never the hidden paint.
            self.gap = max(0., self.gap - DT * speed)

        predicted_gap = self.gap
        self.box, bearing = self.locate(rectified, pose, image)
        self.normal = self.crossing = None
        observation = None
        if self.surface is not None:
            observation = self.surface.observe(rectified[0, 0], self.box, self.focal, rotation)
        if self.box is not None:
            # Correct gradually. At long range a one-pixel change in the
            # radius can look like a sudden jump in swimming speed.
            self.gap += .35 * (self.distance(self.box) - self.gap)
            if getattr(self.correction,'arm',None) and not self.blind:
                self.normal = self.cap_direction(image, rotation)
                if hasattr(self.correction,'mask'):
                    self.normal = self.correction.mask.apply(self.normal)
                if self.normal is not None:
                    observation = (abs(self.normal[1]),abs(self.normal[2]),1.)
            elif self.surface is None:
                observation = read_cap(image, self.box, self.focal,
                                       rotation if self.model.stabilized else None)
        if self.box is None and hasattr(self.correction,'mask'):
            self.correction.mask.apply(None)
        mask = getattr(self.correction,'mask',None)
        if mask is not None and mask.active and mask.channel in ('outline','image'):
            # Use the fitted disk only to extract paint in the outline ablation.
            # Do not feed its range or bearing to either control head.
            self.gap = predicted_gap
            self.box = None
            bearing = torch.zeros_like(bearing)
        # The blind comparison keeps all the same range sensing and
        # motor feedback. Only the evidence of the moving mark is removed.
        if self.blind or observation is None:
            observation = (0., 0., 0.)
        self.window = self.history.push(torch.tensor(observation, dtype=torch.float32))
        return bearing

    def cap_direction(self, image, rotation):
        return read_cap(image, self.box, self.focal, rotation, signed=True)

    def locate(self, rectified, pose, image):
        """Find the current disk and the four inputs to the learned turn head."""
        box = silhouette(image, *self.box) if self.box is not None else None
        if self.track and box is not None:
            # A good outline in the new frame already tells us where the
            # sphere is. Keep the last detector confidence but update
            # bearing and size from this frame. We still read paint every tick.
            if self.plausible(box):
                return box, self.bearing(box, box[2] / self.focal, pose)
            box = None

        sight = self.optics.locate(rectified, pose[None])[0]
        self.detections += 1
        pitch, yaw, radius, self.confidence = sight.tolist()
        if box is None:
            # The stereo midpoint is close enough to seed a left-eye
            # outline fit when we have no reliable previous outline.
            hint = (127.5 + self.focal * math.tan(yaw), 127.5 - self.focal * math.tan(pitch),
                    self.focal * radius)
            box = silhouette(image, *hint)
            if self.gap is None:
                self.gap = self.distance(box or hint)
        if box is None or not self.plausible(box):
            return None, sight
        return box, self.bearing(box, radius, pose)

    def bearing(self, box, radius, pose):
        # As the sphere fills the view the detector can lock onto one
        # edge of the moving cap instead of the object. Use the center
        # of the measured outer contour for both steering and range.
        # The left camera sits off the body center line. Its apparent
        # offset grows as we approach. Remove it before asking for a turn.
        cx, cy, _ = box
        depth = self.distance(box) + RADIUS + NOSE - CAMERA_FORWARD
        right = (cx - 127.5) / self.focal - self.optics.half_baseline_m / depth
        up = (127.5 - cy) / self.focal
        return pose.new_tensor([math.atan2(up, math.hypot(1., right)),
                                math.atan(right), radius, self.confidence])

    def plausible(self, box):
        # A sudden jump in apparent distance usually means we have fit
        # the outline of the paint itself. Reject it before it biases range.
        gap = self.gap
        if self.surface is not None:
            # This fit estimates distance from the outer silhouette. A
            # ring's actual contact surface lies farther back. Comparing
            # those two distances directly rejects good close-up views.
            if self.surface.ring:
                gap = max(0., gap - .78 * RADIUS)
            else:
                gap /= self.surface.rim_scale
        return abs(self.distance(box) - gap) <= max(.30, .25 * gap)

    def distance(self, box):
        # The sine of a sphere's angular radius is radius / range.
        radius_px = max(1., box[2])
        center = RADIUS * math.hypot(1., self.focal / radius_px)
        return max(0., center + CAMERA_FORWARD - RADIUS - NOSE)

    def request(self, original):
        feedback = original.new_tensor([self.gap, self.speed, float(original)])
        if self.ring_drive and self.surface.ring:
            # The cap clock slows down to wait for a mark to come around
            # the front. A ring sector never goes behind a sphere. Let
            # the recurrent World-backed actor keep its own speed request.
            speed = original
            forecast = self.model.predict(self.window.flatten())
        else:
            speed, forecast = self.model(self.window, feedback)
        if getattr(self.correction,'arm',None):
            speed, forecast = self.correction.request(self, forecast, feedback)
        elif self.correction is not None:
            curve = self.correction.step(forecast.numpy(), self.window[0].tolist(), self.forward)
            forecast = torch.from_numpy(curve)
            speed = self.correction.drive(torch.cat((forecast, feedback))).squeeze(-1)
        # Keep the input and predicted curve for offline calibration.
        # This is a copy because the history buffer wraps during the swim.
        return speed, torch.cat((self.window[0], feedback, forecast))
