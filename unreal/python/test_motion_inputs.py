import unittest
import tempfile
from pathlib import Path

import numpy as np
import torch

from autonomous.face_speed import FaceSpeed,load_speed,rollout
from autonomous.motion_inputs import extract
from autonomous.motion_study import folds,predict,compact
from autonomous.motion_screen import columns,ridge
from autonomous.paint import RADIUS
from autonomous.policy import DT


class MotionInputs(unittest.TestCase):
    def test_future_and_labels_cannot_change_snapshot(self):
        e = dict(timing=torch.zeros(24,35),sensors=torch.zeros(24,15),
                 motion=torch.zeros(24,2,7),sight=torch.zeros(24,4))
        e['timing'][:,3] = 2.
        e['timing'][12,3] = 1.5
        tick,x = extract(e)
        self.assertEqual(tick,12)
        self.assertEqual({k:len(v) for k,v in columns().items()},{k:len(v) for k,v in x.items()})
        self.assertEqual(sum(map(len,x.values())),169)
        names = compact(dict(inputs=columns()))
        self.assertEqual(names[5:],['sigma','closing_residual','phase_x','yaw','gyro_z'])
        for v in e.values():
            v[13:] = 99.
        e.update(seed=9,error_deg=41.,terminal='miss',reward=torch.zeros(24))
        self.assertEqual(extract(e)[1],x)

    def test_no_matching_starts_across_folds(self):
        rows = [dict(seed=i+k*(61<<22),period=i%7) for i in range(30) for k in range(3)]
        for split in ('start','period'):
            parts = list(folds(rows,split))
            np.testing.assert_array_equal(sum(test.astype(int) for _,test in parts),np.ones(len(rows)))
            for train,test in parts:
                for key in ['seed']+(['period'] if split=='period' else []):
                    values = np.array([r[key] for r in rows])%(61<<22)
                    self.assertFalse(set(values[train])&set(values[test]))

    def test_test_labels_not_used_in_own_fold(self):
        rows = [dict(seed=i,period=i) for i in range(15)]
        parts = list(folds(rows,'start'))
        x,y,w = torch.rand(15,5),torch.rand(15,3),torch.ones(15)
        first = parts[0][1]
        p = predict(x,y,w,parts,(8,),steps=3)
        y[first] = 1.-y[first]
        q = predict(x,y,w,parts,(8,),steps=3)
        torch.testing.assert_close(p[first],q[first])

    def test_wide_speed_requires_matching_checkpoint(self):
        model = FaceSpeed(wide=True)
        self.assertEqual(sum(p.numel() for p in model.parameters()),19425)
        rollout(model,32,True,True).backward()
        self.assertTrue(all(p.grad.isfinite().all() for p in model.parameters()))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'wide.pt'
            torch.save(dict(weights=model.state_dict(),wide=True,rapid=True,swept=True,
                            dt=DT,radius=RADIUS),path)
            with self.assertRaisesRegex(ValueError,'width'):
                load_speed(path,swept=True,rapid=True)
            load_speed(path,swept=True,rapid=True,wide=True)

    def test_individual_rankings_are_independent(self):
        x = torch.rand(3,30,6,dtype=torch.float64)
        y = torch.rand(30,3,dtype=x.dtype)
        w = torch.ones(30,dtype=x.dtype)
        train = torch.arange(30)<20
        result = ridge(x,y,w,train,.25)
        y[~train] = 1.-y[~train]
        for i in range(3):
            torch.testing.assert_close(ridge(x[i:i+1],y,w,train,.25)[0],result[i])
