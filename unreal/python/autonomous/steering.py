"""A small learned turn head for the independent swimmer. Speed stays with the GRU."""
import torch
from torch import nn

from .benchmark import fingerprint
from .sight import Sight


class TurnHead(nn.Module):
    """Share one response curve across horizontal and vertical movement.

    The training collection has far more frames looking almost straight
    ahead than frames acquiring a target. A free bias can therefore learn
    a small permanent turn. Evaluate both mirror images together and keep
    their signed difference. Reversing the bearing now reverses the turn.
    Its direction, strength and dependence on visibility are all learned.
    """

    def __init__(self):
        super().__init__()
        self.rate = nn.Sequential(nn.Linear(3, 24), nn.Tanh(), nn.Linear(24, 1, bias=False))

    def forward(self, sight):
        # Each axis has its own bearing. Both see the same apparent size
        # and detector confidence. Express angles in tenths of a radian
        # to keep typical network inputs near one during an approach.
        bearing = sight[..., :2] * 10
        size, confidence = sight[..., 2:].unbind(-1)
        both = torch.cat((bearing, -bearing), -1)
        features = torch.stack((both, (size * 10).unsqueeze(-1).expand_as(both),
                                confidence.unsqueeze(-1).expand_as(both)), -1)
        positive, negative = self.rate(features).squeeze(-1).chunk(2, -1)
        return (positive - negative) * .5


class VisualSteering:
    """Stateless. The same frozen weights may serve several independent swims."""

    def __init__(self, path, parent, *, folded=False):
        ck = torch.load(path, map_location='cpu', weights_only=True)
        if ck['schema'] != 1 or ck['student'] != fingerprint(parent):
            raise ValueError('Visual steering requires the matching student and optics')
        self.folded = folded
        self.sight = Sight(ck['detector'], ck['vision'], folded=folded)
        self.head = TurnHead()
        self.head.load_state_dict(ck['head'])
        self.head.eval().requires_grad_(False)
        self.sha256 = fingerprint(path)

    def measure(self, images, pose):
        return self.sight(torch.as_tensor(images)[None], pose[None])[0]
