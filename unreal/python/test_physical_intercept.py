import unittest
import numpy as np
import torch
from types import SimpleNamespace

from open_water import physical_cases
from physical_intercept import ContactNet,ContactPlanner,interpolate
from train_physical_intercept import examples
from test_glide import pilot
from passage import Passage


class PhysicalTest(unittest.TestCase):
    def setUp(self):
        self.p = dict(goal=[6.8,0.,0.],position=[6.7,.2,.4],velocity=[0.,.1,.1],
                      confidence=.6,variance=[.02]*3,age=.05,radius=.4)
        self.rows = [dict(prediction=self.p,escape=False,viewpoint=dict(body=[0]*3))]*20
        self.truth = np.zeros((21,2,3))

    def test_contact_is_event(self):
        # Even overlapping centroids cannot label a real hit by themselves.
        miss = list(examples(self.rows,self.truth,None))
        self.assertTrue(miss)
        self.assertFalse(any(x[4].any() for x in miss))
        hit = list(examples(self.rows,self.truth,12))
        self.assertEqual(len(hit),7)
        self.assertEqual(np.flatnonzero(hit[0][4]).tolist(),[4,5,6])
        self.assertEqual(hit[-1][3].sum(),1)
        self.assertEqual(hit[-1][4].sum(),1)

    def test_no_future_features(self):
        x = next(examples(self.rows,self.truth,None))[0]
        other = next(examples(self.rows,self.truth+10,13))[0]
        np.testing.assert_array_equal(x,other)

    def test_knots(self):
        y = torch.randn(2,10,3)
        pred = interpolate(y,torch.zeros(2,3))
        self.assertEqual(pred.shape,(2,50,3))
        torch.testing.assert_close(y,pred[:,4::5])

    def test_cases(self):
        train = physical_cases(1603,2,4)
        test = physical_cases(2847,2,4)
        self.assertEqual(len({s for s,_,_ in train+test}),48)
        self.assertEqual(sum(k=='loop' and not b for _,k,b in test),6)

    @torch.inference_mode()
    def test_contact_inference(self):
        policy = ContactPlanner(ContactNet())
        odom = SimpleNamespace(R=np.eye(3),x=np.zeros(3))
        route = Passage(pilot())
        for ring in (True,False):
            policy.reset()
            c = SimpleNamespace(goal=np.array(self.p['goal']),objective='pursuit',
                                meta=dict(self.p),ring=ring,radius=np.float64(.4))
            for _ in range(6):
                policy.apply(c,odom,route)
            self.assertTrue(1<=c.meta['contact_tick']<=50)
            self.assertTrue(np.isfinite(c.goal).all())
