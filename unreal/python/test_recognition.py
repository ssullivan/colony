import unittest
import tempfile
from pathlib import Path
import numpy as np
import torch
from recognition import clips,assess,mask


class RecognitionTests(unittest.TestCase):
    def test_divergence_and_false_positive(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            x = np.zeros((3,2,32,32),dtype=np.float32)
            x[0,:,12:17,3:8] = 1
            x[1,:,10:15,9:14] = 1
            b = np.zeros_like(x)
            b[1] = x[1]
            np.savez(path/"1.npz",x=x,background=b,valid=np.array([True,True,False]))
            self.assertEqual(len(next(clips(path))[0]),2)
            # The dummy network recognizes all bright patches. Frame two
            # is an identical patch on both renders and must count as false.
            totals = assess(lambda views: views[:,0]*20-10,path)
            self.assertEqual(totals,[1,1,1,1,2,2])

    def test_sphere_shadow(self):
        blank = torch.full((1,2,32,32),.5)
        image = blank.clone()
        image[:,:,5:8,5:8] += .2
        image[:,:,20:23,8:11] -= .2
        self.assertEqual(mask(image,blank).sum(),18)
        self.assertEqual(mask(image,blank,True).sum(),9)

    def test_off_target_response(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            x = np.zeros((1,2,32,32),dtype=np.float32)
            x[:,:,12:17,3:8] = 1
            np.savez(path/"2.npz",x=x,background=np.zeros_like(x),valid=np.array([True]))
            totals = assess(lambda views: torch.flip(views[:,0],[-1])*20-10,path)
            self.assertEqual(totals,[1,1,0,0,1,1])
