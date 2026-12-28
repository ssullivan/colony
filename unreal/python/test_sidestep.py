import unittest
from types import SimpleNamespace as NS

import numpy as np
import torch

from refinement import Sidestep, fin_step
from bridge import Colony


class TestSidestep(unittest.TestCase):
    def setUp(self):
        self.step = Sidestep()
        self.env = NS()
        self.f = NS(odom=NS(tick=24,x=np.zeros(3),R=np.eye(3),v=np.zeros(3)),
                    spatial=NS(inspect=NS(ray=[1,.2,0],projects=1),points=torch.empty(0,3)),
                    map=NS(points=torch.empty(0,3)),focus=NS(pursue=False),escape=NS(phase=0))

    def tick(self):
        self.step.steer(self.f)
        self.step.send(self.env,self.f.escape.phase)
        self.f.odom.tick += 1
        return self.env.sway

    def test_target_and_coasting(self):
        self.assertEqual(self.tick(),-1.)
        self.f.odom.x[:] = [1.,-.09,.2]
        self.f.odom.v[1] = -.3
        self.assertEqual(self.tick(),0.)
        self.assertAlmostEqual(self.step.stats["offset"],-.09)
        self.assertLess(self.step.speed,0)

    def test_obstacle_changes_side_or_vetoes(self):
        self.f.spatial.points = torch.tensor([[1.,-.35,0.]])
        self.assertEqual(self.tick(),1)
        self.f.map.points = torch.tensor([[1.,0.,0.]])
        self.assertEqual(self.tick(),0)
        self.f.odom.tick = 51
        self.assertEqual(self.tick(),0)

    def test_priority(self):
        self.f.focus.pursue = True
        self.assertEqual(self.tick(),0)
        self.f.focus.pursue = False
        self.f.odom.tick = 27
        self.assertEqual(self.tick(),-1)
        self.step.send(self.env,True)
        self.assertEqual(self.env.sway,0)
        self.f.spatial.inspect.ray = None
        self.assertEqual(self.tick(),0)

    def test_fin_symmetry(self):
        for side in [-1,1]:
            motor = speed = y = 0.
            for i in range(20):
                motor,speed = fin_step(motor,speed,side if i<9 else 0)
                y += speed*.05
            self.assertTrue(.14<side*y<.21)

    def test_protocol(self):
        env = Colony(buffer=bytearray(256))
        env.mem[84:88] = b"EYE1"
        env.read = lambda seq: None
        env.sway = float('nan')
        with self.assertRaises(ValueError):
            env.exchange([0]*4)
        env.sway = .5
        with self.assertRaisesRegex(RuntimeError,'unacknowledged'):
            env.exchange([0]*4)
        self.assertEqual(env.mem[232:236],b"FIN1")
        env.exchange([0]*4,reset=True)
        self.assertEqual(env.mem[232:236],b"AIM1")
        self.assertEqual(env.sway,0)
