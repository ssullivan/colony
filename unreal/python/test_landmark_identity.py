import unittest
from types import SimpleNamespace
import numpy as np
import torch
from identity_study import compare, references, Encoder, CLASSES
from reef_observer import proposal, ReefObserver


class IdentityTests(unittest.TestCase):
    def test_matching_and_absence(self):
        y = torch.tensor([[0, i, a, 0, d] for i in range(5)
                          for a, d in [(0, 165), (120, 165), (240, 165), (180, 265)]],
                         dtype=torch.float64)
        z = torch.eye(5)[y[:, 1].long()].repeat(4, 1, 1)
        for count in (1, 3):
            result = compare(z, y, count, .5)
            self.assertEqual(result["changed"], 1.)
            self.assertEqual(result["absent_false"], 0.)
            self.assertEqual(result["by_angle"]["135"], [5, 1.])
        with self.assertRaises(ValueError):
            references(y[1:], 3)

    def test_no_geometry_no_proposal(self):
        self.assertIsNone(proposal(np.zeros((2, 2)), np.ones((2, 3)), 100))

    def test_sensor_only_and_reset(self):
        model = Encoder()
        with torch.no_grad():
            model.head.weight.zero_()
            model.head.bias.zero_()
            model.head.bias[0] = 12
        state = dict(classes=CLASSES, threshold=.6, state=model.state_dict())
        points = np.array([[1., 0., 0.], [1., .1, 0.], [1., 0., .1]])
        o = SimpleNamespace(static_uv=np.array([[110,120],[120,125],[115,130]]),
                            points=points, tick=0, rig=SimpleNamespace(focal=110),
                            x=np.zeros(3), R=np.eye(3))
        eye = np.zeros((256, 256), np.uint8)
        for assist in (False, True):
            observer = ReefObserver(state, assist)
            observer.update(eye, o)
            self.assertIsNone(observer.near)
            o.tick = 3
            observer.update(eye, o)
            self.assertEqual(observer.near is not None, assist)
            observer.reset()
            self.assertIsNone(observer.near)
            self.assertIsNone(observer.last)
