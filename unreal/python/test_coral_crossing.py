import unittest
from unittest.mock import patch

import numpy as np
from crossing_memory import CrossingMemory
from score_coral import score


class CrossingTests(unittest.TestCase):
    def test_coast_and_expire(self):
        m = CrossingMemory()
        observations = [(np.array([-.3+i*.02,0.]),2.) for i in range(9)]
        s = np.zeros(15)
        with patch.object(m,"measure",side_effect=observations+[None]*31):
            for _ in range(9):
                point,seen = m.step(None,None,s)
            self.assertTrue(seen)
            for _ in range(10):
                point,seen = m.step(None,None,s)
            self.assertFalse(seen)
            self.assertGreater(point[0],0)
            for _ in range(21):
                point,seen = m.step(None,None,s)
            self.assertIsNone(point)
            self.assertIsNone(m.model)

    def test_turn_resets_background(self):
        m = CrossingMemory()
        m.background = object()
        s = np.zeros(15)
        s[7] = .5
        self.assertEqual(m.step(None,None,s),(None,False))
        self.assertIsNone(m.background)

    def test_no_emergence_leak(self):
        rows = [dict(ack=i,pose=[0.,0.],seen=False,point=None) for i in range(10)]
        truth = {i:(512 if 2<=i<7 else 0,12.,0.) for i in range(10)}
        for r in rows[7:]:
            r["pose"] = [12.,0.]
        result = score(rows,truth)
        self.assertEqual(result["hidden_ms"],250)
        self.assertEqual(result["error"],12.)
        self.assertFalse(result["within"])
        self.assertEqual(result["reacquire_ms"],0)
        self.assertIsNone(result["match_ms"])

    def test_incomplete_occlusion(self):
        rows = [dict(ack=i) for i in range(8)]
        with self.assertRaises(ValueError):
            score(rows,{i:(511,0.,0.) for i in range(8)})
