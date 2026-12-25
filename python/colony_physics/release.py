"""One-stroke forecasts from skin, water motion, posture and proposed motors."""
import torch
from torch import nn


class Forecast(nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer("center", torch.zeros(44))
        self.register_buffer("scale", torch.ones(44))
        self.layers = nn.Sequential(nn.Linear(44, 48), nn.SiLU(), nn.Linear(48, 24),
                                    nn.SiLU(), nn.Linear(24, 2))

    def forward(self, x):
        h = self.layers[:4]((x-self.center)/self.scale)
        return self.layers[4](h), h

    def predict(self, x, delta=None):
        """Return probabilities of compression and pain, plus private learning features."""
        logits, h = self(x)
        v = torch.cat((h, torch.ones_like(h[..., :1])), -1)
        v = v / v.norm(dim=-1, keepdim=True)
        if delta is not None:
            logits = torch.stack([logits[..., 0]+(v*delta).sum(-1), logits[..., 1]], -1)
        return logits.sigmoid(), v


def learn(delta, features, prediction, outcome):
    """Only feed back the chosen command's skin compression."""
    return (.995*delta+.7*(outcome-prediction)[..., None]*features).clamp(-.55, .55)


def pool(x):
    """Same total touch and adaptation, with their locations removed."""
    return torch.cat([x[..., :14].mean(-1, keepdim=True).expand_as(x[..., :14]),
                      x[..., 14:28].mean(-1, keepdim=True).expand_as(x[..., 14:28]),
                      x[..., 28:]], -1)


def load(weights):
    model = Forecast()
    model.load_state_dict({k: torch.tensor(v) for k, v in weights.items()})
    return model.eval()
