import unittest
from unittest.mock import Mock
import torch
from obstacle import Obstacle,Outcomes,STEPS,openings,gaps,WIDTH,HEIGHT


class ObstacleTests(unittest.TestCase):
    def test_swept_body_clearances(self):
        paths = torch.zeros(2,STEPS,3)
        paths[:,:,0] = torch.linspace(.05,.8,STEPS)
        paths[1,:,1] = WIDTH
        points = torch.tensor([[.5,-2*WIDTH,0.],[.5,2*WIDTH,0.],
                               [.5,0.,-3*HEIGHT],[.5,0.,3*HEIGHT]])
        x = openings(paths,points,torch.cdist(paths,points))
        torch.testing.assert_close(x[0,:4]*6,torch.tensor([2.,2.,3.,3.]))
        self.assertAlmostEqual(float(x[1,-1]*6),1.,places=4)

    def test_labels_stop_at_episode_boundary(self):
        brain = Mock()
        q = Outcomes()
        for i in range(STEPS):
            q.step(brain,i,False,False)
        brain.learn.assert_called_once_with(0,False)
        q.step(brain,None,True,False)
        self.assertEqual(brain.learn.call_count,STEPS)
        brain.learn.assert_called_with(STEPS-1,True)
        q.step(brain,99,False,True)
        q.step(brain,None,True,True)
        self.assertEqual(brain.learn.call_count,STEPS)

    def test_held_out_and_restore(self):
        brain = Obstacle()
        brain.pretrain()
        x,y = gaps(1024,torch.Generator().manual_seed(123))
        for label in [0,1]:
            self.assertGreater(float((brain.risk(x[y==label]).round()==label).float().mean()),.85)
        for a,b in zip(x[:32],y[:32]):
            brain.learn(a,bool(b))
        restored = Obstacle(brain.state())
        self.assertEqual(restored.examples,32)
        self.assertEqual(restored.updates,1)
        self.assertEqual(restored.positives,int(y[:32].sum()))
        torch.testing.assert_close(brain.risk(x),restored.risk(x))

    def test_ranking_and_missing_stereo(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from passage import Passage
        route = Passage(SimpleNamespace(adapter=SimpleNamespace(delay=0)))
        route.obstacle = Mock()
        route.obstacle.risk.return_value = torch.tensor([.9,.2])
        score = torch.tensor([1.,0.])
        paths = torch.zeros(2,STEPS,3)
        paths[:,:,0] = torch.linspace(.05,.8,STEPS)
        with patch("passage.rollout",return_value=(paths,torch.ones(2,STEPS))):
            self.assertTrue(torch.equal(route.adjust(None,score),score))
            route.obstacle.risk.assert_not_called()
            route.points = torch.tensor([[.4,1.,0.]])
            self.assertEqual(int(route.adjust(None,score).argmax()),1)
            self.assertTrue(route.stats["rerouted"])
            self.assertEqual(int(route.adjust(None,torch.tensor([0.,-torch.inf])).argmax()),0)
            route.points = torch.empty(0,3)
            route.adjust(None,score)
            self.assertIsNone(route.sample)

    def test_sparse_replay(self):
        from refine_openings import refine
        b = Obstacle()
        x,y = gaps(64,b.rng,sparse=True)
        self.assertTrue(torch.isfinite(x).all())
        for a,label in zip(x,y):
            b.learn(a,bool(label))
        before = b.risk(x)
        refine(b,steps=2)
        self.assertFalse(torch.equal(before,b.risk(x)))
        self.assertEqual(b.examples,64)
