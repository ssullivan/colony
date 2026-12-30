import unittest
import numpy as np
import torch
from binocular import Rig
from projection import Vision
import native_retina as native


class NativeTest(unittest.TestCase):
    cfg = Vision('warped','matched',1024,.25,3.)

    def test_inverse(self):
        xy = torch.rand((200,32,2),generator=torch.Generator().manual_seed(5))*255
        back = native.calibrated(native.retina(xy,self.cfg),self.cfg)
        torch.testing.assert_close(back,xy,atol=.015,rtol=0)
        self.assertTrue(torch.equal(native.retina(torch.tensor([[127.5,127.5]]),self.cfg),
                                    torch.tensor([[127.5,127.5]])))

    def test_bearing_and_size(self):
        xy,r = native.bearing([127.5,127.5],self.cfg,8.)
        np.testing.assert_allclose(xy,[127.5,127.5])
        self.assertAlmostEqual(r,8*(.25+.75/256))

    def test_classifier_input(self):
        image = torch.zeros(256,256)
        image[112:144,112:144] = 255
        crop = native.crop(image,96,96,64,self.cfg)
        self.assertEqual(tuple(crop.shape),(64,64))
        self.assertEqual(float(crop[32,32]),255.)
        self.assertEqual(float(crop[20,20]),0.)

    def test_depth_rotated(self):
        # Independently render the same plane under measured rotation.
        from projection import retinal_pixel_to_camera_ray
        from odometry import centers
        rig = Rig()
        pix = np.indices((256,256))[::-1].transpose(1,2,0)
        ray = retinal_pixel_to_camera_ray(pix,self.cfg)
        for pose,z in [([0,0],1.0),([22,-12],2.),([-15,6],3.)]:
            delta = rig.camera(pose,0).numpy()[1]*rig.baseline
            frames = []
            for origin in [np.zeros(3),delta]:
                xyz = origin+(z-origin[0])*ray
                x,y = xyz[...,1:].transpose(2,0,1)*rig.focal/z
                frames.append(125+40*np.sin(.57*x+.003*y*x)+30*np.cos(.37*y-.83*x)+25*np.cos(.235*x+.022*x*y))
            _,depth,_ = native.triangulate(torch.tensor(np.stack(frames)).float(),rig,pose,centers,self.cfg)
            self.assertGreater(len(depth),12)
            self.assertLess(float(np.median(abs(depth-z)/z)),.055)

    def test_textureless(self):
        from odometry import centers
        _,depth,_ = native.triangulate(torch.ones(2,256,256),Rig(),[0,0],centers,self.cfg)
        self.assertEqual(len(depth),0)
