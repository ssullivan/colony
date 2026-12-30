"""Causal time calibration for the stabilized direct paint forecast."""
from collections import deque
from copy import deepcopy
import json
import numpy as np
import torch

from .benchmark import fingerprint
from .policy import DT
from .timing import HORIZON_SECONDS, HORIZONS, Sweep

SECONDS = (.5, 1., 2.)
DELAYS = tuple(round(s / DT) for s in SECONDS)
BINS = np.rint(np.array(SECONDS) / HORIZON_SECONDS).astype(int)
TIME = np.arange(HORIZONS) * HORIZON_SECONDS
# A correction is measured in seconds of phase and fractional speed.
LIMIT = np.array([.25, .25])
GRID = np.array([(s, r) for s in (0., -.125, .125, -.25, .25)
                 for r in (0., -.125, .125, -.25, .25)])
QUERIES = TIME[BINS, None] * (1 + GRID[:, 1]) + GRID[:, 0]


def facing(sample, forward):
    # Only trust the positive root while the swimmer still faces down
    # the original approach axis. Never treat a lost mark as facing away.
    x, y, visible = sample
    radius2 = x*x + y*y
    if not visible or forward < .85 or not 0 <= radius2 <= .55:
        return None
    return float(np.sqrt(1 - radius2))


def features(curve):
    return np.r_[1., curve[:13:2], np.diff(curve[:9:2])]


def warp(curve, params):
    query = TIME * (1 + params[1]) + params[0]
    # Outside the forecast, smoothly revert to the original prediction.
    blend = np.clip(np.minimum(query, TIME[-1] - query) / .25, 0., 1.)
    return (curve + blend * (np.interp(query, TIME, curve) - curve)).astype(np.float32)


class Arc:
    """Fit the unsigned optical angle across the most recent continuous glimpse."""

    def __init__(self):
        self.points = deque(maxlen=32)
        self.estimate = None

    def update(self, tick, target):
        if target is not None:
            if self.points and tick - self.points[-1][0] > 3:
                self.points.clear()
                self.estimate = None
            self.points.append((tick, np.arccos(target)))
            if len(self.points) >= 6:
                t, angle = np.array(self.points).T
                t = (t - tick) * DT
                # The transverse radius loses its sign when the mark crosses
                # center. Try each possible crossing once, including no crossing.
                signed = np.where(np.arange(len(t)) < np.arange(len(t)+1)[:, None], -angle, angle)
                rate = signed @ (t-t.mean()) / np.sum((t-t.mean())**2)
                phase = signed.mean(1) - rate*t.mean()
                error = np.mean((signed - phase[:, None] - rate[:, None]*t)**2, axis=1)
                valid = (rate >= .35) & (rate <= 3.8)
                best = np.where(valid, error, np.inf).argmin()
                self.estimate = None
                if valid[best] and error[best] < .003 and np.ptp(angle) > .11:
                    self.estimate = tick, phase[best], rate[best]
        if self.estimate is None:
            return None
        last, phase, rate = self.estimate
        age = (tick-last)*DT
        if age >= 3:
            return None
        return np.cos(phase + rate*(age+TIME)), min(1., (3-age)/1.5)


def load(path, parent):
    data = json.loads(path.read_text())
    if data['schema'] != 1 or data['parent'] != parent or data['split'] != 'train':
        raise ValueError('Adapter needs the original direct timing checkpoint and training split')
    weights = np.asarray(data['weights'], dtype=float)
    if weights.shape != (2, len(features(TIME))) or not np.isfinite(weights).all():
        raise ValueError('Invalid adapter weights')
    blend = float(data.get('arc_blend', 0.))
    if not 0 <= blend <= 1:
        raise ValueError('Invalid arc blend')
    return weights, blend


class Correction:
    """One instance per swim. Only predictions made before a sighting can learn from it."""

    def __init__(self, clock, online, adapter=None):
        if not clock.stabilized or isinstance(clock.predict, Sweep):
            raise ValueError('Use the stabilized direct clock')
        self.weights, self.blend = load(adapter, clock.sha256) if adapter else (None, 0.)
        self.drive = clock.drive
        if adapter:
            drive = json.loads(adapter.read_text()).get('drive')
            if drive is not None:
                self.drive = deepcopy(clock.drive)
                self.drive.load_state_dict({k:torch.tensor(v) for k,v in drive.items()})
                if not all(torch.isfinite(p).all() for p in self.drive.parameters()):
                    raise ValueError('Invalid speed weights')
        self.arc = Arc()
        self.sha256 = fingerprint(adapter) if adapter else None
        self.online = online
        self.pending = deque(maxlen=max(DELAYS))
        self.errors = deque(maxlen=32)
        self.tick = 0
        self.last = -1000
        self.params = np.zeros(2)
        self.log = []

    def step(self, curve, sample, forward):
        target = facing(sample, forward)
        if target is not None:
            self.last = self.tick
            losses = []
            for j, delay in enumerate(DELAYS):
                if len(self.pending) >= delay:
                    old = self.pending[-delay]
                    if old is not None:
                        losses.append(abs(np.interp(QUERIES[j], TIME, old) - target))
            if self.online and losses:
                self.errors.append((self.tick, target, np.mean(losses, axis=0)))
                self.fit()
        age = (self.tick - self.last) * DT
        known = age < 3.
        saved = np.zeros(2)
        if known and self.weights is not None:
            saved = np.clip(self.weights @ features(curve), -LIMIT, LIMIT)
        base = warp(curve, saved) if saved.any() else curve
        if self.blend:
            arc = self.arc.update(self.tick, target)
            if arc is not None:
                candidate, confidence = arc
                base = (base + self.blend * confidence * (candidate - base)).astype(np.float32)
        self.pending.append(base.copy() if known else None)
        correction = self.params * np.clip((3. - age) / 2., 0., 1.)
        self.log.append((self.tick, target, *saved.tolist(), *correction.tolist()))
        self.tick += 1
        return warp(base, correction) if correction.any() else base

    def fit(self):
        while self.errors and (self.tick - self.errors[0][0]) * DT > 2.5:
            self.errors.popleft()
        self.params.fill(0)
        if len(self.errors) < 4 or np.ptp([x[1] for x in self.errors]) < .04:
            return
        errors = np.stack([x[2] for x in self.errors])
        cost = errors.mean(axis=0) + .012 * ((GRID / LIMIT)**2).sum(axis=1)
        best = cost.argmin()
        if best and np.mean(errors[:, best] < errors[:, 0]) >= .65:
            self.params = GRID[best] * min(1., (cost[0] - cost[best]) / .08)
