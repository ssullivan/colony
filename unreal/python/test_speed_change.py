import unittest
import json
from types import SimpleNamespace

import numpy as np
import torch

from open_water import speed_cases
from audit_motion import missed_approach,family,steady_aim
from speed_change import ChangeNet,angular_labels,predict,sweep,track_features
from strategic import Strategy


def track(alpha=.15,sign=1):
    t = np.arange(101)*.05
    theta = sign*(.3+1.1*t+.5*alpha*t*t)
    return np.stack([np.full_like(t,6.),np.cos(theta),np.sin(theta)],1)


class SpeedTests(unittest.TestCase):
    def test_motion_panel(self):
        cases = speed_cases(32127,12,[])
        self.assertEqual(len(set(x[0] for x in cases)),48)
        for i in range(0,len(cases),4):
            keys = set()
            for seed,path,shape in cases[i:i+4]:
                keys.add((seed&8,(seed>>12)%8,(seed>>16)%40))
                self.assertEqual(bool(seed&1024),path.startswith('fast_'))
                expected = 1 if path.endswith('loop') else 2 if path=='fast_accelerate' else 3
                self.assertEqual((seed>>6)%5,expected)
                if expected==1:
                    self.assertEqual(shape,0)
            self.assertEqual(len(keys),1)
        self.assertNotEqual(cases[:4],speed_cases(32127,1,[cases[0][0]]))

    def test_change_sign_and_reflection(self):
        for a in (-.15,0.,.15):
            for sign in (-1,1):
                arc = track(a,sign)
                w,alpha = angular_labels(arc)
                self.assertAlmostEqual(w[-1],sign*(1.1+5*a))
                self.assertAlmostEqual(alpha,sign*a)
            direct = track_features(list(enumerate(track(a))),100)
            mirror = track_features(list(enumerate(track(a,-1))),100)
            np.testing.assert_allclose(direct[0],mirror[0],atol=1.e-5)
            self.assertAlmostEqual(direct[0][1]/5,a,delta=.03)

    def test_braking_does_not_reverse(self):
        angle = sweep(torch.tensor([1.,1.]),torch.tensor([-.5,.5]),torch.tensor([1.,2.,3.,4.]))
        torch.testing.assert_close(angle,torch.tensor([[.75,1.,1.,1.],[1.25,3.,5.25,8.]]))

    def test_straight_and_aimed_are_distinct(self):
        truth = np.zeros((11,2,3))
        truth[:,0,0] = np.arange(11)*.05
        rows = [dict(prediction=dict(goal=[2.,2.,0.]),viewpoint=dict(body=[0.,0.,0.]),escape=False)
                for _ in range(10)]
        stats, = steady_aim(rows,truth)
        self.assertEqual(stats['directness'],1.)
        self.assertEqual(stats['bend_m'],0.)
        self.assertAlmostEqual(stats['heading_error_deg'],45.)
        rows[3]['prediction']['goal'][1] += .16
        self.assertEqual(list(steady_aim(rows,truth)),[])

    def test_error_decomposition(self):
        target = track()
        target[:,2] += 4.5
        body = target.copy()
        body[:,1:] = (body[:,1:]-[0.,4.5])*.6+[0.,4.5]
        body[:,0] += (np.arange(len(body))-22)*.05
        info = missed_approach(np.stack([body,target],1))
        self.assertEqual(info['tick'],22)
        self.assertAlmostEqual(info['inward_m'],.4)
        self.assertAlmostEqual(info['distance_m'],.4)
        self.assertAlmostEqual(info['along_m'],0.,delta=.002)
        self.assertEqual(family(-1.,.2),-1)
        self.assertEqual(family(-1.,-.2),1)

    def test_history_has_no_effect_after_a_long_gap(self):
        model = ChangeNet().eval()
        s = Strategy(None,motion=model)
        for i,p in enumerate(track()):
            s.step(dict(observation=p),SimpleNamespace(tick=i,x=np.zeros(3)))
        self.assertIsNotNone(s.prediction)
        s.step(dict(observation=[1.,1.,1.]),SimpleNamespace(tick=130,x=np.zeros(3)))
        self.assertEqual(len(s.obs),1)
        self.assertIsNone(s.prediction)

    def test_causality_and_expiration(self):
        model = ChangeNet().eval()
        obs = list(enumerate(track()))
        self.assertIsNone(predict(model,obs[:11],10))
        self.assertIsNone(predict(model,obs,109))
        short = predict(model,obs[:41],40)
        json.dumps(dict(trust=short[1],fresh=short[1]>=.25))
        arr = predict(model,obs,108)[0]
        self.assertEqual(arr.shape,(180,3))
        self.assertTrue(np.isfinite(arr).all())
        a,b = Strategy(None,motion=model),Strategy(None,motion=model)
        for i,p in obs:
            odom = SimpleNamespace(tick=i,x=np.zeros(3))
            a.step(dict(observation=p,position=[4,1,0],seed=15,path='decelerate'),odom)
            b.step(dict(observation=p,position=[2,1,0],seed=17,path='loop'),odom)
        np.testing.assert_array_equal(a.prediction[0],b.prediction[0])
        a.step({},SimpleNamespace(tick=109,x=np.zeros(3)))
        self.assertIsNone(a.prediction)
