"""Small matched skill selectors. Inputs are sensor histories only."""
import torch
from torch import nn

ARMS = "A B C D E F G H1 H3 I3".split()


class Selector(nn.Module):
    def __init__(self, arm):
        super().__init__()
        assert arm in ARMS
        self.arm = arm
        self.world = arm in ("F", "G", "I3")
        self.register_buffer("scale", torch.tensor([20., 20.] + [10.]*3 + [1.]*3 +
                                                   [5e-5]*3 + [1.]*4))
        self.cnn = nn.Sequential(nn.Conv2d(2, 12, 5, 2, 2), nn.SiLU(),
                                 nn.Conv2d(12, 16, 3, 2, 1), nn.SiLU(),
                                 nn.Flatten(), nn.Linear(1024, 48), nn.Tanh())
        self.fuse = nn.Sequential(nn.Linear(63, 32), nn.LayerNorm(32))
        if arm in ("D", "E", "G"):
            self.register_buffer("kenyon", torch.randn(32, 512)*(torch.rand(32, 512)<.2))
            self.readout = nn.Linear(512, 32)
        if arm in ("B", "E", "F"):
            self.gru = nn.GRU(32, 32, batch_first=True)
        if arm in ("C", "G"):
            self.decay = nn.Parameter(torch.linspace(-2., 3., 32))
            self.drive = nn.Linear(32, 32)
        if arm.startswith(("H", "I")):
            self.position = nn.Parameter(.1*torch.randn(8, 32))
            self.block = nn.TransformerEncoderLayer(32, 4, 64, dropout=0., batch_first=True)
        if self.world:
            # Five actions, each predicting stereo 4x4, depth, and contact logit.
            self.predict = nn.Linear(32, 5*34)
            if arm == "I3":
                self.feedback = nn.Linear(5*34, 32)
            self.score = nn.Sequential(nn.Linear(34, 32), nn.SiLU(), nn.Linear(32, 1))
        self.value = nn.Linear(32, 5)

    def forward(self, eyes, sensors, ablate=False):
        b, t = eyes.shape[:2]
        v = self.cnn(eyes.flatten(0, 1)).reshape(b, t, 48)
        x = self.fuse(torch.cat((v, sensors/self.scale), -1))
        if hasattr(self, "kenyon"):
            k = x @ self.kenyon
            sparse = torch.zeros_like(k).scatter_(-1, k.topk(26).indices, 1.)
            if self.arm == "D":
                x = self.readout(sparse)
            else:
                weights = ((sparse @ sparse.transpose(1, 2))/5).masked_fill(
                    torch.ones(t, t, device=x.device).triu(1).bool(), -torch.inf)
                x = x + self.readout(weights.softmax(-1) @ sparse)
        if hasattr(self, "gru"):
            x = self.gru(x)[0]
        if hasattr(self, "decay"):
            a = self.decay.sigmoid()
            h = torch.zeros_like(x[:, 0])
            for u in self.drive(x).unbind(1):
                h = a*h + (1-a)*u
            x = h[:, None]
        if hasattr(self, "block"):
            x = x + self.position[:t]
            for i in range(int(self.arm[-1])):
                if i and self.world and not ablate:
                    x = x + self.feedback(self.predict(x[:, -1]))[:, None]
                x = self.block(x)
        h = x[:, -1]
        q = self.value(h)
        pred = None
        if self.world:
            pred = self.predict(h).reshape(b, 5, 34)
            if not ablate:
                q = q + self.score(pred).squeeze(-1) - pred[..., -1].sigmoid()
        return q, pred
