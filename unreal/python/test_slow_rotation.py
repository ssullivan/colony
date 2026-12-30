import math
from pathlib import Path
import tempfile
import unittest
import numpy as np
import torch
from autonomous.outer_control import PaintMask
from autonomous.outer_split import schedule,validate
from autonomous.outer_memory import AngularTrack
from autonomous.outer_trial import select
from autonomous.slow_bounds import travel,interval
from autonomous.slow_control import choose,intercept
from autonomous.slow_memory import DriftTrack
from autonomous.slow_pursuit import CenterTrack
from autonomous.slow_review import summarize
from autonomous.slow_audit import straight_probes


def arc(sign=1,model=AngularTrack):
    m=model()
    for tick in range(24):
        theta=(tick-24)*.05*.5-.25
        m.advance(np.array([-math.cos(theta),sign*math.sin(theta),0.]))
    return m


class SlowTests(unittest.TestCase):
    def test_swept_geometry(self):
        frames=np.array([0.,0.,0.,0.,1.])
        pos=np.tile([0.,0.,0.,1.,0.,0.],(40,1))
        marks=np.tile([-1.,0.,0.],(40,1))
        self.assertGreater(straight_probes(frames,pos,marks,.2,.6)[1],0)
        self.assertEqual(straight_probes(frames,pos,-marks,.2,.6)[1],0)
        pos[:,4]=1.
        self.assertEqual(straight_probes(frames,pos,marks,.2,.6)[0],0)

    def test_counter_pair_scoring_counts_lost_hits(self):
        rows=[]
        for family in (1,2):
            for arm in ('counter','adaptive'):
                hit=arm=='adaptive' or family==1
                rows.append(dict(family=family,arm=arm,mode='varSpinD',period='12',mask=0,
                                 hit=int(hit),arrival_s=7. if arm=='counter' else 8.,
                                 timeout=0,overrides=0,masked_ticks=0,window_error_ms=0))
        result=summarize(rows,'counter')
        self.assertEqual(result['paired']['difference'],-.5)
        self.assertEqual(result['common_hits'],1)
        self.assertEqual(result['saved_seconds_common'],1.)

    def test_braking_and_deadline(self):
        self.assertAlmostEqual(travel(1.,1.,.2,1.),1.,places=4)
        self.assertLess(travel(1.,.9,.2,1.45),travel(1.,.2,.2,1.45))
        lo,hi=interval(2.,.4,.2,.25,.5)
        self.assertGreater(lo,hi)

    def test_window_selection(self):
        m=arc()
        normal=lambda t:np.array([-1.,0.,0.])
        self.assertIsNone(choose(m,2.,1.,normal))
        t,robust=choose(m,.2,9.,normal)
        self.assertTrue(robust)
        self.assertAlmostEqual(t,.55,places=4)
        t,robust=choose(m,2.,4.,normal)
        self.assertFalse(robust)
        self.assertTrue(2<=t<=4)

    def test_counter_direction_and_limits(self):
        for sign in (-1,1):
            m=arc(sign)
            self.assertIsNone(intercept(m,1.,1.,10.))
            m.phase=np.array([math.cos(-2.),math.sin(-2.)])
            t,a,d=intercept(m,1.,.6,8.)
            self.assertLess(t,4.)
            self.assertAlmostEqual(-2.+(t+.05)*m.rate,-a)
            self.assertGreater(d,1.)
            self.assertLess(-m.axis[0]*sign,0.)
            self.assertIsNone(intercept(m,1.,.6,1.))
            m.confidence=.1
            self.assertIsNone(intercept(m,1.,.6,8.))

    def test_mask_isolation(self):
        for channel in ('paint','outline','image'):
            mask=PaintMask(1,channel)
            normal=np.array([-1.,0.,0.])
            for _ in range(12):
                self.assertIs(mask.apply(normal),normal)
            for _ in range(20):
                self.assertIs(mask.apply(normal),normal if channel=='outline' else None)
                self.assertTrue(mask.active)
            self.assertIs(mask.apply(normal),normal)
            self.assertFalse(mask.active)

    def test_center_loss_and_recovery(self):
        state=CenterTrack()
        inputs=(np.zeros(3),np.zeros(3),np.eye(3))
        state.observe(np.array([2.,.3,0.]),*inputs)
        for _ in range(8):
            state.observe(None,*inputs)
        self.assertTrue(state.active)
        self.assertGreater(state.steer(torch.zeros(2))[1],0)
        for _ in range(40):
            state.observe(None,*inputs)
        self.assertFalse(state.active)
        state.observe(np.array([1.,-.4,0.]),*inputs)
        self.assertIsNotNone(state.recovered)
        self.assertEqual(state.age,0.)

    def test_drift_and_reset(self):
        m=arc(model=DriftTrack)
        self.assertAlmostEqual(sum(w for w,d in m.hypotheses(8.)),1.)
        self.assertGreater(m.sigma(8.),arc().sigma(8.))
        for _ in range(160):
            m.advance(None)
        self.assertIsNone(m.advance(np.array([-1.,0.,0.])))
        self.assertIsNone(DriftTrack().rate)

    def test_fresh_early_starts(self):
        with tempfile.TemporaryDirectory() as folder:
            panels=schedule(718211,8,Path(folder),slow=True)
        validate(panels,8)
        tasks=select(dict(panels=panels),'early','slow','balanced',0,[8,12],'image')
        self.assertEqual(len(tasks),16)
        self.assertTrue(all(t['mask_channel']=='image' for t in tasks))
        self.assertTrue(all((t['seed']>>16)%32 in (1,2,30,31) for t in tasks))


if __name__=='__main__':
    unittest.main()
