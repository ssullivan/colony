import unittest
import torch
from motion import local_entry,inward,Orient,orient_route,restore_motion
from retina import pack,coarse


class OrientationTest(unittest.TestCase):
    def test_yaw(self):
        # Strong local evidence isolates motion gating from learned weights.
        net = Orient()
        for p in net.parameters():
            p.data.zero_()
        net.net[-1].bias.data.fill_(10)
        x = torch.zeros(4,4,32,32)
        x[0,:2,:,0:2] = 1
        x[1,:2,:,-2:] = 1
        x[2,:2,:,14:18] = 1
        x[3,:,:,0:2] = 1
        torch.testing.assert_close(net.turn(x),torch.tensor([-1.,1.,0.,0.]))
        base = torch.zeros(4,12,2)
        base[:,0,1] = 820/440
        result = orient_route(net,x,base)
        torch.testing.assert_close(result[:,0],base[:,0])
        torch.testing.assert_close(result[:,:,0],base[:,:,0])
        self.assertTrue((result[:,:,1].abs()<=820/440).all())
        self.assertIs(orient_route(None,x,base),base)

    def test_acquisition(self):
        from types import SimpleNamespace
        f = SimpleNamespace(fixation=0,escape=SimpleNamespace(phase=0))
        net = Orient()
        with torch.no_grad():
            for p in net.parameters():
                p.zero_()
            net.net[-1].bias.fill_(10)
        x = torch.zeros(1,4,32,32)
        s = torch.zeros(1,15)
        x[:,:2,:,24] = 1
        self.assertEqual(net.turn(x,s,[f]).item(),0)
        x = x.roll(6,-1)
        # Background moving left on the right half of the image.
        old = torch.rand(2,32,32)*.0001
        x[:,2:] = old
        x[:,:2] += old.roll(-3,-1)
        s[:,6] = .9
        self.assertEqual(net.turn(x,s,[f]).item(),0)
        s.zero_()
        self.assertGreater(net.turn(x,s,[f]).item(),0)
        self.assertGreater(net.turn(x.roll(-6,-1),s,[f]).item(),0)
        self.assertEqual(net.turn(x.flip(-1),s,[f]).item(),0)
        f.escape.phase = 1
        self.assertEqual(net.turn(x,s,[f]).item(),0)
        self.assertEqual(f.fixation,0)

    def test_inward(self):
        old = torch.rand(2,32,32)
        for side in (1,-1):
            self.assertTrue(inward(torch.cat([old.roll(-3*side,-1),old]),side))
            self.assertFalse(inward(torch.cat([old.roll(3*side,-1),old]),side))
            self.assertFalse(inward(torch.cat([old,old]),side))

    def test_local_entry(self):
        old = torch.zeros(2,32,32)
        old[:,12:20,29:] = .8
        new = old.clone()
        new[:,12:20,26:] = .8
        for side in (-1,1):
            x = torch.cat([new,old])
            if side<0:
                x = x.flip(-1)
            self.assertTrue(local_entry(x,side))
            self.assertFalse(local_entry(x,-side))
            self.assertFalse(local_entry(x.roll(2,0),side))
            self.assertFalse(local_entry(x*0,side))
            x[:2] += .05
            self.assertFalse(local_entry(x,side))

    def test_restore(self):
        net = Orient()
        x = pack(torch.randint(256,(4,4,256,256),dtype=torch.uint8))
        self.assertIsNone(restore_motion({}))
        restored = restore_motion(dict(motion=net.state_dict()))
        torch.testing.assert_close(net.turn(x),restored.turn(coarse(x)))
