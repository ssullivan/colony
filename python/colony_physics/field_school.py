"""Sensory forecasts from free swims. Each animal owns its hidden state and readout."""
import torch
from torch import nn


class Forecast(nn.Module):
    def __init__(self, recurrent=True):
        super().__init__()
        self.recurrent = recurrent
        self.encoder = nn.GRU(4, 12, batch_first=True) if recurrent else nn.Linear(4, 12)
        self.readout = nn.Linear(12, 1)

    def forward(self, observations, hidden=None):
        """[batch, time, 4] of integer visibility, light, contrast and pressure bins."""
        scale = self.readout.weight.new_tensor([8, 32, 32, 32])
        x = observations / scale - 1
        if self.recurrent:
            h, _ = self.encoder(x, hidden)
        else:
            h = self.encoder(x).tanh()
        return self.readout(h).squeeze(-1), h


def load(weights, recurrent=True, dtype=torch.float64):
    model = Forecast(recurrent).to(dtype)
    params = weights["recurrent" if recurrent else "current"]
    model.load_state_dict({k: torch.tensor(v, dtype=dtype) for k, v in params.items()})
    return model.eval()


def learn(delta, hidden, prediction, outcome):
    """Update a private 12-weight readout plus bias when a prediction matures."""
    features = torch.cat([hidden, torch.ones_like(hidden[..., :1])], dim=-1)
    update = .012 * (outcome-prediction)[..., None]*features
    return (delta*.999 + update).clamp(-.5, .5)
