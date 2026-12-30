import unittest
from collections import Counter
from unittest.mock import patch

import numpy as np

from eval_fovea import factor_order
from interceptor import Interceptor
from report_factorial import ARMS, contrasts
from trial_dragonfly import schedule


class FactorialTests(unittest.TestCase):
    def test_positions_and_predecessors(self):
        orders = [factor_order(i) for i in range(4)]
        for column in zip(*orders):
            self.assertEqual(set(column),set(range(4)))
        neighbors = Counter(pair for o in orders for pair in zip(o,o[1:]))
        self.assertEqual(neighbors,{(a,b):1 for a in range(4) for b in range(4) if a!=b})
        self.assertEqual(len(list(schedule(1810000000))),12)

    def test_independent_switches(self):
        from types import SimpleNamespace
        from binocular import Rig
        o = SimpleNamespace(rig=Rig(),pose=(0.,0.),x=np.zeros(3),R=np.eye(3))
        pair = np.array([[[129.,128.,10.,.75,.95]],[[127.,128.,10.,.75,.95]]])
        for i,name in enumerate(ARMS):
            f = Interceptor((None,'pursuit',None,None,[],name))
            with patch('interceptor.disparity',return_value=None) as depth, \
                 patch('interceptor.attention',return_value=1.2) as gain:
                f.measure(o,None,0.,pair)
                self.assertEqual(depth.call_args.kwargs['annular'],i in (2,3))
                self.assertEqual(gain.called,i in (1,3))
                self.assertAlmostEqual(f.confidence,.75)

    def test_contrasts(self):
        data = [dict(arm=a,task='moving',shape='sphere',seed=1,path='loop',success=int(i in (1,3)))
                for i,a in enumerate(ARMS)]
        result = contrasts(data,'moving','success')
        self.assertEqual(result['attention']['pp'],100.)
        self.assertEqual(result['stereo']['pp'],0.)
        self.assertEqual(result['interaction']['pp'],0.)
