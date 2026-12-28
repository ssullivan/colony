import unittest
import torch
from object_memory import Track,Lead,LONG
from world import World,plan
from school import Fish
from collections import deque


class MemoryTests(unittest.TestCase):
    def setUp(self):
        self.s = torch.zeros(15)
        self.signature = torch.tensor([1.,0.])

    def point(self,x,weight=1.,signature=None):
        return (torch.tensor([x,0.]),torch.tensor(weight),torch.tensor(.25),
                self.signature if signature is None else signature)

    def test_persistence_and_expiry(self):
        a,b = Track(),Track()
        for i in range(10):
            saved = a.step(self.point(i*.02),self.s)
        hidden = a.step(self.point(0.,0.),self.s)
        self.assertGreater(hidden[0],saved[0])
        self.assertLess(hidden[4],saved[4])
        self.assertEqual(float(b.state.abs().sum()),0.)
        for _ in range(LONG-1):
            a.step(self.point(0.,0.),self.s)
        self.assertIsNone(a.template)
        self.assertEqual(float(a.state.abs().sum()),0.)

    def test_ego_motion_and_distractor(self):
        a = Track()
        a.step(self.point(.4),self.s)
        self.s[7] = 1.
        x = a.step(self.point(-.2,signature=-self.signature),self.s)
        self.assertAlmostEqual(float(x[0]),.35,places=5)
        self.assertGreater(x[5],0)

    def test_prediction_and_mask(self):
        net = Lead()
        x = torch.tensor([[.1,.2,.3,0.,1.,0.,.25]])
        p = net(x,LONG)
        self.assertGreater(p[0,-1,0],p[0,0,0])
        y = torch.zeros(1,LONG,43)
        y[:,:,40] = 1.
        mask = torch.arange(LONG)[None,:]<8
        loss = net.loss(x,y,mask)
        y[:,8:,38:40] = 100.
        torch.testing.assert_close(loss,net.loss(x,y,mask))
        loss.backward()
        self.assertGreater(float(net.curve[-1].weight.grad.norm()),0.)
        paths = torch.zeros(1,2,LONG,2)
        paths[:,1,:,1] = .15
        self.assertGreater(float(net.alignment(x,paths)[0,1]),0.)

    def test_long_replay_and_restore(self):
        f = Fish.__new__(Fish)
        f.horizon = LONG
        f.pending = deque()
        replay = []
        x,s = torch.zeros(4,32,32),torch.zeros(26)
        for i in range(26):
            f.add(replay,(x,s),torch.zeros(3),torch.zeros(43),i==25)
        self.assertEqual([int(r[-1].sum()) for r in replay[:4]],[24,24,24,23])
        model = World()
        model.lead = Lead()
        restored = World()
        restored.restore(model.state_dict())
        self.assertEqual(restored.horizon,LONG)
        _,_,score = plan(restored,x[None],s[None],torch.zeros(1,LONG,2),torch.zeros(1,2),100)
        self.assertTrue(torch.isfinite(score).all())
