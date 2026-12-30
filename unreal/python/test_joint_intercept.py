import unittest
import torch
import numpy as np
from types import SimpleNamespace
from joint_intercept import History,JointIntercept,InterceptNet
from test_glide import pilot
from passage import Passage
from train_joint_intercept import samples


class JointTest(unittest.TestCase):
    def setUp(self):
        self.pred = dict(position=[6.7,.2,.1],velocity=[0.,.1,0.],age=.1,
                         confidence=.5,variance=[.1]*3,goal=[6.,.3,.1])

    def test_only_sensors(self):
        a,b = History(),History()
        for _ in range(8):
            x = a.push(self.pred)
            y = b.push(dict(self.pred,distance=1,seed=5,touch_tick=6))
        np.testing.assert_equal(x,y)
        self.assertIsNone(a.push({}))
        self.assertIsNone(a.push(self.pred))

    def test_separate_cases(self):
        from open_water import cases
        training = list(cases(611,2))
        testing = list(cases(896,2))
        self.assertEqual(len({t[0] for t in training+testing}),40)
        self.assertEqual(len({(p,s) for _,p,s in testing}),10)

    def test_stale_track(self):
        head = JointIntercept(InterceptNet())
        stale = dict(self.pred,age=.55)
        c = SimpleNamespace(goal=np.array(stale['goal']),objective='pursuit',meta=stale)
        for _ in range(20):
            head.apply(c,None,None)
        self.assertNotIn('joint_tick',stale)
        np.testing.assert_array_equal(c.goal,stale['goal'])

    def test_terminal_label(self):
        rows = [dict(ack=2*i,prediction=self.pred,escape=False,viewpoint=dict(body=[0]*3)) for i in range(10)]
        truth = {2*i:np.array([[i*.1,0.,0.],[2.,0.,0.]]) for i in range(11)}
        x,y,valid,body = list(samples(rows,truth))[0]
        self.assertEqual(valid.sum(),1)
        self.assertAlmostEqual(float(y[0,0]-body[0,0]),1.)

    @torch.inference_mode()
    def test_rollout(self):
        p = Passage(pilot())
        head = JointIntercept(InterceptNet())
        c = SimpleNamespace(goal=np.array(self.pred['goal']),objective='pursuit',meta=self.pred)
        odom = SimpleNamespace(x=np.zeros(3),R=np.eye(3))
        for _ in range(8):
            head.apply(c,odom,p)
        self.assertEqual(np.shape(c.meta['fish_knots']),(10,3))
        self.assertEqual(np.shape(c.meta['target_knots']),(10,3))
        self.assertTrue(1<=c.meta['joint_tick']<=50)
        self.assertTrue(0<=c.meta['joint_path']<50)
        self.assertTrue(np.isfinite(c.goal).all())
