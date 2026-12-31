import math
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import torch

from autonomous.clock_control import Approach,correction
from autonomous.clock_report import compare
from autonomous.contact_clock import history_features,features,network
from autonomous.policy import DT


class TestClockControl(unittest.TestCase):
    def test_temporal_features_match_latest_observation(self):
        x = torch.randn(36,81)
        eta = torch.tensor(1.4)
        history = history_features(x,eta)
        self.assertEqual(history.shape,(20,16))
        torch.testing.assert_close(history[-1],features(x,eta))
        torch.testing.assert_close(history[0],features(x[:-19],eta+19*DT))
        torch.testing.assert_close(history_features(x[:1],eta)[0],features(x[:1],eta))
        net = network(True).eval()
        torch.testing.assert_close(net(history),net(history[None])[0])

    def test_report_checks_prefix_and_measures_tail(self):
        before = dict(task=dict(seed=1),ack=list(range(16)),terminal='miss',
                      sent=torch.ones(16,4),applied=torch.zeros(16,4),arm='glimpse')
        after = dict(before,arm='clock_early',sent=before['sent'].clone(),
                     clock_event=dict(tick=5,delta=[0.,0.,-.1],eta=1.,ready=True))
        after['sent'][5:,0] = .75
        row = compare(before,after)
        self.assertEqual((row['base_full'],row['mean_abs_tail_change']),(9,.25))
        after['sent'][3,0] = .75
        with self.assertRaises(AssertionError):
            compare(before,after)
        with self.assertRaises(ValueError):
            compare(before,dict(after,task=dict(seed=2)))

    def test_no_intervention_requires_unchanged_swim(self):
        base = dict(task={},arm='memory_recovery',ack=[1],terminal='miss',
                    sent=torch.ones(1,4),applied=torch.zeros(1,4))
        new = dict(base,arm='clock_actor',clock_event=None)
        self.assertEqual(compare(base,new)['intervention'],0)
        with self.assertRaises(ValueError):
            compare(base,dict(new,terminal='paint'))

    def test_correction_sign_and_bounds(self):
        axis = torch.tensor([1.,0.])
        for sign in (1.,-1.):
            mark = torch.tensor([-math.cos(.5),sign*math.sin(.5),0.])
            delta = correction(mark,axis,5.,.4)
            self.assertGreater(sign*float(delta[2]),0.)
            self.assertLessEqual(abs(float(delta[2])),.22)
            self.assertLessEqual(float(delta[:2].abs().max()),.12)
            self.assertEqual(float(delta[0]),0.)

    def plan(self,horizon):
        def predict(history,estimate):
            return torch.tensor(.8)
        predict.horizon = horizon
        with patch('autonomous.clock_control.restore',return_value=predict), \
             patch('autonomous.clock_control.fingerprint',return_value='digest'):
            return Approach(None,'parent',False)

    def test_horizon_freezes_and_tapers_once(self):
        for horizon in (1.,1.5):
            plan = self.plan(horizon)
            memory = SimpleNamespace(axis=[1.,0.])
            pace = SimpleNamespace(faceted=True,correction=SimpleNamespace(memory=memory))
            for i in range(21):
                x = torch.zeros(81)
                x[55] = 5.
                angle = 5*((i-20)*DT-.8)+.25
                x[64:66] = torch.tensor([-math.cos(angle),math.sin(angle)])
                plan.observe(i,x,torch.tensor(math.log1p(horizon+.1 if i<20 else horizon-.1)),pace)
            self.assertEqual(plan.event['tick'],20)
            base = torch.zeros(3)
            self.assertGreater(float(plan.apply(20,base)[2]),0.)
            plan.observe(21,x,torch.tensor(0.),pace)
            self.assertEqual(plan.event['tick'],20)
            torch.testing.assert_close(plan.apply(36,base),base)

    def test_abstains_without_visual_support(self):
        plan = self.plan(1.)
        plan.observe(0,torch.zeros(81),torch.tensor(0.),SimpleNamespace(correction=None))
        self.assertFalse(plan.event['ready'])
        base = torch.rand(3)
        self.assertIs(plan.apply(0,base),base)
