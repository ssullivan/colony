import unittest
from types import SimpleNamespace

import numpy as np
import torch

from autonomous.deadline_policy import Deadline,choose,inputs


class TestDeadline(unittest.TestCase):
    def test_input_order(self):
        trace = dict(phase_time=1.25,gap=1.3,closing=.8,sigma=.15)
        memory = SimpleNamespace(axis=np.array([-.8,.6]),rate=6.,phase=[.5,.866])
        np.testing.assert_allclose(inputs(trace,memory,.2,.3),[1.3,1.25,.8,6.,.8,.15,.3,-.5,.2,.3])

    def test_risk_and_time_are_monotone(self):
        model = Deadline().eval()
        x = torch.zeros(10)
        a = torch.linspace(0.,.075,16)
        risk,angle,time = model(x,a)
        self.assertTrue((risk.diff()>0).all())
        self.assertTrue((time.diff()<0).all())
        self.assertTrue((angle>=0).all())
        (risk.mean()+angle.mean()+time.mean()).backward()
        self.assertTrue(all(p.grad.isfinite().all() for p in model.parameters()))

    def test_chooses_advance_only_when_clear(self):
        model = Deadline().eval()
        with torch.no_grad():
            for p in model.parameters():
                p.zero_()
            x = torch.zeros(10)
            model.net[-1].bias[0] = 3.
            early = choose([model],x,6.3)
            model.net[-1].bias[0] = -1.
            cautious = choose([model],x,6.3)
            self.assertGreater(early[0],cautious[0])
            self.assertLessEqual(early[0],.075001)
            self.assertEqual(choose([model],x,5.)[0],0.)
