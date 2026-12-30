import tempfile
import unittest
from pathlib import Path

import torch

from autonomous.crossing_student import compare, features, fit, load_crossing, samples


def swim(seed,period):
    trace = dict(mode_sync='cross',gap=.9,phase_time=.75,closing=.8,delay_ticks=1,speed_bias=.03)
    return dict(arm='reacquire',task=dict(seed=seed,lesson='cube',spin=[period,period,2.5]),
                proposed=torch.tensor([[0.,0.,s,0.] for s in (.4,.7,1.2,.9)]),
                forced=[False,False,True,False],outer=[trace.copy() for _ in range(4)])


class CrossingTests(unittest.TestCase):
    def test_features_exclude_current_and_previous_proposals(self):
        e = swim(5,7.)
        x,_,_ = samples([e])
        self.assertEqual(len(x),2)
        torch.testing.assert_close(x[:,-1],torch.tensor([.7,.9]))
        e['proposed'][:,2] = 0.
        y,_,_ = samples([e])
        torch.testing.assert_close(features(x,'timing'),features(y,'timing'))

    def test_refuse_related_starts_and_periods(self):
        for seed,period in [(5+(61<<22),8.),(31,7.)]:
            with self.assertRaisesRegex(ValueError,'separate'):
                compare([swim(5,7.)],[swim(seed,period)])

    def test_live_features_reproduce_saved_model(self):
        e = swim(5,7.)
        e['outer'][-1]['phase_time'] = .2
        x,_,_ = samples([e])
        with tempfile.TemporaryDirectory() as root:
            path = Path(root)/'student.pt'
            expected = fit(x,x,'timing',path)
            model = load_crossing(path)
            for i,t in enumerate(e['outer'][1::2]):
                self.assertAlmostEqual(model(t['gap'],t['phase_time'],t),float(expected[i]),places=5)
            self.assertEqual(len(model.sha256),64)

    def test_refuse_short_trace(self):
        e = swim(5,7.)
        e['outer'].pop()
        with self.assertRaisesRegex(ValueError,'align'):
            samples([e])
