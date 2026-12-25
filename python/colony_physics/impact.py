"""Five-stroke motor forecasts. Only current observations and motor intentions enter."""
import torch
from torch import nn


class Forecast(nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer("center", torch.zeros(56))
        self.register_buffer("scale", torch.ones(56))
        self.layers = nn.Sequential(nn.Linear(56, 32), nn.SiLU(), nn.Linear(32, 20),
                                    nn.SiLU(), nn.Linear(20, 5))

    def forward(self, inputs):
        return self.layers((inputs-self.center)/self.scale)

    def predict(self, inputs):
        """Forward, right, down, probability of reef contact, probability of pain."""
        y = self(inputs)
        return torch.cat((10*y[..., :3], y[..., 3:].sigmoid()), -1)


def load(params):
    model = Forecast()
    model.load_state_dict({k: torch.tensor(v) for k, v in params.items()})
    return model.eval()
