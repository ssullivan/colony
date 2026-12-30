import unittest
import numpy as np
import torch
from replanned_motion import Trace,Replan,inputs,adjust,examples
from joint_intercept import KNOTS


class ReplanningTests(unittest.TestCase):
    def test_no_current_goal(self):
        a,b = Trace(),Trace()
        for i in range(11):
            body = np.array([i,0.,0.])
            p = dict(goal=[i+1,0,0],contact_tick=10)
            left = a.push(body,p)
            right = b.push(body,dict(p,goal=[200,300,400]))
            if i<10:
                self.assertIsNone(left)
            a.finish(p)
            b.finish(p)
        np.testing.assert_array_equal(left,right)
        np.testing.assert_array_equal(left[:6],[1,0,0,0,0,0])
        self.assertIsNone(Trace().push(body,p))

    def test_no_truth_in_features(self):
        rows = [dict(viewpoint=dict(body=[0.,0.,0.]),prediction=dict(contact_tick=10,
                goal=[1.,2.,3.],target_knots=[[3.,0,0]]*10,fish_knots=[[.2,0,0]]*10))
                for _ in range(16)]
        truth = np.zeros((17,2,3))
        x,y,w,i = next(examples(rows,truth))
        truth[11:,0] = 12.
        x2,y2,_,_ = next(examples(rows,truth))
        self.assertEqual(i,10)
        torch.testing.assert_close(x,x2)
        self.assertFalse(np.array_equal(y,y2))
        self.assertEqual(w.sum(),1)

    def test_batch_and_anchor(self):
        model = Replan()
        c = np.zeros(35)
        body = np.array([1.,2.,3.])
        target = np.zeros((50,3))
        fish = np.random.default_rng(33).normal(size=(50,50,3))
        np.testing.assert_allclose(adjust(model,c,body,target,fish),fish)
        with torch.no_grad():
            model.net[-1].bias.fill_(.3)
        corrected = adjust(model,c,body,target,fish)
        shift = corrected-fish
        x = inputs(c,body,target[KNOTS-1],fish[:,KNOTS-1])
        np.testing.assert_allclose(shift[:,KNOTS-1],.8*model(x).detach().numpy(),atol=1.e-6)
        np.testing.assert_allclose(shift[:,0]*5,shift[:,4],atol=1.e-6)
        self.assertLessEqual(abs(shift).max(),2.)
