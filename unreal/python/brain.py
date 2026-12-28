"""One sequence at a time. No simulator or transport dependencies."""
import torch
from torch import nn
from torch.distributions import Normal


class Brain(nn.Module):
    def __init__(self, memory="gru", width=128):
        super().__init__()
        if memory not in ("gru", "mlp"):
            raise ValueError(memory)
        self.visual = nn.Sequential(
            nn.Conv2d(2, 16, 8, 4), nn.ReLU(),
            nn.Conv2d(16, 32, 5, 3), nn.ReLU(),
            nn.Conv2d(32, 32, 3, 2), nn.ReLU(),
            nn.AdaptiveAvgPool2d(4), nn.Flatten(), nn.Linear(512, width), nn.Tanh())
        self.auxiliary = nn.Sequential(nn.Linear(15, 32), nn.Tanh())
        self.fusion = nn.Sequential(nn.Linear(width + 32, width), nn.Tanh())
        self.memory = nn.GRU(width, width) if memory == "gru" else None
        self.decision = nn.Sequential(nn.Linear(width, width), nn.Tanh())
        self.motor = nn.Linear(width, 4)
        self.value = nn.Linear(width, 1)
        self.log_std = nn.Parameter(torch.full((4,), -.6))

    def forward(self, eyes, sensors, state=None):
        v = self.visual(eyes.float() / 255.)
        x = self.fusion(torch.cat([v, self.auxiliary(sensors.asinh())], -1))
        if self.memory is not None:
            x, state = self.memory(x, state)
        x = self.decision(x)
        return Normal(self.motor(x), self.log_std.exp()), self.value(x).flatten(), state


def update(model, optimizer, rollout, initial, bootstrap, epochs=3):
    """Clipped PPO with GAE on a contiguous sequence ending at or before reset."""
    eyes, sensors, actions, old_logp, values, rewards = map(torch.cat, zip(*rollout))
    advantages = torch.zeros_like(values)
    gae = 0.
    for i in reversed(range(len(rewards))):
        delta = rewards[i] + .99 * bootstrap - values[i]
        gae = advantages[i] = delta + .99 * .95 * gae
        bootstrap = values[i]
    targets = advantages + values
    if len(values) > 1:
        advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-6)
    for _ in range(epochs):
        dist, predicted, _ = model(eyes, sensors, initial)
        # Same tanh transform on old and new distributions cancels in the ratio.
        ratio = (dist.log_prob(actions).sum(-1) - old_logp).exp()
        surrogate = torch.minimum(ratio * advantages, ratio.clamp(.8, 1.2) * advantages)
        loss = (.5 * (targets - predicted).square() - surrogate).mean()
        optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), .5)
        optimizer.step()
    return loss.item()
