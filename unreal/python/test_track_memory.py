import unittest
import numpy as np
import torch
from types import SimpleNamespace
from track_memory import MotionMemory,Memory,observation,MAX_GAP
from audit_track_memory import Kalman,gaps
from open_water import memory_cases
from report_track_memory import capture_stats


class MemoryTests(unittest.TestCase):
    def setUp(self):
        self.p = dict(observation=[6.8,.2,.1],confidence=.65)

    def test_inputs(self):
        np.testing.assert_array_equal(observation(self.p),observation(dict(self.p,distance=0,seed=111,shape=193)))
        np.testing.assert_array_equal(observation(dict(position=[7,1,1],goal=[7,1,1],age=.2)),np.zeros(5))

    def test_causal(self):
        net = MotionMemory()
        x = torch.randn(2,20,5)
        base = net(x)[0]
        x[:,10:] *= 8
        torch.testing.assert_close(base[:,:10],net(x)[0][:,:10])

    def test_reload_gate(self):
        from io import BytesIO
        from track_memory import load
        for meta in ({},{'gap_only':True}):
            buf = BytesIO()
            torch.save(dict(weights=MotionMemory().state_dict(),meta=meta),buf)
            buf.seek(0)
            self.assertEqual(load(buf)[0].gap_only,meta.get('gap_only',False))

    def test_gap_only_reacquisition(self):
        from unittest.mock import patch
        from physical_intercept import ContactNet,ContactPlanner
        from report_track_memory import audit_gate
        net = MotionMemory()
        for param in net.parameters():
            param.data.zero_()
        net.read[-1].bias.data[-1] = -4.
        planner = ContactPlanner(ContactNet().eval())
        gated = ContactPlanner(planner.net)
        gated.memory = Memory(net.eval(),gap_only=True)
        odom = SimpleNamespace(x=np.zeros(3),R=np.eye(3))
        def controller(visible):
            point = np.array(self.p['observation'])
            pred = dict(goal=point.tolist(),position=point.tolist(),velocity=[0.,0.,0.],
                        confidence=.65,age=0. if visible else .1,variance=[.1]*3)
            if visible:
                pred.update(self.p)
            return SimpleNamespace(meta=pred,goal=point.copy(),objective='pursuit',radius=.2,ring=False)
        with patch('world.joint_rollout',return_value=np.zeros((2,50,3))):
            for visible in [True]*9+[False,False,True]:
                a,b = controller(visible),controller(visible)
                planner.apply(a,odom,None)
                gated.apply(b,odom,None)
                audit_gate([dict(prediction=b.meta)])
                if visible:
                    self.assertEqual(gated.memory.weight,0.)
                    self.assertEqual(gated.memory.gaze(odom,[2.,3.]),[2.,3.])
                    np.testing.assert_array_equal(a.goal,b.goal)
                    for k in a.meta:
                        self.assertEqual(a.meta[k],b.meta[k])
                else:
                    self.assertGreater(b.meta['memory_blend'],0.)
        self.assertIn('contact_tick',b.meta)
        self.assertEqual(gated.memory.count,10)
        with self.assertRaises(ValueError):
            audit_gate([dict(prediction=dict(self.p,memory_weight=.1))])

    def test_expiry(self):
        tracker = Memory(MotionMemory())
        for _ in range(8):
            tracker.update(dict(self.p))
        for i in range(MAX_GAP):
            p = {}
            tracker.update(p)
            self.assertNotIn('observation',p)
            self.assertEqual(p['memory_gap'],i+1)
        tracker.update({})
        self.assertIsNone(tracker.hidden)
        self.assertIsNone(tracker.est)
        self.assertEqual(tracker.weight,0.)
        tracker.update(dict(self.p))
        self.assertEqual(tracker.count,1)
        self.assertEqual(tracker.gap,0)

    def test_gaze(self):
        m = Memory(MotionMemory())
        m.weight,m.gap,m.est = 1.,3,np.tile([1.,6.,8.],(11,1))
        o = SimpleNamespace(x=np.zeros(3),v=np.zeros(3),R=np.eye(3),mount=np.zeros(3),rig=SimpleNamespace(baseline=.06))
        np.testing.assert_allclose(m.gaze(o,[30.,21.]),[32.,22.])
        m.reset()
        self.assertEqual(m.gaze(o,[0.,0.]),[0.,0.])

    def test_kalman(self):
        f = Kalman()
        self.assertIsNone(f.step(None))
        for i in range(40):
            f.step([7.,i*.05,0.])
        before = f.P[0,0]
        for _ in range(5):
            loc = f.step(None)
        self.assertAlmostEqual(loc[1],2.2,delta=.05)
        self.assertGreater(f.P[0,0],before)
        prior = f.P[0,0]
        f.step([7.,2.25,0.])
        self.assertLess(f.P[0,0],prior)

    def test_forecast_cutoff(self):
        rows = [dict(prediction=dict(self.p,target_knots=[[6.8,.2,.1]]*10),
                     viewpoint=dict(body=[0.,0.,0.])) for _ in range(15)]
        truth = np.zeros((16,2,3))
        truth[:,1] = self.p['observation']
        scores = []
        list(gaps(rows,truth,Memory(MotionMemory()),Kalman(),Kalman(),scores))
        self.assertEqual([h for h,_ in scores],[10])
        np.testing.assert_allclose(scores[0][1][:2],0.,atol=1.e-6)

    def test_recovery(self):
        seq = [dict(prediction=dict(self.p) if i in (0,9,15) else {}) for i in range(38)]
        result = capture_stats(seq)
        self.assertEqual((result['gaps'],result['recovered']),(2,2))

    def test_focus_cases(self):
        cases = memory_cases(4909,2,4)
        self.assertEqual(len(set(s for s,_,_ in cases)),28)
        self.assertEqual(sum(p=='accelerate' for _,p,_ in cases),8)
        self.assertEqual(sum(p=='loop' and not shape for _,p,shape in cases),6)
