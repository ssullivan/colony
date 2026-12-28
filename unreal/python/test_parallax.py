import unittest
import numpy as np
import torch
from binocular import Rig
from parallax import cameras,refine


class TestParallax(unittest.TestCase):
    def setUp(self):
        previous = torch.get_num_threads()
        self.addCleanup(torch.set_num_threads,previous)
        torch.set_num_threads(2)
        self.s = np.zeros((20,15))
        self.s[:,4] = 9.81
        self.pose = np.zeros((20,2))
        self.rig = Rig()
        y,x = np.indices((256,256))
        self.view = lambda offset: (125+32*np.sin(.31*(x+offset)+.17*y)
            +28*np.sin(.42*(x+offset)-.1*y)+32*np.cos(.23*(x+offset)+.45*y)).round().astype(np.uint8)

    def test_gaze_without_baseline(self):
        self.pose[-1] = [25,-15]
        old,new = cameras(self.s,self.pose,self.rig)
        np.testing.assert_allclose(old[0],new[0])
        self.assertFalse(np.allclose(old[1],new[1]))
        z,_,f,w,_ = refine(np.stack([self.view(0),self.view(4)]),self.view(-12),
                            self.s,self.pose,self.rig)
        np.testing.assert_array_equal(f,z)
        self.assertFalse(w.any())

    def test_translation_and_blank_prior(self):
        # Constant lateral speed over seven intervals, after one acceleration pulse.
        self.s[1,3] = .18/(.35*.05)
        d = 3.45
        eyes = np.stack([self.view(0),self.view(d)])
        z,_,f,w,length = refine(eyes,self.view(-3*d),self.s,self.pose,self.rig)
        self.assertAlmostEqual(length,.18)
        self.assertGreater((w>0).sum(),10000)
        self.assertAlmostEqual(float(np.median(f[w>0])),self.rig.focal*.06/d,delta=.05)
        _,_,fallback,weight,_ = refine(eyes,np.zeros_like(eyes[0]),self.s,self.pose,self.rig)
        np.testing.assert_array_equal(fallback,z)
        self.assertFalse(weight.any())
