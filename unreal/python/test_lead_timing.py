import unittest
import numpy as np
import torch
from lead_timing import Window,Lead,encounter
from audit_lead import sample,decisions


class LeadTests(unittest.TestCase):
    def test_kinematics(self):
        w = Window()
        for i in range(41):
            t = i*.05
            p = dict(position=[6.8,t*t,0],velocity=[0,2*t,0],age=0)
            z = w.push(p,np.array([t,0.,0.]))
        np.testing.assert_allclose(z[54:57],[0,2,0])
        np.testing.assert_allclose(z[75:81],[4.8,4,0,-1,4,0])
        self.assertEqual(tuple(Lead()(torch.from_numpy(z)[None]).shape),(1,10,3))
        self.assertIsNone(w.push({},np.zeros(3)))
        self.assertEqual(len(w.rows),0)

    def test_crossing(self):
        d = torch.tensor([[[-1.,0.,0.],[3.,0.,0.],[3.,0.,0.]]])
        _,phase = encounter(d,.5,False)
        torch.testing.assert_close(phase,torch.tensor([[.25,0.,0.]]))
        np.testing.assert_allclose(sample(d[0].numpy(),.25),np.zeros(3))

    def test_rim(self):
        d = torch.tensor([[[0.,.68,0.],[0.,.88,0.]]])
        _,phase = encounter(d,1.,True)
        self.assertAlmostEqual(float(phase[0,0]),.5,places=5)
        self.assertEqual(float(phase[0,1]),0.)

    def test_aim_audit(self):
        truth = np.zeros((21,2,3))
        truth[:,1,0] = np.arange(21)
        rows = []
        for i in range(20):
            p = dict(position=[i,0,0],velocity=[20,0,0],age=0,observation=[i,0,0],
                     contact_tick=5,planned_target=[i+5,0,0],planned_fish=[0,0,0],goal=[i+5,0,0])
            rows.append(dict(prediction=p,viewpoint=dict(body=[0,0,0])))
        scores = list(decisions(rows,truth,Lead()))
        self.assertEqual(len(scores),6)
        self.assertEqual(scores[-1]['forecast'],0.)
        self.assertEqual(scores[-1]['adjusted'],0.)
        self.assertEqual(scores[-1]['hold'],5.)
