"""The same small controller handles one live tick or a batch of entire swims."""
import torch
from torch import nn

from .contracts import Request

# Layout is deliberately fixed. A seed, target position or action from the
# current tick cannot enter through a catch-all dictionary of telemetry.
INPUTS = ('world_64_without_lead', 'body_15', 'eye_poses_4', 'remaining_seconds',
          'painted_first_touch', 'previous_request_4', 'previous_motors_4', 'previous_fin')
HISTORY_WIDTH = 9
WIDTH = 64 + 15 + 4 + 2 + HISTORY_WIDTH
# These rates are the pilot's existing limits in radians per second.
PITCH_LIMIT = 650 / 420
YAW_LIMIT = 820 / 440
DT = .05


def inputs(encoded, sensors, poses, remaining_s, previous, painted=True):
    """One row per exposure. The task cue is known before the swim starts."""
    cue = torch.full_like(remaining_s, float(painted))
    return torch.cat((encoded, sensors, poses, remaining_s, cue, previous), -1)


def request_values(request):
    return (request.pitch_rad_s, request.yaw_rad_s, request.speed_mps, float(request.glide))


class Student(nn.Module):
    """Predict a movement and the probability of an eventual painted first touch.

    A GRU is a memory cell. It learns how much of an earlier observation to
    retain as each new frame arrives. Here time advances along dimension 1,
    so rows from different fish never share a memory.
    """

    def __init__(self, hidden=128, recurrent=True, absolute_steering=False, residual_speed=False):
        super().__init__()
        self.absolute_steering = absolute_steering
        self.residual_speed = residual_speed
        self.register_buffer('center', torch.zeros(WIDTH))
        self.register_buffer('scale', torch.ones(WIDTH))
        self.project = nn.Sequential(nn.Linear(WIDTH, hidden), nn.SiLU())
        self.memory = nn.GRU(hidden, hidden, batch_first=True) if recurrent else None
        self.actor = nn.Sequential(nn.Linear(hidden, 64), nn.SiLU(), nn.Linear(64, 4))
        self.critic = nn.Sequential(nn.Linear(hidden, 32), nn.SiLU(), nn.Linear(32, 1))

    def normalize_from(self, training_rows):
        # A tiny change in an almost constant sensor should not dominate a
        # turn. Fit scales only on real training frames, before padding.
        self.center.copy_(training_rows.mean(0))
        self.scale.copy_(training_rows.std(0, unbiased=False).clamp_min(.01))

    def beliefs(self, observations, state=None):
        features = self.project(((observations - self.center) / self.scale).clamp(-6, 6))
        if self.memory is not None:
            features, state = self.memory(features, state)
        return features, state

    def decode(self, features, previous):
        """Decode either real memory or a model's prediction of that same memory."""
        action = self.actor(features)
        # Steering usually changes gradually. Predict a correction to the
        # last applied request. Speed can switch from full power to braking
        # in a single frame, so predict it directly around half cruise.
        if self.absolute_steering:
            # In a long independent swim, a small repeated error in a
            # correction can build up into a full-speed circle. Let the
            # network learn how much turn to retain from its inputs.
            pitch, yaw = action[..., 0], action[..., 1]
        else:
            pitch = previous[..., 0] + action[..., 0]
            yaw = previous[..., 1] + action[..., 1]
        speed = (previous[..., 2] + action[..., 2] if self.residual_speed
                 else .8 * (1 + action[..., 2]))
        movement = torch.stack((pitch, yaw, speed), -1)
        return movement, action[..., 3], self.critic(features).squeeze(-1)

    def forward(self, observations, state=None):
        features, state = self.beliefs(observations, state)
        return *self.decode(features, observations[..., -HISTORY_WIDTH:]), state


def bounded(movement):
    """Enforce the pilot's physical range only after computing the training loss."""
    pitch, yaw, speed = movement.unbind(-1)
    return torch.stack((pitch.clamp(-PITCH_LIMIT, PITCH_LIMIT),
                        yaw.clamp(-YAW_LIMIT, YAW_LIMIT), speed.clamp(-.9, 1.6)), -1)


def load_student(path, world_hash, vision):
    checkpoint = torch.load(path, map_location='cpu', weights_only=True)
    if (checkpoint['schema'] != 1 or checkpoint['inputs'] != INPUTS or
            checkpoint['world'] != world_hash or checkpoint['vision'] != vision):
        raise ValueError('Student requires the same frozen world, optics and input layout as training')
    # Loading a network initializes temporary weights first. Restore the
    # random stream so adding a shadow cannot affect the live teacher.
    with torch.random.fork_rng(devices=[]):
        if checkpoint.get('encoder')=='stereo32':
            from .pixel_policy import PixelStudent
            net = PixelStudent(**checkpoint['architecture'])
        else:
            net = Student(**checkpoint['architecture'])
    net.load_state_dict(checkpoint['weights'])
    return net.eval().requires_grad_(False)


class Swimmer:
    """A new instance per episode owns all the changing state. Weights are shared."""

    def __init__(self, network, limit):
        self.network = network
        self.state = None
        self.previous = torch.zeros(HISTORY_WIDTH)
        self.remaining = limit
        self.success = None

    def request(self, encoded, sensors):
        x = inputs(encoded, sensors[:15], sensors[15:19],
                   encoded.new_tensor([self.remaining * DT]), self.previous)
        movement, glide, value, self.state = self.network(x.view(1, 1, -1), self.state)
        self.success = float(value.sigmoid().item())
        return Request(*bounded(movement[0, 0]).tolist(), bool(glide.item() >= 0))

    def sent(self, applied, motors, fin):
        # Record only after the emergency reflex and pilot have acted. In
        # shadow mode the next image results from the teacher's commands,
        # so feeding the shadow's own proposal back would be misleading.
        self.previous = torch.tensor((*request_values(applied), *motors, fin), dtype=torch.float32)
        self.remaining -= 1
