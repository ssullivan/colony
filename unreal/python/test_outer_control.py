import math
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import numpy as np
import torch
from autonomous.outer_split import schedule,validate,BANDS,AXES
from autonomous.outer_trial import select
from autonomous.outer_memory import AngularTrack,normal_at
from autonomous.outer_control import PaintMask,opportunity,project
from autonomous.outer_expand import periods
from autonomous.outer_review import required,review
from autonomous.outer_audit import gaze_possible
from autonomous.outer_report import summarize
from autonomous.general_control import PhaseMemory
from autonomous.policy import DT


def normal(t,period,sign=1):
    a=t*math.tau/period
    return np.array([-math.cos(a),sign*math.sin(a),0.])


class OuterTests(unittest.TestCase):
    def test_masked_pairs_cluster_and_include_untriggered(self):
        rows=[]
        for mask in (8,10,12):
            for arm in ('reference','adaptive'):
                rows.append(dict(arm=arm,mask=mask,family=1,mode='varSpinD',period='11.5',
                                 hit=int(arm=='adaptive' and mask==8),timeout=0,overrides=0,
                                 usable=0,masked_ticks=0,unreachable=0,contact_deg=30.,
                                 age_s=None,bias_ms=0,turn_fraction=0,window_error_ms=0,
                                 **{'mae_1.0s':.1}))
        block=summarize(rows)['adaptive']
        self.assertEqual(block['paired']['families'],1)
        self.assertAlmostEqual(block['paired']['difference'],1/3)
        self.assertEqual((block['masked'],block['never'],block['n']),(0,3,3))
        with self.assertRaises(ValueError):
            summarize(rows[:-1])

    def test_gaze_requires_front_and_room_for_disk(self):
        pose=np.array([0,0,0,0,1])
        pos=np.array([0,0,0,212,35,0])
        front=np.array([-1,0,0])
        self.assertTrue(gaze_possible(pose,pos,front,128))
        self.assertFalse(gaze_possible(pose,pos,-front,128))
        self.assertFalse(gaze_possible(pose,pos*.2,front,128))

    def test_disagreement_sizing(self):
        self.assertEqual(required(dict(families=8,discordance=3/8)),552)
        self.assertEqual(required(dict(families=8,discordance=5/8)),680)

    def test_review_rejects_inconclusive_assigned_masks_and_mixed_panels(self):
        def panel(name):
            return dict(design=dict(panel=name,manifest='locked',masks=[0],paths='all',arms={}),
                        stats={},replayed=True,control={'adaptive':dict(p95_ms=20.)})
        reports=[panel(p) for p in ('dev','dev','confirm','confirm','stress','regression')]
        fast,slow,confirm,masked,_,reg=reports
        result=dict(paired=dict(families=8,discordance=.5,ci95=[0,.5],difference=.25,
                                degenerate=False),timeouts=0,overrides=0,full_mask=2)
        block=dict(reference=result,adaptive=result,fast=result)
        for pilot,key in ((fast,'fast/moving'),(slow,'slow/moving')):
            pilot['stats'][key]=confirm['stats'][key]=block
        masked['design'].update(masks=[8,10,12],group='slow')
        masked['stats']['long_mask']=block
        for i in range(4):
            reg['stats'][f'band/{i}']=block
        decision=review(*reports)
        self.assertFalse(decision['criteria_met'])
        self.assertIn('Long-gap benefit not demonstrated',decision['issues'])
        slow['design']['manifest']='different'
        with self.assertRaises(ValueError):
            review(*reports)

    def test_short_arcs_both_directions(self):
        for period in (1.2,1.4,1.8):
            for sign in (-1,1):
                track=AngularTrack()
                original=PhaseMemory()
                for j in range(4):
                    view=normal((j-1)*DT,period,sign)
                    forecast=track.advance(view)
                    self.assertIsNone(original.advance(view))
                self.assertIsNotNone(forecast)
                self.assertAlmostEqual(track.rate,math.tau/period)
                np.testing.assert_allclose(normal_at(track,.3),normal(2*DT+.3,period,sign),atol=1e-7)

    def test_rate_is_ambiguous_with_one_frame(self):
        m=AngularTrack()
        self.assertIsNone(m.advance(np.array([-1.,0,0])))
        self.assertIsNone(m.advance(None))
        self.assertIsNone(m.advance(np.full(3,np.nan)))
        self.assertEqual(m.confidence,0)

    def test_dropped_frames_restart_change_and_uncertainty(self):
        m=AngularTrack()
        for i in range(30):
            m.advance(None if i%6==2 else normal((i-15)*DT,12.5))
        self.assertAlmostEqual(m.rate,math.tau/12.5)
        first=m.sigma()
        for _ in range(180):
            m.advance(None)
        self.assertGreater(m.sigma(),first)
        self.assertGreater(m.confidence,0)
        for i in range(11):
            m.advance(normal((i-5)*DT,4.0))
        self.assertAlmostEqual(m.rate,math.tau/4.)
        self.assertIsNone(AngularTrack().rate)

    def test_isolated_outlier(self):
        m=AngularTrack()
        for i in range(10):
            m.advance(normal((i-5)*DT,4.0))
        prior=m.rate
        m.advance(normal(-.3,4.0))
        self.assertAlmostEqual(m.rate,prior)
        m.advance(normal(6*DT,4.0))
        self.assertAlmostEqual(m.rate,prior)

    def test_mask_advances_when_outline_lost(self):
        m=PaintMask(1)
        v=normal(.1,5.)
        for _ in range(12):
            self.assertIs(m.apply(v),v)
        for i in range(20):
            self.assertIsNone(m.apply(v if i%2 else None))
            self.assertTrue(m.active)
        self.assertIs(m.apply(v),v)
        self.assertFalse(m.active)

    def test_window_and_lag(self):
        m=AngularTrack()
        for i in range(4):
            m.advance(normal((i-3)*DT,1.8))
        target,width=opportunity(m,np.array([-1.,0,0]),1.65)
        self.assertAlmostEqual(target,1.8)
        self.assertAlmostEqual(width,1.8/14)
        _,n,lag,_,_=project(.5,1.,.5,2,0.,0.,0.,None)
        self.assertAlmostEqual(lag,.28)
        self.assertAlmostEqual(np.linalg.norm(n),1.)
        self.assertLess(project(.5,1.,.5,2,0.,0.,0.,None)[0],
                        project(.5,1.,.5,0,0.,0.,0.,None)[0])

    def test_balanced_manifests_and_exclusions(self):
        with TemporaryDirectory() as tmp:
            panels=schedule(514,8,Path(tmp))
        validate(panels,8)
        for panel in panels.values():
            for i in range(0,len(panel),4):
                self.assertEqual(sorted(t['mode'] for t in panel[i:i+4]),sorted(AXES))
        selected=select(dict(panels=panels),'confirm','slow','balanced',0,[0,8,12])
        self.assertEqual(len(selected),24)
        with self.assertRaises(ValueError):
            select(dict(panels=panels),'confirm','slow','balanced',0,[1,1])
        panels['confirm'][0]['spin']=[1.5,1.5,2.5]
        with self.assertRaises(ValueError):
            validate(panels,8)

    def test_wide_training_does_not_touch_stress(self):
        torch.manual_seed(17)
        values=periods(10000)
        self.assertGreaterEqual(float(values.min()),1.5)
        self.assertLessEqual(float(values.max()),12.5)
        for lo,hi in BANDS['stress']:
            bins=(values*10).round()
            self.assertFalse(bool(((bins>=lo)&(bins<=hi)).any()))


if __name__=='__main__':
    unittest.main()
