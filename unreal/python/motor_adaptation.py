"""Per-swim identification from efference copies and sensed fin positions."""
from collections import deque

import numpy as np
import torch

from body import DT


class MotorAdaptation:
    # Shared steering gain before saturation, integer transport delay at 20 Hz.
    MAX_DELAY = 4
    GAINS = np.linspace(.45, 1.8, 136)

    def __init__(self):
        self.history = deque(maxlen=self.MAX_DELAY + 1)
        self.previous = None
        self.loss = np.zeros((self.MAX_DELAY + 1, len(self.GAINS)))
        self.delay = 0
        self.gain = 1.
        self.ready = False

    def observe(self, position):
        m = np.asarray(position, dtype=float)
        if self.previous is not None:
            # Invert the nominal fin lag, leaving any extra transport delay.
            effect = (m - .57375 * self.previous) / .42625
            inputs = np.zeros((self.MAX_DELAY + 1, 2))
            inputs[:len(self.history)] = list(reversed(self.history))
            predicted = np.clip(inputs[:, None, :] * self.GAINS[None, :, None], -1, 1)
            self.loss *= .96
            self.loss += ((predicted - effect)**2).sum(axis=2)
            cost = self.loss.min(axis=1)
            d = int(cost.argmin())
            if np.partition(cost, 1)[1] - cost[d] > .015:
                self.delay = d
                self.ready = True
            if self.ready:
                # Saturated observations give only a lower bound on gain.
                row = self.loss[self.delay]
                plausible = self.GAINS[row <= row.min() + .0001]
                estimate = plausible[np.argmin(abs(plausible - 1))]
                self.gain = 1. if abs(estimate - 1.) < .025 else float(estimate)
        self.previous = m.copy()

    def send(self, action):
        command = action.copy()
        command[2:] = np.clip(command[2:] / self.gain, -1, 1)
        self.history.append(command[2:].copy())
        return command

    def predict(self, net, rates, motors, target, error, rw, rm, route):
        """Project the body and the nominal reference to command execution time."""
        w, m = rates, motors[:, 1:]
        for i, pending in enumerate(list(self.history)[-self.delay:] if self.delay else []):
            u = torch.cat((m[:, :1], torch.as_tensor(pending)[None].mul(self.gain).clamp(-1, 1)), 1)
            w = net.a*w + net.b*m + net.c*u
            m = .57375*m + .42625*u
            rw, rm = net.reference(target, rw, rm)
            error = error + DT*(rw-w)
            if route is not None:
                target = target.clone()
                target[:, 2:] += route[i+1] - route[i]
        return w, torch.cat((motors[:, :1], m), 1), target, error, rw, rm
