from types import SimpleNamespace
import unittest
from unittest.mock import patch
import numpy as np
import torch
from binocular import Rig
from passage import Passage
from reacquire import Recognition
from score_reacquire import trial


class TestReacquire(unittest.TestCase):
    def test_no_track_and_stale_memory(self):
        rec = Recognition()
        o = SimpleNamespace(tick=0,R=np.eye(3),x=np.zeros(3))
        self.assertIsNone(rec.predict(o))
        rec.anchor = np.array([6.8,1.,0.])
        rec.velocity = -1.
        rec.last = 0
        o.tick = 80
        o.x[0] = 2.
        np.testing.assert_allclose(rec.predict(o)[0],4.68)
        self.assertGreater(rec.predict(o)[1],-.61)
        o.tick = 121
        self.assertIsNone(rec.predict(o))
        self.assertIsNone(Recognition().anchor)

    def test_return_requires_two_recent_sightings(self):
        o = SimpleNamespace(tick=4,R=np.eye(3),x=np.zeros(3),rig=Rig(),speed=0.,
                            observed=np.array([127.5,127.5]),
                            sightings=[(i,np.zeros(2),0.) for i in range(3)])
        im = torch.zeros(2,256,256)
        rec = Recognition()
        rec.step(o,im,(0.,0.))
        self.assertIsNotNone(rec.anchor)
        o.observed = None
        o.x[0] = 2.
        o.tick = 80
        with patch("reacquire.candidates",return_value=[]):
            rec.step(o,im,(0.,0.))
            self.assertIsNone(rec.confirmed)
            self.assertIsNone(rec.bearing)
        with patch("reacquire.candidates",return_value=[(np.array([127.5,127.5]),14.,8.)]):
            for o.tick in [81,86]:
                rec.step(o,im,(0.,0.))
                self.assertIsNone(rec.confirmed)
            o.tick = 87
            rec.step(o,im,(0.,0.))
            self.assertEqual(rec.returns,1)
            self.assertIsNotNone(rec.bearing)
            self.assertIsNone(rec.aim)

    def test_jump_rejected(self):
        rec = Recognition()
        self.assertFalse(rec.confirm(1,np.array([1.,0,0])))
        self.assertFalse(rec.confirm(2,np.array([0,1.,0])))

    def test_map_reset_has_thrust(self):
        self.assertEqual(Passage(None).thrust,0.)

    def test_scorer_requires_real_return(self):
        rows = [dict(ack=i,pose=[0,0],observed=[127.5,127.5],confirmed=None,control_ms=10.)
                for i in range(65)]
        truth = {i:(512 if 10<=i<50 else 0,0.,0.) for i in range(65)}
        data = dict(seed=1,diagnostic=rows,arrival=False,contacts=0)
        self.assertIsNone(trial(data,truth)["end"])
        for i in [51,53]:
            rows[i]["confirmed"] = [127.5,127.5]
        self.assertEqual(trial(data,truth)["delay"],3)
