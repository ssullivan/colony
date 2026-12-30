"""Checks for whole-block separation, label masking and causal terminal steering."""
from collections import Counter
from types import SimpleNamespace as NS
import unittest

import numpy as np
import torch

from contact_feedback import (FEATURES,VERSION,FeedbackAim,aim_delta,encode,
                              forward,infer,prepare)
from feedback_data import example_rows
from feedback_report import paired
from rotation_panel import BLOCK_MASK,MOVING,STEERING_ORDER,VARIED,check_motion,panel
from train_contact_feedback import Predictor,block_folds,objective,pack,score_examples


def sample():
    return dict(tick=0,ring=False,eta=1.25,position=[1.,.1,0.],forward=[1.,0.,0.],
                velocity=[1.,0.,0.],goal=[3.,0.,0.],center=[3.,.5,0.],
                future=[3.,.1,0.],entry=[-1.,0.,0.],center_age=.05,
                mark=[-1.,0.,0.],omega=[0.,0.,0.],sigma=.08,radius=.4,
                axis_step=[0.,0.,0.],aim_step=[0.,0.,0.],future_step=[0.,-.05,0.],
                turn=1.3,limit=1.45,speed=1.1,side=.02,delay=0.,flow=.02,phase='launch')


def model():
    torch.manual_seed(14)
    nets = [[p.detach().numpy().tolist() for p in Predictor().parameters()] for _ in range(3)]
    return dict(version=VERSION,features=FEATURES,networks=nets)


class Steering(unittest.TestCase):
    def test_new_motion_and_exclusion(self):
        data = list(panel('steering',220131,8,set()))
        self.assertEqual(len(data),32)
        self.assertEqual(Counter(x[1] for x in data),dict.fromkeys(MOVING,8))
        self.assertEqual({s&2 for s,*_ in data},{0,2})
        for start in range(0,len(data),4):
            block = data[start:start+4]
            self.assertEqual(tuple(t[3] for t in block),VARIED if start%8 else MOVING)
            self.assertEqual(len({t[0]&BLOCK_MASK for t in block}),1)
        other = list(panel('steering',220131,8,{data[0][0]+(1<<22)}))
        self.assertNotIn(data[0][0]&BLOCK_MASK,{v[0]&BLOCK_MASK for v in other})

    def test_motion_verifier(self):
        seed = (3<<8)|(1<<14)|4
        t = np.arange(1,81)*.05
        center = np.column_stack((0*t+700,0*t+80,505+75*np.sin(2*np.pi*t/6.)))
        phase = 2*np.pi*t/5.6
        mark = np.column_stack((0*t,np.cos(phase),np.sin(phase)))
        valid = check_motion(seed,'varSpinRingV',193,center,mark)
        self.assertAlmostEqual(valid['period_s'],5.6)
        self.assertAlmostEqual(valid['displacement_cm'],75.)
        with self.assertRaises(AssertionError):
            check_motion(seed,'varSpinRingH',193,center,mark)

    def test_steering_comparison_order(self):
        for order in STEERING_ORDER:
            self.assertEqual(sorted(order),list('CLN'))
        for i in range(4):
            orders = STEERING_ORDER[i::4]
            self.assertEqual(sum(o.index('C')<o.index('N') for o in orders),2)

    def test_first_touch_pairing(self):
        # Count every attempt, including timeouts. Restrict angle comparisons
        # to pairs with two physical touches.
        trials = []
        for seed,marks in enumerate(((0,1,1),(1,0,0),(0,1,0))):
            for arm,mark in zip('CNL',marks):
                timeout = arm=='C' and seed==2
                trials.append(dict(seed=seed,arm=arm,marked=mark,touched=int(not timeout),
                                   error_deg=None if timeout else (10 if mark else 40),
                                   path=MOVING[seed],translation_period_s=6.4))
        _,groups = paired(trials)
        all_cases = groups['all']
        self.assertEqual(all_cases['common_touches'],2)
        self.assertEqual((all_cases['gains'],all_cases['losses']),(2,1))
        self.assertEqual(all_cases['N']['paired_median_deg'],25)
        self.assertEqual(groups['torus']['C']['contacts'],0)
        self.assertEqual(groups['torus']['N']['marks'],1)
        with self.assertRaises(ValueError):
            paired(trials[:-1])
        with self.assertRaises(ValueError):
            paired(trials+[trials[0]])

    def test_group_split(self):
        rows = [dict(path=p,block=i) for i in range(16) for p in MOVING]
        folds = block_folds(rows)
        self.assertEqual(Counter(folds.values()),dict.fromkeys(range(4),4))
        with self.assertRaises(ValueError):
            block_folds(rows[1:])

    def test_timeout_masks_only_impact_tasks(self):
        t = torch.zeros((1,7),requires_grad=True)
        y = torch.ones_like(t)
        y[0,-1] = 0
        objective(t,y,torch.ones(1)).backward()
        self.assertEqual(float(t.grad[0,2:6].abs().sum()),0.)
        self.assertGreater(float(t.grad[0,:2].abs().sum()),0.)
        self.assertGreater(float(t.grad[0,6]),0.)

    def test_swim_weights(self):
        r = dict(x=[0.]*len(FEATURES),turn=[0,0],touched=False,commit=True)
        _,_,w = pack([dict(examples=[r]),dict(examples=[r]+[dict(r,commit=False)]*7)])
        self.assertAlmostEqual(float(w[:4].sum()),float(w[4:].sum()),places=5)

    def test_holdout_inference_matches_live(self):
        t = sample()
        m = model()
        x,anchor = encode(t,.25,.32)
        r = dict(x=x,anchor=anchor,scheduled=t['eta'])
        replay = score_examples(m,[dict(examples=[r])])[0]['prediction']
        p = infer(prepare(m),t,.25,.32)
        for field in replay:
            np.testing.assert_allclose(replay[field],p[field],atol=1.e-8)
        # Labels and trial identity cannot affect prediction.
        synthetic = dict(t,seed=123,phase_truth=[1.,0.,0.],impact=[10.,0.,0.])
        np.testing.assert_equal(encode(synthetic,.25,.32)[0],x)

    def test_turn_head_conditions_contact(self):
        p = prepare(model())[0]
        x = np.zeros((1,len(FEATURES)))
        y = forward(p,x)
        p[3] += .25
        self.assertGreater(float(np.linalg.norm(y[:,2:5]-forward(p,x)[:,2:5])),.001)

    def test_refuse_invalid_model(self):
        m = model()
        m['networks'][1][0][0][0] = np.nan
        with self.assertRaises(ValueError):
            prepare(m)

    def test_ring_and_uncertainty(self):
        t = dict(sample(),ring=True,mark=[0.,0.,1.])
        prediction = dict(reach=1.,spread_m=0.,remaining_s=1.,contact_m=[0.,.3,0.])
        change = aim_delta(t,prediction)
        self.assertAlmostEqual(np.linalg.norm(change),.12)
        self.assertEqual(change[1],0.)
        for bad in (dict(sigma=1.),dict(mark=None),dict(entry=None)):
            np.testing.assert_array_equal(aim_delta(dict(t,**bad),prediction),[0.,0.,0.])

    def test_goal_actually_reaches_motor_scoring(self):
        t = sample()
        a = FeedbackAim(335,None,model())
        c = NS(meta={})
        odom = NS(x=np.array(t['position']),R=np.eye(3))
        crossing = ('launch',np.zeros(3),1.55,.95,1.55,1.,0,4.)
        passage = NS(crossing=crossing,pilot=NS(envelope=NS(commands=[0.],pending=[0.])))
        a.feedback(c,odom,passage,t)
        self.assertGreater(np.linalg.norm(c.goal-t['goal']),0.)
        self.assertEqual(passage.crossing[2:],crossing[2:])
        np.testing.assert_allclose(passage.crossing[1],c.goal-odom.x)
        self.assertLessEqual(np.linalg.norm(c.meta['feedback']['adjust_m']),.12)

    def test_earlier_input_independent_of_future(self):
        rows = [dict(prediction=dict(feedback_input=dict(sample(),tick=i)),action=[.02],
                     fin=.03,ack=2*i) for i in range(13)]
        trial = dict(seed=3,arm='C',shape=0,touched=0)
        frames = {2*i:np.array([i*.05,0.,0.,0.,1.]) for i in range(13)}
        a = example_rows(rows,trial,{},frames,{})[0]
        frames[20] = np.array([.5,0.,0.,.6,.8])
        rows[3]['action'][0] = 1.
        b = example_rows(rows,trial,{},frames,{})[0]
        self.assertEqual(a['x'],b['x'])
        self.assertNotEqual(a['turn'],b['turn'])
        self.assertIsNone(b['point'])
        self.assertIsNone(b['eta'])
