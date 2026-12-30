import unittest
from types import SimpleNamespace
import torch
import numpy as np
from reacquire import Recognition
from pursuit import Pursuit
from interception import rotate


class PredictiveTests(unittest.TestCase):
    def test_self_rotation_and_gap(self):
        tracker = Recognition()
        tracker.predictive = True
        o = SimpleNamespace(tick=0, R=np.eye(3))
        for t in range(7):
            o.tick = t
            o.R = rotate([0., 0., t*.04])
            tracker.update_line(o, o.R.T@np.array([1., 0., 0.]))
            tracker.last = t
        np.testing.assert_allclose(tracker.angular, 0., atol=1e-6)
        o.tick += 1
        self.assertLess(tracker.glance(o)[0], 0)
        self.assertIsNone(tracker.bearing)
        o.tick += 12
        self.assertIsNone(tracker.glance(o))
        tracker.update_line(o, np.array([1., 0., 0.]))
        self.assertEqual(tracker.lock, 1)

    def test_velocity_lead_and_search_limits(self):
        tracker = Recognition()
        tracker.predictive = True
        o = SimpleNamespace(tick=0, R=np.eye(3))
        for t in range(10):
            o.tick = t
            tracker.update_line(o, rotate([0., 0., t*.048])[:, 0])
            tracker.last = t
        self.assertGreater(tracker.angular[0], .5)
        o.tick += 3
        self.assertTrue(24 < tracker.glance(o)[0] <= 32)

    def test_budget_and_disengagement(self):
        for lock, limit in [(0, .30), (6, 1.12)]:
            p = Pursuit()
            p.visual_lock = lock
            route = torch.zeros(24, 2)
            track = torch.tensor([-.4, .0, -.1, .0, .9, 0., .35])
            for i in range(80):
                p.guide(route, 115+i, 1, track, False)
                p.commit(False)
            self.assertAlmostEqual(float(p.integral[1]), -limit, places=4)
            p.visual_lock = 0
            self.assertTrue(torch.equal(p.guide(route, 195, 1, track, False), route))
            track[5] = .1
            p.visual_lock = 6
            self.assertTrue(torch.equal(p.guide(route, 196, 1, track, False), route))
            self.assertTrue(torch.equal(p.guide(route, 197, 1, track, True), route))
