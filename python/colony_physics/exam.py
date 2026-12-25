"""Optional fish-exam adapter. Requires the school's sim.py on PYTHONPATH."""
import math

import torch
from sim import Tank as Maze

from .motion import State, initial, pressure, step as stroke
from .water import channels, sample


class Tank(Maze):
    """Use Colony's new swimming model inside the school's existing maze."""

    def put(self, x, y, z, a, floor):
        super().put(x, y, z, a, floor)
        s = initial(torch.stack((x, y, z, a), -1))
        self._set(s)
        self.tick = torch.zeros_like(x)
        self.skin = sample(s, self.tick)
        self.flow = x.new_zeros((*x.shape, 3))
        self.bump = torch.zeros_like(x)

    def _set(self, s):
        for name, tensor in zip(State._fields, s):
            setattr(self, name, tensor)

    def senses(self):
        return channels(State(*(getattr(self, name) for name in State._fields)), self.skin)

    def step(self, turn, thrust, dive, bank=None):
        self.indoors()
        old = State(*(getattr(self, name) for name in State._fields))
        controls = [turn, thrust.clamp(-1, 1), dive]
        if bank is not None:
            controls.append(bank)
        s = stroke(old, torch.stack(controls, -1), flow=self.flow,
                   pitch_genes=self.g, wrap=False)
        self._set(s)
        # The maze has large arrays of identical stones. Project out of
        # neighbouring stones in a fixed number of batched passes.
        rocks = self.here()
        self.bump = torch.zeros_like(old.x)
        for _ in range(3):
            delta = torch.stack((self.x, self.y), -1)[:, None] - rocks
            d2 = delta.square().sum(-1)
            j = d2.argmin(-1)
            length = d2[self.b, j].clamp_min(1e-12).sqrt()
            hit = length < 16
            nx, ny = (delta[self.b, j] / length[:, None]).unbind(-1)
            shift = torch.where(hit, 16.01 - length, 0.)
            self.x = self.x + shift * nx
            self.y = self.y + shift * ny
            inward = torch.where(length <= 16.1, -(self.vx * nx + self.vy * ny), 0.).clamp_min(0)
            self.bump = torch.maximum(self.bump, inward)
            self.vx = self.vx + inward * nx
            self.vy = self.vy + inward * ny
        delta = torch.stack((self.x, self.y), -1)[:, None] - rocks
        stuck = (delta.square().sum(-1) < 256).any(-1)
        self.x = torch.where(stuck, old.x, self.x)
        self.y = torch.where(stuck, old.y, self.y)
        self.vx = torch.where(stuck, 0., self.vx)
        self.vy = torch.where(stuck, 0., self.vy)
        self.indoors()
        self.press = old.press + .24 * (pressure(self.z) - old.press)
        self.change = old.change + .34 * ((65 * (self.press - old.press)).tanh() - old.change)
        u, v = old.a.cos(), old.a.sin()
        dx, dy = self.x - old.x, self.y - old.y
        self.moved_f = torch.round(4 * (dx * u + dy * v)) / 4
        self.moved_s = torch.round(4 * (dy * u - dx * v)) / 4
        turn = self.a - old.a
        self.turned = torch.round(128 * (turn - math.tau * torch.round(turn / math.tau))) / 128
        self.tick = self.tick + 1
        self.skin = sample(State(*(getattr(self, name) for name in State._fields)), self.tick, self.skin)
