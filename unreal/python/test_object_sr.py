import unittest
import numpy as np
from object_sr import ObjectSR
from projection import Vision


class TestObjectSR(unittest.TestCase):
    def setUp(self):
        self.cfg = Vision('warped','matched',1024,.25,3.)
        self.sr = ObjectSR(self.cfg)
        self.box = np.array([[130.,126.,15.],[126.,126.,15.]])

    def eyes(self, boxes):
        x,y = self.sr.grid
        return np.stack([np.clip(120+180*(r-np.hypot(x-u,y-v)),20,220)
                         for u,v,r in boxes]).astype(np.uint8)

    def test_fractional_limb(self):
        truth = self.box+[.37,-.42,.68]
        result = self.sr.update(self.eyes(truth),self.box)
        np.testing.assert_allclose(result,truth,atol=.15)

    def test_motion_and_reset(self):
        for i in range(10):
            box = self.box+[i*.8,-i*.5,i*.4]
            truth = box+[0,0,.05*box[0,2]]
            eyes = self.eyes(truth)
            np.testing.assert_allclose(self.sr.update(eyes,box),truth,atol=.15)
        self.assertEqual(len(self.sr.history),8)
        jump = box+[30,0,0]
        self.sr.update(self.eyes(jump),jump)
        self.assertEqual(len(self.sr.history),1)
        self.assertIsNone(self.sr.update(eyes,None))
        self.assertFalse(self.sr.history)

    def test_weak_eye_and_clipping(self):
        eyes = self.eyes(self.box+[0,0,1])
        eyes[1].fill(22)
        np.testing.assert_array_equal(self.sr.update(eyes,self.box),self.box)
        clipped = self.box-[120,0,0]
        np.testing.assert_array_equal(self.sr.update(eyes,clipped),clipped)
        self.assertFalse(self.sr.history)

    def test_history_contributes_to_noisy_edges(self):
        rng = np.random.default_rng(83)
        truth = self.box+[.2,-.3,.65]
        clean = self.eyes(truth)
        single = ObjectSR(self.cfg,1)
        errors = []
        for _ in range(12):
            noisy = np.clip(clean+rng.normal(0,5,clean.shape),0,255).astype(np.uint8)
            errors.append([np.linalg.norm(model.update(noisy,self.box)-truth)
                           for model in (single,self.sr)])
        current,fused = np.mean(errors,axis=0)
        self.assertLess(fused,current)

    def test_hybrid_switches_on_contrast_loss(self):
        model = ObjectSR(self.cfg,hybrid=True)
        truth = self.box+[.1,.2,.5]
        signal = self.eyes(truth).astype(float)-120
        for contrast in (1.,.5,.4,.3,.25):
            eyes = (120+contrast*signal).astype(np.uint8)
            current = model.update(eyes,self.box)
            self.assertEqual(model.method,'single')
            self.assertFalse(model.tried_history)
            np.testing.assert_allclose(current,truth,atol=.1)
        dim = (120+.15*signal).astype(np.uint8)
        fused = model.update(dim,self.box)
        self.assertTrue(model.tried_history)
        self.assertEqual(model.method,'temporal')
        np.testing.assert_allclose(fused,truth,atol=.1)
        model.update(dim,None)
        single = ObjectSR(self.cfg,1).update(dim,self.box)
        np.testing.assert_array_equal(model.update(dim,self.box),single)
        self.assertFalse(model.tried_history)
        self.assertEqual(model.method,'single')

    def test_hybrid_rejects_unsupported_history(self):
        model = ObjectSR(self.cfg,hybrid=True)
        eyes = self.eyes(self.box)
        eyes[1].fill(22)
        for _ in range(3):
            np.testing.assert_array_equal(model.update(eyes,self.box),self.box)
            self.assertEqual(model.method,'fallback')
        self.assertTrue(model.tried_history)
