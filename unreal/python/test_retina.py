import unittest
import torch
from compare_vision import sample
from retina import Retina,pack,coarse,SAMPLES
from study import pool
from world import World


class RetinaTest(unittest.TestCase):
    def test_geometry(self):
        raw = torch.randint(256,(2,4,256,256),dtype=torch.uint8)
        x = pack(raw)
        preview,count = sample(raw,"fovea")
        self.assertEqual(count,SAMPLES)
        self.assertEqual(x.shape,(2,4,12040))
        torch.testing.assert_close(pack(preview),x)
        torch.testing.assert_close(coarse(x),pool(raw.numpy()))

    def test_spatial_detail(self):
        for pos in (0,128):
            a = torch.zeros(2,256,256,dtype=torch.uint8)
            a[:,pos,pos] = 255
            b = a.roll(1,-1)
            torch.testing.assert_close(coarse(pack(a)),coarse(pack(b)))
            self.assertEqual(torch.equal(pack(a),pack(b)),pos==0)

    def test_start_and_learn(self):
        torch.manual_seed(42)
        x = pack(torch.randint(256,(3,4,256,256),dtype=torch.uint8))
        net = World()
        s = torch.zeros(3,15)
        old = net.encode(coarse(x),s).detach()
        net.retina = Retina()
        opt = torch.optim.AdamW(net.retina.parameters())
        new = net.encode(x,s)
        torch.testing.assert_close(old,new)
        new[:,0].sum().backward()
        opt.step()
        self.assertFalse(torch.allclose(old,net.encode(x,s)))
        restored = World()
        restored.restore(net.state_dict())
        torch.testing.assert_close(restored.encode(x,s),net.encode(x,s))
