import unittest
from types import SimpleNamespace
import numpy as np
import torch
from body import Body
from interception import rotate
from odometry import Odometry,solve
from passage import rollout
from world import World


class TestOdometry(unittest.TestCase):
    def test_stationary_and_moving_sphere(self):
        for speed,state in [(0.,"still"),(-1.,"left"),(1.,"right")]:
            o = Odometry((85.,.06,0.))
            for t in range(9):
                o.tick = t
                o.R = rotate([0.,0.,.03*t])
                o.x = np.array([.03*t,.01*t,0])
                pose = (-t,0)
                p = np.array([6.8,.05*speed*t,.2])
                cam = o.rig.camera(pose,0).numpy().T@(o.R.T@(p-o.x)-[.12,0,.02])
                pixel = 127.5+cam[1:]*[1,-1]*o.rig.focal/cam[0]
                o.target(pixel,pose)
            self.assertEqual(o.state,state)
            self.assertAlmostEqual(o.speed,speed,places=4)
            o.target(None,pose)
            self.assertEqual(o.state,"unknown")

    def test_outlier_rejection(self):
        J = np.random.default_rng(1).normal(size=(20,2,3))*40
        expected = np.array([.01,-.007,.002])
        obs = J@expected
        obs[0] = 40
        np.testing.assert_allclose(solve(J,obs),expected,atol=.001)
        np.testing.assert_equal(solve(J[:4],obs[:4]),np.zeros(3))

    def test_inference_paths(self):
        net = World()
        pilot = SimpleNamespace(net=Body(),velocity=torch.randn(3),rw=torch.randn(1,3),rm=torch.randn(1,3))
        h = torch.randn(36,64)
        u = torch.randn(36,24,3)
        with torch.no_grad():
            standard = net.imagine(h,u)
            paths = rollout(u,pilot,.3)
        with torch.inference_mode():
            torch.testing.assert_close(standard,net.imagine(h,u))
            for _ in range(2):
                torch.testing.assert_close(paths,rollout(u,pilot,.3))
