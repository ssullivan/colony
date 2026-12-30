import unittest
from planner_selector import Selector
from selector_review import recover,replay


def frame(value,confidence=.9):
    return dict(observation=[1.,0.,0.],ring_pair=[value,value],confidence=confidence)


class SelectorTest(unittest.TestCase):
    def test_only_vision(self):
        a,b = Selector(),Selector()
        for i in range(12):
            p = frame(.95)
            self.assertEqual(a.step(p),b.step(dict(p,seed=i,shape=0,beacon=0,path='loop')))
        self.assertTrue(a.replan)
        for _ in range(2):
            self.assertTrue(a.step(frame(.01)))
        for _ in range(25):
            a.step(frame(.01))
        self.assertFalse(a.replan)

    def test_confidence_and_hysteresis(self):
        s = Selector()
        for _ in range(10):
            self.assertFalse(s.step(frame(.95,.05)))
        for _ in range(15):
            self.assertFalse(s.step(dict(frame(.8),ring_pair=[.5,.99])))
            self.assertFalse(s.step(dict(frame(.99),shape_in_frame=False)))
        self.assertFalse(s.step(frame(.99)))
        self.assertTrue(s.step(frame(.99)))
        self.assertTrue(s.step(frame(.0)))

    def test_gap_expiry(self):
        s = Selector()
        for _ in range(6):
            s.step(frame(.95))
        for _ in range(24):
            self.assertTrue(s.step(dict(ring_pair=[0.,0.],confidence=.9)))
        self.assertFalse(s.step({}))
        self.assertEqual(s.score,0.)

    def test_replay(self):
        peak = [110,105,20,.8,.98]
        p = dict(observation=[6.,0.,1.],ring=True,confidence=.8,peaks=[[peak],[peak]])
        self.assertEqual(recover(p)['ring_pair'],[.98,.98])
        self.assertIsNone(recover(dict(p,peaks=[[peak,peak],[peak]])).get('ring_pair'))
        rows = [dict(prediction=p)]*15
        self.assertEqual(replay(rows,True)['switches'],1)
        with self.assertRaises(ValueError):
            replay([dict(prediction=dict(p,selection=True,selection_score=7))],True)
