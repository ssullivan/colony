import unittest
import torch
from gaze import body_view,Gaze,restore_gaze


class GazeTest(unittest.TestCase):
    def test_registration(self):
        x = torch.zeros(2,32,32)
        x[:,15:17,15:17] = 1
        torch.testing.assert_close(x,body_view(x,torch.zeros(2)))
        y = body_view(x,torch.tensor([20.,10.]))
        i = int(y[0].argmax())
        self.assertGreater(i%32,16)
        self.assertLess(i//32,15)

    def test_recenter(self):
        net = Gaze()
        for p in net.parameters():
            p.data.zero_()
        restored = restore_gaze(dict(gaze=net.state_dict()))
        pose = torch.tensor([20.,-10.])
        torch.testing.assert_close(restored.aim(torch.zeros(2,32,32),pose,1),.8*pose)

    def test_fixation_requires_local_change(self):
        from collections import deque
        net = Gaze()
        score = torch.full((1,32,32),-10.)
        score[:,12:20,24:] = 10
        net.forward = lambda x:score
        image = torch.zeros(2,32,32)
        history = deque(maxlen=4)
        for tick in range(5):
            torch.testing.assert_close(net.aim(image,torch.zeros(2),tick,history),torch.zeros(2))
        changed = image.clone()
        changed[:,12:20,24:] = 1
        self.assertGreater(net.aim(changed,torch.zeros(2),5,history)[0],0)

    def test_axis_and_limits(self):
        net = Gaze()
        score = torch.full((1,32,32),-10.)
        score[:,1:8,-8:] = 10
        net.forward = lambda x:score
        a = net.aim(torch.zeros(2,32,32),torch.tensor([30.,20.]),0)
        torch.testing.assert_close(a,torch.tensor([32.,22.]))
