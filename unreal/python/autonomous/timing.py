"""One speed decision from recent views of the rotating cap and body feedback."""
import torch
from torch import nn

from .benchmark import fingerprint
from .policy import DT

# Record one sample per 100 ms. Seven seconds covers a slow turn plus
# partial views on either side. The first row of a window is always now.
SAMPLES = 70
STRIDE = 2
# A forecast is the expected cosine of the angle between the paint and
# the approaching fish. +1 faces us, 0 is side-on, -1 faces away.
HORIZONS = 29
HORIZON_SECONDS = .25


class Sweep(nn.Module):
    """Predict one rotating mark consistently across all future times.

    A separate prediction for every quarter second can move the expected
    arrival time even when no new observation comes in. Predict the angle
    and rate at the last sighting instead. A cosine converts that learned
    motion into the same alignment curve the speed network already reads.
    """

    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(2 * SAMPLES, 96), nn.SiLU(),
            nn.Linear(96, 64), nn.SiLU(), nn.Linear(64, 3))
        self.register_buffer('prior', torch.zeros(HORIZONS))
        self.register_buffer('slots', torch.arange(SAMPLES), persistent=False)
        self.register_buffer('times', torch.arange(HORIZONS) * HORIZON_SECONDS, persistent=False)

    def estimate(self, inputs):
        history = inputs.unflatten(-1, (SAMPLES, 3))
        visible = history[..., 2]
        # Horizontal and vertical displacement are components of the same
        # rotating radius. Its length also works for a tilted rotation.
        radius = torch.linalg.vector_norm(history[..., :2], dim=-1)
        age = visible.argmax(-1, keepdim=True)
        # Align every sequence on its most recent measurement. Padding
        # beyond the old end prevents the newest data wrapping around.
        indices = self.slots + age
        inside = indices < SAMPLES
        indices = indices.clamp_max(SAMPLES - 1)
        mask = visible.gather(-1, indices) * inside
        features = torch.cat((radius.gather(-1, indices) * mask, mask), -1)
        angle, rate, certainty = self.encoder(features).split(1, -1)
        # Predict a correction around one radian per second. The slope
        # and phase are learned entirely from the observed arc.
        rate = 1. + rate
        elapsed = age * (STRIDE * DT)
        curve = (angle + rate * (elapsed + self.times)).cos() * certainty.sigmoid()
        forecast = torch.where(mask[..., :1].bool(), curve, self.prior)
        return forecast, angle, rate, elapsed

    def forward(self, inputs):
        # The live CPU controller handles one history at a time. Every
        # third value is a visibility flag. With none set the answer is
        # exactly the stored forecast, so skip both the gathers and the
        # network. Batched training stays on the vectorized path.
        if inputs.ndim == 1 and inputs.device.type == 'cpu' and not inputs[2::3].any():
            return self.prior
        return self.estimate(inputs)[0]


class Arrival(nn.Module):
    """Learn the paint's future alignment, then learn what speed to ask for.

    The forecast is a bottleneck. With the mark hidden, different past
    arcs must lead to different predictions for the drive to react. Only
    training has access to the future. There is no search at deployment.
    """

    def __init__(self, *, stabilized=False, sweep=False):
        super().__init__()
        self.stabilized = stabilized
        self.predict = Sweep() if sweep else nn.Sequential(
            nn.Linear(SAMPLES * 3, 128), nn.SiLU(),
            nn.Linear(128, 96), nn.SiLU(), nn.Linear(96, HORIZONS))
        self.drive = nn.Sequential(
            nn.Linear(HORIZONS + 3, 96), nn.SiLU(),
            nn.Linear(96, 64), nn.SiLU(), nn.Linear(64, 1))

    def forward(self, history, feedback):
        forecast = self.predict(history.flatten(-2))
        # The original World-backed actor still supplies its preferred
        # drive. The new head learns how to change speed when the paint
        # and the remaining distance imply a different arrival time.
        features = torch.cat((forecast, feedback), -1)
        return self.drive(features).squeeze(-1), forecast


def load_timing(path, steering):
    data = torch.load(path, map_location='cpu', weights_only=True)
    if (data['schema'] != 1 or data['steering'] != steering.sha256
            or data['sample_seconds'] != DT * STRIDE):
        raise ValueError('Timing requires its original steering model and camera clock')
    net = Arrival(stabilized=data.get('stabilized', False), sweep=data.get('sweep', False))
    net.load_state_dict(data['weights'])
    net.sha256 = fingerprint(path)
    return net.eval().requires_grad_(False)


class PaintHistory:
    """Bounded per-swim memory. A missing mark still advances the clock."""

    def __init__(self):
        self.width = STRIDE * SAMPLES
        self.samples = torch.zeros(2 * self.width, 3)
        self.index = 0

    def push(self, measurement):
        # Duplicate the small ring so every window is a single strided
        # view. The network can read across the wrap without a roll or
        # per-frame Python loop. The view is valid until the next push.
        self.index = (self.index - 1) % self.width
        self.samples[self.index] = measurement
        self.samples[self.index + self.width] = measurement
        return self.samples[self.index:self.index + self.width:STRIDE]
