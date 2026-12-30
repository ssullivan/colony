"""Predict the consequences of actions without modifying the deployed World."""
import torch
from torch import nn

from .contracts import Request
from .policy import HISTORY_WIDTH, bounded
from .reinforce import CENTER, SPAN, distribution

# Event probabilities are conditional on reaching this step. There is one
# terminal class per physical outcome, so a hit cannot earn reward twice.
CONTINUE, PAINT, MISS, DEADLINE, OBSTACLE = range(5)
END = dict(paint=PAINT, miss=MISS, timeout=DEADLINE, obstacle=OBSTACLE)


class Forecast(nn.Module):
    """State is (World's physical state, student's memory, measured motors).

    World already knows pitch, yaw and speed. Its three inputs cannot tell a
    glide from active braking. Learn a small addition for the glide bit and
    the four actual motor responses. Starting at zero exactly preserves
    the old physical recurrence before training.
    """

    def __init__(self, hidden):
        super().__init__()
        self.residual = nn.Linear(5, 64, bias=False)
        nn.init.zeros_(self.residual.weight)
        self.transition = nn.GRUCell(64 + 4 + 4, hidden)
        self.motors = nn.Linear(hidden, 4)
        self.events = nn.Sequential(nn.Linear(hidden, 48), nn.SiLU(), nn.Linear(48, 5))

    def step(self, world, state, action):
        physical, belief, response = state
        extra = self.residual(torch.cat((action[:, 3:], response), -1))
        physical = world.rollout_states(physical + extra, action[:, None, :3])[:, 0]
        belief = self.transition(torch.cat((physical, action, response), -1), belief)
        return (physical, belief, self.motors(belief).tanh()), self.events(belief)


def initial(x, belief):
    return x[..., :64], belief, x[..., 75:79]


def expected_return(events, remaining):
    """Work backwards. Only a continuing swim can collect a later reward."""
    for probability in reversed(events):
        remaining = probability[:, PAINT] + probability[:, CONTINUE] * remaining
    return remaining


def imagine(world, forecast, student, row, belief, horizon, *, previous_plan=None, explore=True):
    """One row per proposal. Predict motor feedback instead of peeking at future sensors."""
    state = initial(row, belief)
    previous = row[:, -HISTORY_WIDTH:]
    events, plan = [], []
    for tick in range(horizon):
        move, glide, _ = student.decode(state[1], previous)
        normal, coast = distribution(move, glide)
        # A straight-through sample executes a real on/off glide in the
        # forward pass. During learning, use the gradient of its probability.
        if explore:
            movement = CENTER + SPAN * normal.rsample().tanh()
            bit = coast.sample() + (coast.probs - coast.probs.detach())
        else:
            movement, bit = bounded(move), (glide >= 0).float()
        action = torch.cat((movement, bit[:, None]), -1)
        if previous_plan is not None:
            # Online row zero is the unperturbed actor. Keep the unused
            # portion of the last tick's winning proposal in row one. Both
            # compete under the same learned return as the fresh proposals.
            action[0, :3] = bounded(move[:1])[0]
            action[0, 3] = glide[0] >= 0
            if tick < len(previous_plan):
                action[1] = previous_plan[tick]
        plan.append(action)
        state, logits = forecast.step(world, state, action)
        events.append(logits.softmax(-1))
        previous = action
    remaining = student.critic(state[1]).squeeze(-1).sigmoid()
    return expected_return(events, remaining), torch.stack(plan, 1)


class Lookahead:
    """Compare short plans in a single batch. Carry the winner until another scores higher."""

    def __init__(self, world, student, forecast, horizon, proposals=8):
        if horizon < 1 or proposals < 2:
            raise ValueError('Need a validated horizon and at least two proposals')
        self.world, self.student, self.forecast = world, student, forecast
        self.horizon, self.proposals = horizon, proposals
        self.tail = ()
        self.prediction = None

    def __call__(self, row, belief, movement, glide):
        values, plans = imagine(self.world, self.forecast, self.student,
                                row.expand(self.proposals, -1), belief.expand(self.proposals, -1),
                                self.horizon, previous_plan=self.tail)
        best = values.argmax()
        self.prediction = float(values[best])
        plan = plans[best]
        self.tail = plan[1:]
        return Request(*plan[0, :3].tolist(), bool(plan[0, 3])), None
