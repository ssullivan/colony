import math
import csv
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from autonomous.launch_error import compare, correction, fit, observation, run


class LaunchErrorTests(unittest.TestCase):
    def test_replay_never_transfers_a_score_after_a_changed_command(self):
        from autonomous import changed_swims as study
        episodes = [dict(task=dict(seed=i,lesson='cube',spin=[8.9]),arm='rim',
                         applied=[0]*20,terminal='paint') for i in (1,2)]
        with tempfile.TemporaryDirectory() as root, patch.object(study,'recordings',return_value=episodes), \
                patch.object(study,'verify',return_value={1:0}):
            out = Path(root)/'starts.csv'
            study.compare(Path(root),'rim','follow',out)
            with out.open() as f:
                changed,exact = csv.DictReader(f)
            self.assertEqual(changed['first_change'],'0')
            self.assertEqual(changed['replay_terminal'],'')
            self.assertEqual(exact['exact_ticks'],'20')
            self.assertEqual(exact['replay_terminal'],'paint')

    def test_partial_rerun_rejects_unknown_seeds(self):
        from autonomous.solid_trial import trial
        with self.assertRaisesRegex(ValueError,'selected seed'):
            trial(None,517043,[8.9],7,balanced=True,only_seeds=[0])

    def test_next_turn_proposal_is_unwrapped(self):
        z = dict(phase_time=1.2,window_s=.8+math.tau/.7,rate=.7,side=.1,sigma=.2)
        self.assertAlmostEqual(observation(z)[0],.28)
        z['window_s'] = None
        self.assertIsNone(observation(z))

    def test_rejects_early_or_unsupported_rotation(self):
        for x in [None,(-.4,.5),(.6,1.2),(1.4,.8)]:
            self.assertEqual(correction(x), (0.,0.))
        self.assertEqual(correction((.4,.7),lambda x:.2),(0.,0.))
        self.assertEqual(correction((.7,.7),lambda x:.5),(.18,.22))
        self.assertEqual(correction((.7,.7),extended=True),(.225,.22))

    def test_constant_error_calibration_is_in_radians(self):
        weights = fit([(i,8.,'cube',[i*.1,.7,.2,.3,1.],30.) for i in range(4)])
        np.testing.assert_allclose(weights,[math.pi/6,0.,0.,0.,0.,0.],atol=1e-10)

    def test_no_overlap_even_across_different_shapes(self):
        for seed,period in [(42+(61<<22),8.),(5,7.)]:
            with patch('autonomous.launch_error.examples',side_effect=[[(42,7.)],[(seed,period)]]):
                with self.assertRaisesRegex(ValueError,'Hold out'):
                    run([],[],None,None)

    def test_comparison_omits_held_period_and_related_starts(self):
        data = [(seed,p,'cube',[.2,.7,.2,.3,1.],angle) for seed,p,angle in
                [(1,8.,30.),(1+(61<<22),9.,35.),(2,9.,5.),(3,8.,40.)]]
        row = next(compare(data))
        self.assertEqual(row['train_count'],1)
        for model in ('mean','linear','radial'):
            self.assertAlmostEqual(row[model+'_deg'],5.)
