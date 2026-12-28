import unittest
from types import SimpleNamespace
import torch
import numpy as np
from passage import Passage, BASELINE, FOCAL, stereo, stopping, rollout
from body import Body


class TestPassage(unittest.TestCase):
    def test_known_depth_and_ambiguity(self):
        left = np.random.default_rng(45).integers(0,256,(256,256),dtype=np.uint8)
        eyes = np.stack([left,np.roll(left,-6,axis=1)])
        points = stereo(eyes,[0,0])
        self.assertGreater(len(points),145)
        np.testing.assert_allclose(points[:,0],.12+FOCAL*BASELINE/6,atol=.001)
        self.assertFalse(len(stereo(np.zeros_like(eyes),[0,0])))
        self.assertFalse(len(stereo(np.stack([left,left]),[0,0])))

    def test_stop(self):
        speed = torch.tensor([0.,1.,-1.,1.6])
        self.assertTrue(torch.allclose(stopping(speed,0),torch.tensor([0.,.4,.4,.88])))
        self.assertAlmostEqual(float(stopping(speed,2)[1]),.5)

    def test_obstacle_reorders_paths(self):
        net = Body()
        for p in net.parameters():
            p.data.zero_()
        pilot = SimpleNamespace(net=net,velocity=torch.tensor([1.6,0.,0.]),
                                adapter=SimpleNamespace(delay=0),
                                rm=torch.zeros(1,3),rw=torch.zeros(1,3))
        passage = Passage(pilot)
        passage.thrust = 1.
        commands = torch.zeros(2,24,3)
        commands[1,:,1] = 1.8
        score = torch.tensor([.2,0.])
        with torch.no_grad():
            self.assertTrue(torch.equal(passage.adjust(commands,score),score))
            paths,_ = rollout(commands,pilot,1.)
            lateral,_ = rollout(commands,pilot,1.,(0.,0.,1.,10))
            self.assertGreater(float(lateral[0,-1,1]),.15)
            torch.testing.assert_close(lateral[0,:,0],paths[0,:,0])
            passage.points = paths[0,-1:].clone()
            passage.goal = torch.tensor([6.,0.,0.])
            passage.weight = 1.
            self.assertEqual(int(passage.adjust(commands,score).argmax()),1)
            self.assertTrue(passage.stats["changed"])
            self.assertEqual(int(passage.adjust(commands,torch.tensor([0.,-torch.inf])).argmax()),0)
            # Discounting reduces the cost of a late obstacle, preserving
            # the same motion forecast and estimated distance.
            normal = passage.adjust(commands,score)
            distance = passage.stats['clearance']
            passage.discount = True
            weighted = passage.adjust(commands,score)
            self.assertGreater(float(weighted[0]),float(normal[0]))
            self.assertEqual(passage.stats['clearance'],distance)
