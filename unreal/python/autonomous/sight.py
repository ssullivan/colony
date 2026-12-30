"""Read the current stereo pair with the project's learned rim detector.

The frozen World still encodes the scene. This second, narrow channel
lets the steering head see where the detector found a target in each
frame. It has no tracker, extrapolation, route selection or target truth.
"""
import math

import torch
from torch.nn import functional as F

from projection import Vision, rectification
from rim_detector import load_detector, peaks


def camera_angles(detections, poses, focal):
    """Convert rectified pixel locations to body pitch and yaw in radians.

    detections is [frames, two eyes, five detector outputs]. The cameras
    point in parallel. Averaging the two image centers cancels the small
    left/right displacement for a target in front of the fish. The eyes
    can tilt, so a pixel at image center need not be straight ahead.
    """
    x, y, radius, confidence, _ = detections.mean(1).unbind(-1)
    right = (x - 127.5) / focal
    up = (127.5 - y) / focal
    yaw, pitch = poses.deg2rad().unbind(-1)
    # Rotate the camera ray [forward=1, right, up] by eye pitch first.
    # Positive screen y points down. The pilot's positive pitch points up.
    forward = pitch.cos() - pitch.sin() * up
    vertical = pitch.sin() + pitch.cos() * up
    elevation = torch.atan2(vertical, torch.hypot(forward, right))
    azimuth = yaw + torch.atan2(right, forward)
    return torch.stack((elevation, azimuth, radius / focal, confidence), -1)


def fold_detector(detector):
    """Combine each fixed batch normalization with the convolution before it.

    Training uses batch statistics. During evaluation each channel uses a
    constant scale and offset, which PyTorch can apply to the weights once.
    This saves a full read and write of six feature maps on every frame.
    The different rounding order matters in a feedback loop. Keep the
    original detector available for the paired live and replay tests.
    """
    layers = detector.net
    for i, layer in enumerate(layers):
        if isinstance(layer, torch.nn.BatchNorm2d):
            layers[i - 1] = torch.nn.utils.fusion.fuse_conv_bn_eval(layers[i - 1], layer)
            layers[i] = torch.nn.Identity()
    return detector.to(memory_format=torch.channels_last)


class Sight:
    def __init__(self, weights, vision, *, folded=False):
        cfg = Vision(**vision)
        if cfg.mode != 'warped' or cfg.toe != 0.:
            raise ValueError('This detector requires parallel eyes and the trained warped projection')
        self.focal = 128 / math.tan(math.radians(cfg.fov / 2))
        self.half_baseline_m = cfg.baseline_cm / 200
        self.grid = rectification(cfg)
        self.calibration = cfg
        self.detector = load_detector(dict(model=weights))
        if folded:
            self.detector = fold_detector(self.detector)

    @torch.no_grad()
    def __call__(self, images, poses):
        """Process [frames, eyes, 256, 256] together. Live inference uses one frame."""
        return self.locate(self.rectify(images), poses)

    @torch.no_grad()
    def rectify(self, images):
        """Keep rectified pixels for paint sensing without resampling the eyes twice."""
        # Match projection.rectify and rim_detector.prepare(full=True).
        # Keeping both eyes in one tensor avoids a Python loop and a
        # round trip through NumPy. Rounding preserves the trained pixels.
        count = len(images)
        grid = self.grid.expand(count, -1, -1, -1)
        rectified = F.grid_sample(images.float(), grid, padding_mode='border', align_corners=False)
        return rectified.round_()

    @torch.no_grad()
    def locate(self, rectified, poses):
        count = len(rectified)
        maps = self.detector(rectified.reshape(2 * count, 1, 256, 256))
        strongest = peaks(maps)[:, 0].reshape(count, 2, 5)
        return camera_angles(strongest, poses, self.focal)
