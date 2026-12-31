"""Estimate constant spin from a masked history of painted tube directions."""
import torch

from .policy import DT
from .ring_spin import RingSpin, RingTrack, WINDOW


class CircularFit:
    """Fit phase and rate jointly, without unwrapping across blind gaps."""
    project = staticmethod(RingSpin.project)

    def __init__(self, reader, *, extended=False, rapid=False, half_second=False):
        self.reader = reader.sha256
        self.sha256 = 'circular-fit-10-v1' if extended else 'circular-fit-v1'
        self.limit = 10. if extended else 8.
        if rapid:
            self.sha256 = 'circular-fit-12-v1'
            self.limit = 12.
        if half_second:
            self.sha256 = 'circular-fit-14-v1'
            self.limit = 14.
        self.ages = torch.arange(WINDOW) * DT
        self.rates = torch.linspace(-self.limit,self.limit,int(40*self.limit)+1)
        angles = self.rates[:, None] * self.ages
        self.cos, self.sin = angles.cos(), angles.sin()

    def estimate(self, samples):
        x, y = samples.T
        # Rotate all past observations to the present. The correct rate
        # maximizes their agreement, including over the phase wrap.
        a = self.cos @ x - self.sin @ y
        b = self.sin @ x + self.cos @ y
        valid = samples.square().sum(1) > .25
        score = (a.square() + b.square()) / valid.sum().square()
        rate = self.rates[(score - .0001*self.rates.square()).argmax()]
        ages = self.ages[valid]
        residual = torch.atan2(y[valid], x[valid]) + rate*ages
        # Refine the grid minimum with two robust local linear fits.
        for _ in range(2):
            center = torch.atan2(residual.sin().sum(), residual.cos().sum())
            err = residual - center
            err = torch.atan2(err.sin(), err.cos())
            w = (.25 / err.abs().clamp_min(.25))
            t = ages - (ages*w).sum()/w.sum()
            delta = -(w*t*err).sum() / ((w*t.square()).sum()+.02)
            refined = (rate + delta).clamp(-self.limit, self.limit)
            residual = residual + (refined-rate)*ages
            rate = refined
        anchor = torch.stack((residual.cos(), residual.sin())) @ w / w.sum()
        return rate, anchor


class ContactTrack(RingTrack):
    """Steer toward a single sector at expected tube contact."""

    def contact_offset(self, orbit, gap, closing):
        if self.spin.anchor is None or gap > 4.5 or abs(float(self.spin.rate)) < .75:
            return orbit
        eta = gap / max(1., float(closing))
        phase = self.spin.model.project(self.spin.rate, orbit[:, 0].flip(0), eta)[0]
        # Keep the moving rim forecast, but hold the intercept point
        # relative to it so the turn head does not chase the spinning mark.
        return phase.flip(0)[:, None].expand_as(orbit)
