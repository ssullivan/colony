import unittest

import torch

from autonomous.distill_shapes import demonstration,reserve
from autonomous.policy import HISTORY_WIDTH,WIDTH


class TestDistillShapes(unittest.TestCase):
    def test_observer_does_not_copy_teachers_request(self):
        from autonomous.observer_probe import observe
        e = dict(x=torch.zeros(2,WIDTH),applied=torch.zeros(2,4),sent=torch.zeros(2,5),
                 proposed=torch.zeros(2,4),forced=torch.zeros(2,dtype=torch.bool),
                 reward=torch.zeros(2),sight=torch.ones(2,4),motion=torch.ones(2,2,7),
                 timing=torch.ones(2,35))
        first = observe(e)['x']
        e['timing'][:,5:] = 100.
        e['proposed'] += 1.
        torch.testing.assert_close(observe(e)['x'],first)
        self.assertEqual(float(first[:,:64].sum()),46.)
        self.assertFalse(e['x'].any())

    def test_zero_residual_reuses_executed_speed(self):
        from autonomous.policy import Student
        with torch.random.fork_rng(),torch.no_grad():
            net = Student(hidden=8,residual_speed=True)
            for parameter in net.actor.parameters():
                parameter.zero_()
            x = torch.zeros(1,2,WIDTH)
            x[0,:,-HISTORY_WIDTH+2] = torch.tensor([-.1,1.2])
            motion = net(x)[0]
            torch.testing.assert_close(motion[0,:,2],x[0,:,-HISTORY_WIDTH+2])

    def test_no_current_actions_or_labels_in_observations(self):
        e = dict(x=torch.zeros(3,WIDTH),applied=torch.ones(3,4),sent=torch.ones(3,5),
                 forced=torch.tensor([False,True,False]),reward=torch.tensor([0.,0.,1.]),
                 proposed=torch.zeros(3,4),task=dict(seed=10),terminal='paint')
        e['x'][1:,-HISTORY_WIDTH:] = 1
        sample = demonstration(e)
        self.assertEqual(set(sample),{'x','target','imitate','reward'})
        self.assertEqual(sample['imitate'].tolist(),[True,False,True])
        e['x'][0,-1] = 1
        with self.assertRaises(ValueError):
            demonstration(e)
        e['x'][0,-1] = 0
        e['x'][1,-1] = 2
        with self.assertRaises(ValueError):
            demonstration(e)

    def test_split_rejects_reused_motion_or_period(self):
        prior = set(),set()
        def task(seed,period):
            return dict(seed=seed,spin=[period],lesson='cube',mode='varSpinH')
        with self.assertRaises(ValueError):
            reserve([task(100,1.8)]*2,prior)
        self.assertEqual(reserve([task(100,1.8)],prior),[1.8])
        for seed,period in [(100,2.),(100+(61<<22),2.),(101,1.8)]:
            with self.assertRaises(ValueError):
                reserve([task(seed,period)],prior)
        self.assertEqual(reserve([task(101,2.)],prior),[2.])
