"""Causal release, geometry, held-out learning, and intervention checks."""
from types import SimpleNamespace as NS
import unittest
from unittest.mock import patch

import numpy as np

from launch_window import WindowAim,geometry,gap
from rotating_contact import ContactAim
from test_contact_feedback import model
from window_model import predict,rank,finalists
from window_train import fit,train
from window_panel import design
from window_rollout import rollout
from window_report import paired


def event():
    forecast = dict(turn_yz=[0.,0.],reach=.9,spread_m=.03,contact_m=[-.4,0.,0.])
    preview = dict(valid=True,correction=[0.,0.,0.],gap=.1,forecast=forecast)
    opts = [dict(drive=d,delay=delay,feasible=True,heading=[1.,0.,0.],speed=.8,turn=.1,
                 point=[-.4,0.,0.],support=1.,eta=1.5+delay*.05,sigma=.14,raw=p,gap=.1,
                 uncertainty=.05) for d,delay,p in [(0,0,.12),(2,11,.75),(4,8,.5)]]
    return dict(options=opts,preview=preview,radius=.4,ring=False,speed=1.,delay=.05,rate=1.2,
                revision=0,flow=.0)


def records():
    rows = []
    for block in range(8):
        w = event()
        for arm,o in zip('AWF',w['options']):
            r = dict(event=w,option=o,arm=arm,block=block,drive=o['drive'],delay=o['delay'],
                     touched=int(arm!='A'),ring=False,hit=int(arm=='W'))
            if r['touched']:
                r.update(point_cm=1.,eta_error=.1,measured=[-.39,0.,0.],actual_eta=o['eta']-.1)
            rows.append(r)
    return rows


class Windows(unittest.TestCase):
    def test_direction_and_hole(self):
        self.assertAlmostEqual(gap([0,1,0],[0,-1,0],True),np.pi)
        self.assertLess(gap([0,-1,.001],[0,-1,-.001],True),.003)
        self.assertFalse(geometry([0,.10,0],.42,True)['valid'])
        self.assertTrue(geometry([-.22,.78,0.],1.,True)['valid'])
        self.assertTrue(geometry([-.425,0.,0.],.425,False)['valid'])

    def test_order_and_reference(self):
        order,arms = design(dict(window_part='test'))
        self.assertEqual(set(arms),set('CKEUX'))
        for col in zip(*order):
            self.assertEqual(set(col),set(arms))
        self.assertFalse(arms['C']['sector'])
        self.assertTrue(arms['K']['sector'])

    def test_heldout_masked_contact(self):
        rows = records()
        m,s = train(rows)
        self.assertEqual(s['overall']['supervised'],16)
        self.assertTrue(m['use_time'])
        self.assertAlmostEqual(rows[1]['oof']['expected_time'],rows[1]['actual_eta'])
        self.assertEqual(rank(event(),m),1)
        # No hit vector exists for A. Changing its hit label must not
        # affect the conditional location/time heads.
        old = fit(rows)
        rows[0]['hit'] = 1
        self.assertEqual(old['bias'][1:],fit(rows)['bias'][1:])

    def test_unavailable_lanes_and_revision(self):
        w = event()
        m = fit(records())
        m['use_prob'] = False
        self.assertEqual(rank(w,m),1)
        w['options'][1]['feasible'] = False
        self.assertEqual(finalists(w['options']),[0,2])
        self.assertEqual(rank(w,m),2)
        w['revision'] = 1
        self.assertEqual(rank(w,m),0)

    def test_wait_fallback_and_uncertainty(self):
        w = event()
        m = fit(records())
        m['use_prob'] = False
        for o in w['options']:
            o['raw'] = .6 if o['drive'] else .59
        self.assertEqual(rank(w,m),0)
        w['options'][2]['raw'] = .96
        m['max_delay']['4'] = 7
        self.assertEqual(rank(w,m),0)

    def test_forecast_does_not_use_offline_labels(self):
        w = event()
        m = fit(records())
        original = predict(m,w,w['options'])
        w.update(seed=36,shape=193,measured=[1.,2.,3.],marked=0,truth=None)
        self.assertEqual(original,predict(m,w,w['options']))

    def test_check_due_even_between_scans(self):
        aim = ContactAim(True,True,335,None)
        aim.anchor = np.array([2.,0.,0.])
        aim.centers = [aim.anchor]*4
        aim.size = .42
        aim.next_check = 11
        aim.launch,aim.meet,aim.intent = 10,35,np.zeros(3)
        cmd = NS(meta={})
        odom = NS(tick=10,R=np.eye(3),x=np.zeros(3))
        passage = NS(pilot=NS(envelope=NS(measures={'stop_m':.3})))
        def delay(*args):
            self.assertFalse(aim.committed)
            aim.launch,aim.drive = 15,4
        with patch.object(aim,'before_launch',side_effect=delay) as called,patch.object(aim,'issue') as issued:
            aim.guide(cmd,odom,passage)
            called.assert_called_once()
            self.assertEqual(issued.call_args.args[4],'glide')
            self.assertFalse(aim.committed)

    def test_pure_preview(self):
        aim = WindowAim(335,{'weights':[0.]*5},model(),'U',None)
        aim.anchor = np.array([2.,0.,0.])
        aim.ring,aim.size = False,.425
        aim.path = NS(coeff=True,history=[(10,)],at=lambda *args:aim.anchor.copy())
        aim.selected = dict(normal=[-1.,0.,0.],mark=[-1.,0.,0.])
        aim.estimate = lambda tick:(np.array([-1.,0.,0.]),np.zeros(3),.1,.1)
        aim.launch,aim.meet,aim.intent = 10,36,np.zeros(3)
        odom = NS(tick=10,R=np.eye(3),x=np.zeros(3),v=np.zeros(3))
        env = NS(speed=1.,side=0.,limit=1.6,nominal=1.6,delay=1,side_current=.01,yaw_limit=1.2,
                 commands=[0.],pending=[0.])
        passage = NS(pilot=NS(envelope=env),crossing=None)
        c = NS(meta={},radius=.425)
        self.assertEqual(aim.preview(c,odom,passage),aim.preview(c,odom,passage))
        self.assertIsNone(passage.crossing)
        self.assertEqual(c.meta,{})
        self.assertIsNone(aim.previous_axis)
        self.assertIsNone(aim.previous_aim)
        self.assertIsNone(aim.last_offset)
        self.assertEqual(env.commands,[0.])

    def test_moving_target_crosses_stationary_hold(self):
        def path(tick,t):
            t = np.asarray(t)
            return np.stack([.85-.8*t,t*0,t*0],axis=-1)
        aim = NS(path=NS(at=path),timing={'weights':[0.]*5},ring=False,meet=20,lane=0)
        e = NS(speed=0.,delay=0,yaw_limit=1.,side=0.,side_current=0.,
               forecast=lambda u:np.where(np.isnan(u),.4,u))
        motion = np.array([-1.,0.,0.]),np.zeros(3),.1,.1
        options = rollout(aim,NS(tick=0,R=np.eye(3),x=np.zeros(3)),e,.425,45,motion,
                          event()['preview'],None)
        early = [o for o in options if o['drive']==2 and o['delay']>12]
        self.assertTrue(early)
        self.assertTrue(all(o['early'] and not o['feasible'] for o in early))

    def test_timeouts_in_denominator(self):
        x = dict(seed=1,touched=0,hit=0)
        y = dict(seed=1,touched=1,hit=1,error=20.)
        result = paired([x],[y])
        self.assertEqual(result['spoiled'],[1])
        self.assertEqual(result['shared'],0)
