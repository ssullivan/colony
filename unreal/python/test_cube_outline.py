import unittest
import numpy as np

from autonomous.cube_outline import Outline, outline, project
from projection import Vision


class TestOutline(unittest.TestCase):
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
