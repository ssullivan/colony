import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from actuation_study import spin_token
from autonomous.adaptation import Arc, Correction, TIME, facing
from autonomous.spin_report import decision, paired, recovery, size_panel
from autonomous.spin_trial import panel
from autonomous.timing import Arrival
from autonomous.train_adapter import fit, validate
from rotation_panel import check_motion


class RotationTests(unittest.TestCase):
    def setUp(self):
        self.clock = Arrival(stabilized=True)
        self.clock.sha256 = 'fixture'

    def test_schedule(self):
        self.assertEqual(spin_token(None), 0)
        self.assertEqual(spin_token([6, 4, 2.5]), (60 << 8) | (40 << 16) | (25 << 24))
        for period in [0, -2, 1.02, 26]:
            with self.assertRaises(ValueError):
                spin_token([period, 4, 2.5])
        times = np.arange(1, 101) * .05
        for schedule in [None, [6, 4, 2.5]]:
            phase = times * np.pi / 3
            if schedule:
                phase += np.maximum(0., times-2.5) * np.pi / 6
            a = np.deg2rad(15)
            normals = np.stack([-np.cos(phase), -np.cos(a)*np.sin(phase), np.sin(a)*np.sin(phase)], 1)
            check_motion(0, 'spinTilt', 0, np.tile([700, 80, 505], (100, 1)), normals, schedule)

    def test_partition(self):
        with TemporaryDirectory() as tmp:
            for i, split in enumerate(('train', 'dev', 'final')):
                tasks = panel(42, split, 8, ['fixed', 'moving'], ['change'], Path(tmp))
                from autonomous.sequences import family
                self.assertEqual(len({family(t['seed']) for t in tasks}), 32)
                self.assertTrue(all(family(t['seed']) % 3 == i for t in tasks))
            with self.assertRaises(ValueError):
                panel(1, 'train', 1, ['fixed'], ['transfer'], Path(tmp))

    def test_causality_and_forgetting(self):
        c = Correction(self.clock, True)
        curve = np.cos(TIME - .95).astype('f')
        self.assertIsNone(facing([0, 0, 1], .2))
        for i in range(10):
            np.testing.assert_array_equal(c.step(curve, [.3, 0, 1], 1), curve)
        self.assertFalse(c.errors)
        for x in np.linspace(.32, .02, 12):
            changed = c.step(curve, [x, 0, 1], 1)
        self.assertEqual(c.errors[0][0], 10)
        self.assertFalse(np.array_equal(changed, curve))
        for _ in range(65):
            restored = c.step(curve, [0, 0, 0], 1)
        np.testing.assert_array_equal(restored, curve)
        self.assertFalse(Correction(self.clock, True).pending)

    def test_restart_and_parent(self):
        swim = []
        for phase in np.arange(0, 6, .1):
            curve = np.cos(phase + TIME)
            for k in (2, 4, 8):
                swim.append((curve, k, np.cos(phase + TIME[k] + .1)))
        weights = fit([swim])
        metrics = validate([swim], weights)
        self.assertLess(metrics['saved_mae'], metrics['frozen_mae'])
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'a.json'
            path.write_text(json.dumps(dict(schema=1, parent='fixture', split='train', weights=weights.tolist())))
            a, b = [Correction(self.clock, False, path) for _ in range(2)]
            args = (curve, [.1, 0, 1], 1)
            np.testing.assert_array_equal(a.step(*args), b.step(*args))
            self.clock.sha256 = 'other'
            with self.assertRaises(ValueError):
                Correction(self.clock, False, path)

    def test_partial_arc_crosses_center_then_disappears(self):
        arc = Arc()
        for i in range(12):
            pred = arc.update(i, np.cos((i-6)*.08))
        np.testing.assert_allclose(pred[0], np.cos(.4+1.6*TIME), atol=1e-6)
        self.assertIsNone(arc.update(71, None))
        self.assertIsNone(arc.update(72, .94))

    def test_no_recovery_and_matching(self):
        rec = recovery(np.ones(100), np.zeros(120), 2.5)
        self.assertTrue(rec['no_sighting'])
        self.assertIsNone(rec['from_change'])
        rows = [dict(family=i, arm=name, hit=int(i==1 and name=='new'))
                for i in range(2) for name in ('old','new')]
        self.assertEqual(paired(rows, 'old','new')['difference'], .5)
        with self.assertRaises(ValueError):
            paired(rows[:-1], 'old','new')

    def test_tiny_or_tied_pilot_cannot_approve_release(self):
        control = {'saved': dict(p95_ms=25)}
        self.assertTrue(decision({}, control, 'final')['saved'])
        self.assertFalse(size_panel({}, 'saved'))
        panel = {'fixed/unfamiliar': {'saved-frozen':dict(n=24, disagreement=0.)}}
        for period in [2,4,10]:
            panel['fixed/'+str(period)] = {'saved':dict(n=8)}
        n = size_panel(panel, 'saved')['fixed/unfamiliar']['repeats_per_period']
        self.assertGreater(n, 0)
        self.assertEqual(n % 8, 0)


if __name__ == '__main__':
    unittest.main()
