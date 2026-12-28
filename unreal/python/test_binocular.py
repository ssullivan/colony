import unittest
import numpy as np
import torch
from binocular import Rig,estimate,sparse,body_points


class BinocularTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.threads = torch.get_num_threads()
        torch.set_num_threads(2)

    @classmethod
    def tearDownClass(cls):
        torch.set_num_threads(cls.threads)

    def test_invalid_calibration(self):
        with self.assertRaises(ValueError):
            Rig(0,0,0)

    def test_no_texture(self):
        eyes = np.zeros((2,256,256),dtype=np.uint8)
        z,c,_ = estimate(eyes,[0,0],Rig())
        self.assertFalse(z.any() or c.any())
        self.assertEqual(sparse(eyes,[0,0],Rig()).shape,(0,3))

    def test_fractional_plane(self):
        # Analytic continuous texture sampled at two distinct camera origins.
        rig = Rig(78,.075)
        d = 4.4
        y,x = np.indices((256,256))
        def texture(u):
            return 125+35*np.sin(.31*u+.17*y)+28*np.sin(.42*u-.1*y)+32*np.cos(.23*u+.45*y)
        eyes = np.stack([texture(x),texture(x+d)]).round().astype(np.uint8)
        z,c,k = estimate(eyes,[0,0],rig)
        target = rig.baseline*rig.focal/d
        good = c>0
        self.assertGreater(good.mean(),.7)
        self.assertLess(np.median(abs(z[good]-target)),.05)
        self.assertLess(np.median(abs(z[good]-target)),np.median(abs(k[good]-target)))
        self.assertAlmostEqual(float(np.median(body_points(z,[0,0],rig)[:,0])),target+.12,delta=.05)
        points = sparse(eyes,[0,0],rig)
        self.assertGreater(len(points),60)
        self.assertAlmostEqual(float(np.median(points[:,0])),target+.12,delta=.05)
