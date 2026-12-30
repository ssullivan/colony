import unittest
from types import SimpleNamespace
import numpy as np
import torch

import paired_capture
import paired_detector as det
import paired_specimens as specimens
from paired_classifier import Paired,ShapeEncoder,restore
from reef_observer import ReefObserver


class PairTests(unittest.TestCase):
    def test_capture_split(self):
        for rows,key in [(paired_capture.design(),'reef'),(specimens.design(),'identity')]:
            groups={}
            for row in rows:
                self.assertEqual(row['split'],groups.setdefault(row[key],row['split']))
            self.assertEqual(set(groups.values()),{'train','val','test'})
        self.assertEqual(paired_capture.design(),paired_capture.design())
        for r in paired_capture.design():
            a,b=[paired_capture.command(r,i) for i in (0,1)]
            self.assertEqual(len(a),88)
            self.assertEqual(a[:-4],b[:-4])
        for r in specimens.design():
            self.assertEqual(len(specimens.command(r)),88)
            a,b,s=specimens.box(r,det.WARP)
            self.assertTrue(0<=a<=256-s and 0<=b<=256-s and s>0)

    def test_lens_label(self):
        img=det.GRID.permute(2,0,1)[None].repeat(2,1,1,1)
        xy=torch.tensor([[-.6,.5],[.3,.75]])
        x,y=det.lens(img,xy,torch.tensor([-.11,.17]))
        decoded=torch.nn.functional.grid_sample(x,y[:,None,None],align_corners=False)
        torch.testing.assert_close(decoded[:,:,0,0],xy,atol=.0001,rtol=0)

    def test_stems(self):
        x=torch.randn(4,1,128,128)
        for arm in 'ABCDE':
            net=det.Detector(arm).eval()
            score,z=net(x,'both')
            a=net(x[:2],'uniform')[0]
            b=net(x[2:],'warped')[0]
            torch.testing.assert_close(torch.cat([a,b]),score)
            xy=torch.zeros(4,2)
            loss=det.loss_fn(score,z,xy,torch.tensor([True,False]*2),arm in 'DE')
            loss.backward()
            self.assertTrue(torch.isfinite(loss))
            self.assertIsNotNone(net.stem[0].weight.grad)
            if arm in 'DE':
                self.assertIsNotNone(net.warp[0].weight.grad)

    def test_reef_restore(self):
        model=Paired(ShapeEncoder(),True).eval()
        with torch.no_grad():
            model.stem[0].weight.add_(.1)
        state=model.package([.8,.85],337,1)
        x=torch.randn(8,1,64,64)
        a=model(x)[0]
        torch.testing.assert_close(restore(state)(x)[0],a)
        observer=ReefObserver(state)
        torch.testing.assert_close(observer.model(x[:4])[0],a[:4])
        torch.testing.assert_close(observer.warped(x[4:])[0],a[4:])
        odom=SimpleNamespace(tick=0,retina=det.WARP,rig=SimpleNamespace(focal=140),
            static_uv=np.array([[120,110],[120,112],[121,110]]),
            points=np.array([[1.,0,0],[1.,0,.1],[1.,.1,0]]),
            raw_eyes=torch.rand(2,256,256)*255,x=np.zeros(3),R=np.eye(3))
        observer.update(None,odom)
        self.assertIn("confidence",observer.status)
