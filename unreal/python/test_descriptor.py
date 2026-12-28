import unittest
import numpy as np
import torch

from binocular import Rig
from descriptor import Descriptor,patches
from fixation import feature


class TestDescriptor(unittest.TestCase):
    def setUp(self):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(412)
            self.net = Descriptor().eval()
            self.image = torch.rand(256,256)*100+50
        self.rig = Rig()
        self.uv = np.array([[128.,128.]])
        h = .5/self.rig.focal
        self.ray = np.array([[1.,h,-h]])

    def test_patch_and_encoding(self):
        patch = patches(self.image,torch.tensor(self.uv).float())
        self.assertEqual(tuple(patch.shape),(1,121))
        self.assertEqual(float(patch[0,60]),float(self.image[128,128]))
        a = self.net(patch)
        self.assertEqual(tuple(a.shape),(1,32))
        torch.testing.assert_close(a.norm(dim=1),torch.ones(1))
        clone = Descriptor(self.net.state_dict())
        torch.testing.assert_close(a,clone(patch*1.2+10))
        self.assertIsNone(feature(np.zeros((256,256)),self.uv[0],clone))

    def test_weak_geometry_and_motion(self):
        for x,static in [(0.,True),(.4,False)]:
            z = np.array([3.])
            used = self.net.refine(self.image,self.image,self.uv,self.ray,np.array([0.,x,0.]),
                                   self.rig,z,np.array([static]))
            self.assertFalse(used[0])
            self.assertEqual(z[0],3.)

    def test_reject_repeated_or_blank(self):
        for img in [torch.zeros_like(self.image),self.image[:1,:].T.expand(-1,256)]:
            z = np.array([3.])
            used = self.net.refine(img,img,self.uv,self.ray,np.array([0.,.3,0.]),
                                   self.rig,z,np.array([True]))
            self.assertFalse(used[0])
            self.assertEqual(z[0],3.)

    def test_shift_corrects_depth_both_directions(self):
        for side in (-1,1):
            # A 1.5 pixel correction lands on a sampled candidate.
            z = np.array([36./10.5])
            baseline = np.array([0.,side*3.*12/self.rig.focal,0.])
            old = self.image.roll(side*12,dims=1)
            used = self.net.refine(self.image,old,self.uv,self.ray,baseline,self.rig,z,np.array([True]))
            self.assertTrue(used[0])
            self.assertAlmostEqual(z[0],36./(10.5+.7*1.5),delta=.09)
