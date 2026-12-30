import unittest
from types import SimpleNamespace

import numpy as np
import torch

from body import Body
from glide import enabled, coast, timing_cost
from passage import Passage
from pilot import Pilot
from world import plan


class Model:
    lead = None

    def encode(self,eyes,sensors):
        return sensors

    def imagine(self,h,commands):
        return commands.new_zeros((*commands.shape[:2],38))


def pilot():
    p = Pilot.__new__(Pilot)
    p.net = Body().eval()
    p.reset()
    p.velocity[0] = 1.
    return p


class GlideTest(unittest.TestCase):
    def test_default(self):
        self.assertTrue(enabled(True,True))
        self.assertFalse(enabled(True,True,False))
        self.assertFalse(enabled(False,True))
        self.assertFalse(enabled(True,False))
        with self.assertRaises(ValueError):
            enabled(True,False,True)

    def test_momentum(self):
        decel = coast(1.,0.,20)
        self.assertTrue(0 < decel[-1] < decel[0] < 1.)
        np.testing.assert_allclose(coast(-1.,0.,20),-np.array(decel))
        self.assertGreater(coast(0.,1.,1)[0],0)
        self.assertGreater(coast(1.,-1.,1)[0],0)

    def test_no_thrust_with_turn(self):
        p = pilot()
        with torch.no_grad():
            p.net.inverse.fill_(.5)
        a = p.command(np.zeros(15),[-.4,0.,.3,-.2],glide=True)
        self.assertEqual(a[0],0.)
        self.assertGreater(a[2],0.)
        self.assertLess(a[3],0.)

    def test_interpolate(self):
        distances = torch.tensor([12.,8.,0.,-3.,4.])[:,None]
        costs = torch.tensor([1.,2.,4.,7.])
        self.assertEqual(timing_cost(costs,distances).tolist(),[1.,2.,4.,7.,3.])

    def test_batch_and_live(self):
        for live in (False,True):
            with torch.inference_mode(live):
                routes = [Passage(pilot()),Passage(pilot())]
                args = (Model(),torch.zeros(2,1),torch.zeros(2,1),torch.zeros(2,16,2),
                        torch.zeros(2,2),100)
                options = dict(speed=torch.ones(2),passages=routes,
                               timing=[SimpleNamespace(cost=[0.,1.,2.,3.]),None])
                request,_,score = plan(*args,**options,explore=torch.tensor([4,2]),glide=True)
                self.assertTrue(score.isfinite().all())
                self.assertEqual(request[:,3].tolist(),[1.,0.])
                self.assertAlmostEqual(float(request[0,2]),coast(1.,0.,1)[0],places=6)
                self.assertEqual(float(request[1,2]),0.)
                self.assertEqual(plan(*args,**options)[0].shape,(2,3))
