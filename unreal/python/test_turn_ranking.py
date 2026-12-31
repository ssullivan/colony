import unittest
import numpy as np
import torch

from autonomous.turn_ranking import Ranker, early_choice, folds


class TestTurnRanking(unittest.TestCase):
    def test_whole_swims_are_held_out_exactly_once(self):
        family = np.repeat(np.arange(13), 3)
        masks = list(folds(family))
        for mask in masks:
            self.assertFalse(set(family[mask]).intersection(family[~mask]))
        np.testing.assert_array_equal(np.sum(masks, axis=0), np.ones(len(family)))

    def test_refined_held_out_scores_cannot_change_timing(self):
        initial = np.tile([24., 23., 25., 29., 30., 31.], (5, 1))
        seconds = np.tile(1.+np.arange(6)*.6, (5, 1))
        hit = np.ones_like(initial, dtype=bool)
        held = np.array([False, False, False, True, True])
        choice = early_choice(initial, hit, seconds, held)
        np.testing.assert_array_equal(choice, [0, 0])
        seconds[held] = np.nan
        hit[held, 0] = False
        np.testing.assert_array_equal(early_choice(initial, hit, seconds, held), choice)

    def test_each_architecture_scores_six_windows_per_swim(self):
        for kind in ('linear', 'mlp', 'gru'):
            model = Ranker(45, kind)
            inputs = torch.randn(3, 6, 45)
            out = model(inputs)
            self.assertEqual(out.shape, (3, 6))
            torch.testing.assert_close(out[:1], model(inputs[:1]))
