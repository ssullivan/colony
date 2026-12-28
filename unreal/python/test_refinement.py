import unittest
from types import SimpleNamespace
import numpy as np
from refinement import Inspect,subdivide


class RefinementTests(unittest.TestCase):
    def test_only_traversed_children_receive_evidence(self):
        origin = np.zeros(3)
        hits = np.array([[1.12,.04,.04],[1.12,.04,.04]])
        c,s,w,count = subdivide(np.array([[1.,0.,0.]]),np.array([.5]),[(origin,hits)])
        self.assertEqual(len(c),8)
        np.testing.assert_allclose(s,.25)
        self.assertEqual(sum(w==1),1)
        self.assertTrue((count<=1).all())
        self.assertGreater(sum(count==0),0)
        _,_,w,count = subdivide(np.array([[1.,0.,0.]]),np.array([.5]),[(origin,hits+.8*np.array([1.,0.,0.]))])
        self.assertTrue((w<0).any())
        self.assertFalse((w>0).any())

    def test_real_baseline_required(self):
        q = Inspect()
        p = np.array([2.,.5,0.])
        q.candidates = [(0.,p,.15)]
        q.history.append((np.zeros(3),p[None]))
        o = SimpleNamespace(R=np.eye(3),x=np.zeros(3),mount=np.zeros(3),tick=0)
        q.direct(o,False,False,{})
        o.R = np.array([[.8,-.6,0],[.6,.8,0],[0.,0.,1.]])
        o.tick = 3
        q.direct(o,False,False,{})
        self.assertEqual(q.views,0)
        o.x = np.array([0.,.3,0.])
        o.tick = 6
        q.direct(o,False,False,{})
        self.assertEqual(q.views,1)
        self.assertEqual(q.confirmations,1)

    def test_override_clears_inspection(self):
        q = Inspect()
        q.target = np.ones(3)
        o = SimpleNamespace(R=np.eye(3),x=np.zeros(3),mount=np.zeros(3))
        q.direct(o,True,False,{})
        self.assertIsNone(q.target)
        self.assertIsNone(q.ray)
        self.assertIsNone(q.aim)

    def test_sparse_no_observations(self):
        q = Inspect()
        empty = (np.empty((0,3)),np.empty(0),np.empty(0))
        m = SimpleNamespace(cells=[empty]*3,R=np.eye(3))
        q.scan(m,np.zeros(3),empty[0])
        self.assertEqual(len(q.detail),0)
