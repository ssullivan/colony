import unittest
from types import SimpleNamespace
import numpy as np
import torch
from active import Scout,Look,sites,fixed,evidence
from spatial import Spatial
from binocular import Rig


class ActiveTests(unittest.TestCase):
    def test_ray_budget(self):
        for pose in [(0.,0.),(-32.,22.),(32.,-22.)]:
            for action in range(5):
                p = sites(torch.zeros(256,256),Rig(),pose,action)
                self.assertEqual(p.shape,(49,2))
                self.assertEqual(len(p.unique(dim=0)),49)
                self.assertTrue(torch.equal(p[:33],fixed))
                self.assertTrue((p>=4).all() and (p<=251).all())

    def test_evidence(self):
        g = Spatial().grids[1]
        p = np.array([[1.4,.1,.1]])
        keys = np.floor(p/g.size).astype(int)
        self.assertEqual(evidence(g,keys,0),0.)
        g.fuse(np.zeros(3),p,0)
        self.assertGreater(evidence(g,keys,0),evidence(g,keys,100))

    def test_delayed_credit_and_protection(self):
        o = SimpleNamespace(tick=0,R=np.eye(3),x=np.zeros(3),texture=np.ones(5),scans=([],))
        f = SimpleNamespace(odom=o,spatial=Spatial(),attention=SimpleNamespace(mode="path"),
            escape=SimpleNamespace(phase=0),focus=SimpleNamespace(pursue=False))
        l,b = Look(),Scout()
        env = SimpleNamespace(aim=(0.,0.))
        def step(i,train=True):
            o.tick = i
            l.update(b,f,env,torch.zeros(26),False,train)
        step(0)
        self.assertEqual(b.count,0)
        step(3)
        self.assertEqual(b.count,1)
        step(6,False)
        self.assertEqual(b.count,1)
        f.attention.mode = "search"
        env.aim = (14.,4.)
        step(7)
        step(9)
        self.assertEqual(env.aim,(14.,4.))
        self.assertIsNone(l.pending)
        self.assertEqual(b.count,1)

    def test_fit_and_resume(self):
        b = Scout()
        x = np.column_stack((np.zeros((5,6)),np.eye(5)))
        for i in range(20):
            b.learn(x[3],.3)
        restored = Scout(b.state())
        self.assertEqual(restored.choose(x,False),3)
        self.assertEqual([b.choose(x,True) for _ in range(20)],[restored.choose(x,True) for _ in range(20)])
