import unittest
from unittest.mock import patch

import numpy as np
import torch

from interception import Intercept,rotate
from score_interception import angle,trial


class InterceptionTests(unittest.TestCase):
    def test_drift_compensation_and_occlusion(self):
        track = Intercept()
        with patch("interception.locate") as locate:
            for i in range(10):
                locate.return_value = np.array([1.,(-.6+i*.06)/(6.8-.05*(i+1)),0.])
                track.step(None,[0.,0.],np.zeros(15),[1.,0.,0.])
            self.assertIsNotNone(track.point)
            self.assertAlmostEqual(track.fit[2][0],1.2,places=5)
            locate.return_value = None
            s = np.zeros(15)
            s[6] = -.5
            for i in range(10):
                track.step(None,[0.,0.],s,[0.,0.,0.])
            self.assertGreater(track.point[0],0.)
            self.assertLess(track.point[1],-.2)
            self.assertEqual(track.age,10)
            for _ in range(27):
                track.step(None,[0.,0.],s,[0.,0.,0.])
            self.assertIsNone(track.point)
            self.assertEqual(track.turn,0.)

    def test_vertical_clearance_and_turn_budget(self):
        m = Intercept()
        route = torch.tensor([1.2,0.]).repeat(24,1)
        m.turn = -.2
        total = 0.
        for i in range(80):
            out = m.guide(route)
            torch.testing.assert_close(out[:,0],route[:,0])
            total += float(out[0,1])*.05
        self.assertAlmostEqual(total,-.095,places=5)

    def test_pole_and_label_timing(self):
        self.assertAlmostEqual(angle([0.,np.pi/2],[np.pi,np.pi/2]),0.)
        rows = [dict(ack=i,track=[0.,0.,0.,0.,0.,0.,0.],pose=[0.,0.]) for i in range(5)]
        truth = {i:(512 if i==2 else 0,10.,0.) for i in range(5)}
        rows[3]["track"][4]=1.
        self.assertIsNone(trial(rows,truth)["error"])
        rows[2]["track"][4]=1.
        self.assertAlmostEqual(trial(rows,truth)["error"],10.)
