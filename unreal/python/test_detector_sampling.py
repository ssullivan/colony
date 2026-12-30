import unittest

import numpy as np
import torch

from detector_sampling import textured
from outline_replay import measure,sample
from projection import Vision
from rim_detector import peaks,prepare
from train_rim import loss


class SamplingTests(unittest.TestCase):
    def test_decoder_preserves_center_and_radius(self):
        for width in (32,64):
            step = 256//width
            y = torch.tensor([[125.,106.,23.,0.,1.]])
            xy = (y[0,:2]-(step-1)*.5)/step
            j,i = xy.round().long()
            output = torch.zeros(1,5,width,width)
            output[0,0,i,j] = 7.
            output[0,1:3,i,j] = xy-xy.round()
            output[0,3,i,j] = torch.log(y[0,2]/(2*step))
            torch.testing.assert_close(peaks(output)[0,0,:3],y[0,:3])
            cost = loss(output.requires_grad_(),y)
            cost.backward()
            self.assertTrue(torch.isfinite(output.grad).all())

    def test_input_sampling(self):
        image = np.zeros((2,256,256),np.uint8)
        image[:,::2,::2] = 128
        self.assertTrue(torch.all(prepare(image)==32))
        full = prepare(image,full=True)
        np.testing.assert_array_equal(full[:,0],image)
        self.assertTrue(textured(torch.rand_like(full[0])*255,[100,100,20,0,1]))
        self.assertFalse(textured(torch.zeros_like(full[0]),[100,100,20,0,1]))

    def test_replay_resolutions_use_same_coordinates(self):
        cfg = Vision(mode='warped',source=1024,scale=.25,exponent=3.)
        boxes = [[127.5,127.5,23.,2.]]*2
        for width in (128,256,512):
            y,x = np.indices((width,width))
            inside = np.hypot(x+.5-width/2,y+.5-width/2)<23*width/256
            disk = np.stack([inside,inside]).astype(np.uint8)*255
            self.assertAlmostEqual(measure(disk,boxes,140.),.324,delta=.02)
            image = sample(np.full((2,256,256),128,np.uint8),cfg,width)
            self.assertEqual(image.shape,(2,width,width))
            self.assertTrue((image==128).all())


if __name__=='__main__':
    unittest.main()
