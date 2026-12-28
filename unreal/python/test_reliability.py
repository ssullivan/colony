import unittest
import numpy as np
from reliability import features,context,enrich,prior,Reliability
from audit_map import report


class ReliabilityTests(unittest.TestCase):
    def test_score_directions_and_cutoff(self):
        r = report(np.array([.9,.1,.6,.3,.125,.875]),np.array([0,1,0,1,0,1]))
        self.assertEqual(r["confident"],4)
        self.assertEqual(r["false_free"],1)
        self.assertEqual(r["false_solid"],1)
        self.assertEqual(r["wrong"],4)
        np.testing.assert_allclose(prior(np.array([-np.log(4),0,np.log(4)])),[.125,.5,.875])

    def test_neighbors_and_cached_equivalence(self):
        xyz = np.array([[.075,.075,.075],[-.075,.075,.075],[.525,.075,.075]])
        w = np.array([2.,-1.,1.])
        age = np.array([1,3,6])
        x = features(xyz,w,age,.15,np.zeros(3))
        near = context(xyz,w,.15)
        self.assertAlmostEqual(float(near[0,1]),1/6)
        self.assertAlmostEqual(float(near[1,0]),1/6)
        self.assertTrue((near[2]==0).all())
        d = np.column_stack((xyz,np.full(3,.15),np.full(3,30),w,x)).astype(np.float32)
        model = Reliability()
        p = model.predict(enrich(d)[:,6:])
        np.testing.assert_allclose(prior(model.correct(xyz,w,age,.15,np.zeros(3))),p,atol=1e-6)
        self.assertTrue((abs(p-.5)<=abs(prior(w)-.5)+1e-6).all())

    def test_empty_shell(self):
        self.assertEqual(context(np.empty((0,3)),np.empty(0),.15).shape,(0,4))
