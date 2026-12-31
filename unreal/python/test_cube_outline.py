import unittest
import numpy as np

from autonomous.cube_outline import Outline, outline, project
from projection import Vision


class TestOutline(unittest.TestCase):
    def test_motion_refinement(self):
        from autonomous.cube_outline import harmonic
        time = np.linspace(-6.9,0.,47)
        center = np.column_stack([.6*np.sin(.8331*time),.2*np.cos(.8331*time)])
        center[8] += .1
        coarse = harmonic(time,center)[0]
        fine = harmonic(time,center,refine=True)[0]
        self.assertLess(abs(fine-.8331),abs(coarse-.8331))
        self.assertAlmostEqual(fine,.8331,delta=(1.45-.62)/89/20)

    def test_history_gate(self):
        from unittest.mock import patch
        cam = Vision('warped','matched',1024,.25,3.)
        tracker = Outline(extended=True)
        tracker.tick = 138
        tracker.frames.extend((i*.05,) for i in range(0,139,3))
        with patch('autonomous.cube_outline.fit',return_value=None) as fit:
            for rate,n in [(11.5,29),(11.51,47)]:
                tracker.estimate(2.,[1.,0.],0.,rate,cam)
                self.assertEqual(len(fit.call_args.args[0]),n)

    def test_calibration_matches_torch(self):
        import torch
        from autonomous.edge_calibration import WEIGHTS, Calibration, features
        edges = np.random.default_rng(54).normal(30.,4.,(3,2,32))
        with np.load(WEIGHTS) as data:
            for depth in range(3):
                model = Calibration(depth=depth)
                self.assertEqual(len(model.families),40)
                x = torch.tensor(features(edges),dtype=torch.float32)
                for j in range(depth+1):
                    key = lambda k: torch.from_numpy(data[f'w{depth}_{2*j+k}'])
                    x = torch.nn.functional.linear(x,key(0),key(1))
                    if j<depth:
                        x = torch.tanh(x)
                expected = x[...,0].clamp(-.5,1.5).numpy()
                np.testing.assert_allclose(model(edges),expected,atol=2.e-6)

    def test_missing_edges(self):
        eyes = np.zeros((2,256,256),np.uint8)
        eyes[0,80:180,80:180] = 200
        self.assertIsNone(outline(eyes))
        eyes[1] = eyes[0]
        self.assertEqual(outline(eyes).shape,(2,32))

    def test_moving_cube(self):
        tracker = Outline()
        cam = Vision('warped','matched',1024,.25,3.)
        ticks = np.arange(0,85,3)
        t = (ticks-ticks[-1])*.05
        axis = np.array([.8,.6])
        center = np.column_stack([2.-t,.4*np.sin(t),.3*np.cos(t)])
        origin = np.column_stack([t,t*0,t*0])
        rotations = np.tile(np.eye(3),(len(t),1,1))
        edges = project(center,rotations,axis,.5+8*t,128/np.tan(np.radians(cam.fov/2)),cam.baseline_cm/200)
        edges[3,0,0] += 12
        tracker.frames.extend(zip(ticks*.05,origin,rotations,center[:,1:]+.01,edges))
        tracker.tick = ticks[-1]
        estimate = lambda: tracker.estimate(2.04,axis,.53,8.02,cam)
        track = estimate()
        self.assertIs(type(track.rate),float)
        self.assertAlmostEqual(track.rate,8.,places=3)
        self.assertAlmostEqual(track.depth,2.,places=3)
        point,_ = track.predict(np.array([1.]))
        np.testing.assert_allclose(point[0],[2.,.4*np.sin(1.),.3*np.cos(1.)],atol=.015)
        tracker.tick += 1
        self.assertIsNone(estimate())
