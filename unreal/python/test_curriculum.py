import unittest
import numpy as np
from types import SimpleNamespace
import torch
from curriculum import Curriculum,Escape
from world import World,center_surround


class CurriculumTest(unittest.TestCase):
    def test_stages(self):
        c = Curriculum()
        for level in range(11):
            for i in range(19):
                c.finish(level,i<12)
            self.assertEqual(c.stage,level)
            c.finish(level,False)
            self.assertEqual(c.stage,level+1)
            c.finish(level,True)
            self.assertEqual(len(c.recent),0)
        restored = Curriculum(**c.state())
        for _ in range(20):
            restored.finish(11,False)
        self.assertEqual(restored.stage,10)
        self.assertEqual(Curriculum.task(4,5),(4,0,0))
        self.assertEqual(Curriculum.task(7,5),(4,3,0))
        self.assertEqual(len({Curriculum.task(8,i)[2] for i in range(192)}),192)

    def test_escape(self):
        s = np.zeros(15)
        s[11] = .9
        pilot = SimpleNamespace(gravity=torch.tensor([0.,0.,9.81]),velocity=torch.ones(3))
        escape = Escape()
        for _ in range(30):
            self.assertIsNone(escape.step(s,pilot,True))
        s[2] = -10
        self.assertLess(escape.step(s,pilot,True)[0],0.)
        self.assertLess(escape.guard(np.ones(4))[0],0.)
        s[2] = 0
        for _ in range(47):
            escape.step(s,pilot,False)
        self.assertEqual(escape.phase,2)
        self.assertIsNone(escape.step(s,pilot,False))
        pilot.velocity.zero_()
        for _ in range(40):
            escape.step(s,pilot,True)
        self.assertEqual(escape.count,2)

    def test_contrast_and_warm_start(self):
        torch.set_num_threads(1)
        x = torch.full((2,4,32,32),.3)
        self.assertEqual(center_surround(x).abs().max(),0.)
        x[:,:,:,16:] = .35
        y = center_surround(x)
        self.assertTrue(y.min()<0 and y.max()>0)
        self.assertTrue(torch.isfinite(center_surround(x*0)).all())
        aux = torch.zeros(2,15)
        net = World()
        legacy = {k:v for k,v in net.state_dict().items() if not k.startswith(("loop.","drive."))}
        self.assertTrue(net.restore(legacy))
        before = net.encode(x,aux)
        net.passes = 0
        torch.testing.assert_close(before,net.encode(x,aux))
        net.passes = 2
        with torch.no_grad():
            net.loop.gate.fill_(.5)
        after = net.encode(x,aux)
        net.passes = 1
        self.assertFalse(torch.allclose(after,net.encode(x,aux)))
        after.sum().backward()
        self.assertGreater(net.loop.contrast.weight.grad.abs().sum(),0.)

if __name__=="__main__":
    unittest.main()
