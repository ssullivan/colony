import math
import unittest

import torch

from autonomous.contact_clock import features
from autonomous.policy import DT
from autonomous.rotation_prior import extrapolate


class RotationPrediction(unittest.TestCase):
    def test_solid_forecast_through_blackout_in_both_directions(self):
        for sign in (-1.,1.):
            phase = torch.arange(60)*DT*5.85+1.6
            x = torch.zeros(60,81)
            x[:,55] = 5.85
            def direction(angle):
                return torch.stack((-angle.cos(),.6*sign*angle.sin(),.8*sign*angle.sin()),-1)
            x[:30,64:67] = direction(phase[:30])
            forecast,ready = extrapolate(x,.7)
            self.assertTrue(ready[-1])
            torch.testing.assert_close(forecast[-1],direction(phase[-1]+.7*5.85),
                                       rtol=0.,atol=.0001)
            prefix,valid = extrapolate(x[:22],.7)
            torch.testing.assert_close(prefix,forecast[:22])
            torch.testing.assert_close(valid,ready[:22])

    def test_sparse_and_stale_tracks_abstain(self):
        x = torch.zeros(100,81)
        x[:,55] = 6.
        x[:3,64] = -1.
        pred,ready = extrapolate(x,.5)
        self.assertFalse(ready.any())
        self.assertTrue(pred.isfinite().all())
        x[:15,64] = -1.
        self.assertFalse(extrapolate(x,.5)[1][-1])

    def test_torus_signed_motion_and_wrap(self):
        x = torch.zeros(2,81)
        x[:,61] = -1.
        x[:,63] = torch.tensor([-math.pi,math.pi])
        pred,valid = extrapolate(x,.5)
        self.assertTrue(valid.all())
        torch.testing.assert_close(pred,torch.tensor([[0.,0.,1.],[0.,0.,-1.]]))

    def test_clock_uses_six_observations(self):
        x = torch.randn(12,81)
        eta = torch.tensor(.85)
        torch.testing.assert_close(features(x,eta),features(x[-6:],eta))
        self.assertTrue(features(x[:1],eta).isfinite().all())
        self.assertEqual(features(x,eta).numel(),16)
