import unittest

import numpy as np

from interceptor import Interceptor
from swim_timing import adjusted_lead, calibrated_windows, features, trial_order, variant
from train_swim_timing import examples
from trial_swim_timing import schedule


class SwimTimingTest(unittest.TestCase):
    def setUp(self):
        self.pred = dict(position=[2,1,0],velocity=[0,-1,0],variance=[.1]*3,
                         confidence=.8,age=0,radius=.25,prob=[.25]*4,
                         goal=[0,0,0],windows=[.5],direction=None)

    def test_perception_only(self):
        x = features(self.pred,np.zeros(3),True)
        self.assertEqual(x.shape,(14,))
        shifted = dict(self.pred,position=[5,4,3],distance=999,seed=42,touch_tick=8)
        np.testing.assert_array_equal(x,features(shifted,np.full(3,3),True))

    def test_first_contact(self):
        rows = [dict(prediction=self.pred,escape=False,viewpoint=dict(body=[0]*3))]*4
        self.assertFalse(examples(rows,dict(touch_tick=None),True))
        self.assertEqual([v for _,v in examples(rows,dict(touch_tick=2),True)],[.1,.05])
        self.assertFalse(examples(rows,dict(arrival=False),False))

    def test_fallback(self):
        self.assertEqual(adjusted_lead(1,.2,dict(self.pred,age=.5)),.2)
        self.assertLess(adjusted_lead(5,.2,self.pred),.4)
        for quality in (0.,1.):
            windows,shift = calibrated_windows([.1],10.,.5,.5,(.9,.08),quality)
            self.assertAlmostEqual(shift,.35*quality)
            self.assertGreater(windows[0],0.)

    def test_controls(self):
        state = dict(attention_mode='stereo',swim_timing={'lead':1})
        for arm in ('shape','stereo','learned'):
            s = variant(state,arm)
            config = (None,'pursuit',None,None,None,s['attention_mode'])
            fish = Interceptor(config+((s['swim_timing'],) if 'swim_timing' in s else ()))
            self.assertEqual(fish.predictive,arm=='shape')
            self.assertTrue(fish.shape_aware)
            self.assertEqual(bool(fish.timing),arm=='learned')
        with self.assertRaises(ValueError):
            variant({},'learned')

    def test_schedule(self):
        rows = [trial_order(j//2+j%2+i) for j,(_,_,_,n) in enumerate(schedule(0))
                for i in range(n)]
        self.assertEqual(len(rows),24)
        for positions in zip(*rows):
            self.assertEqual([positions.count(k) for k in range(3)],[8]*3)
