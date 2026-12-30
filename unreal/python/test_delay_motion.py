"""Sensor replay, delay boundaries and warm-start isolation."""
from copy import deepcopy
from types import SimpleNamespace as NS
from unittest import TestCase

import numpy as np

from delay_choice import EXTRA,inputs,verify_pair
from delay_motion import F,RECOVERY,forecast,corrected,distance
from launch_advantage import FEATURES
from test_advantage import case,proposal
from train_advantage import fit
from train_delay import measure
from window_panel import design


def motor():
    # Predict a large speed residual to exercise physical command latency.
    return {k:dict(mean=[0.]*len(F),scale=[1.]*len(F),w=np.zeros((len(F),2)).tolist(),
                   b=[1.,.7],gain=1.) for k in ('2','4')}


def sample():
    e = proposal()
    e['delay'] = .10
    def predict(requests):
        # Both delays must be forecast independently from the same state.
        assert np.all(requests[0,:11]==0.)
        assert np.isnan(requests[1,:8]).all()
        assert np.all(requests[0,11:]==1.6)
        assert np.all(requests[1,8:]==1.6)
        return np.ones_like(requests)*.6
    env = NS(forecast=predict,delay=2,commands=[0.,0.,0.,.75,.5],scale=1.,strength=1.,
             current=.025,motor=.9,confidence=.8,measures={'stop_s':.35})
    e['motor_state'] = forecast(env,e)
    return e


class MotorForecast(TestCase):
    def test_lag_and_distance(self):
        e = sample()
        p = corrected(e,e['options'][2],motor())
        self.assertEqual(len(p['speed']),8+RECOVERY)
        self.assertEqual(p['speed'][:2],[.6,.6])
        self.assertGreater(p['speed'][2],.6)
        self.assertAlmostEqual(p['delay_m'],distance(e['speed'],p['speed'])[7])
        self.assertAlmostEqual(p['physics_m'],.25)
        self.assertEqual(e['motor_state']['2']['queued'],.625)

    def test_no_action_or_label_leak(self):
        e,m = sample(),motor()
        a = inputs(e,e['options'][1],m)
        e.update(hit=1,path='spinV',truth=1.,seed=89,decision=3)
        self.assertEqual(inputs(e,e['options'][1],m),a)
        self.assertEqual(inputs(e,e['options'][0],m)[len(FEATURES):],[0.]*len(EXTRA))

    def test_missing_suffix(self):
        e = sample()
        r = dict(event=e,response={'4':dict(speed=[.7]*9,delivered=[1]*8)})
        q = measure([r],motor(),4)
        self.assertEqual(q['release_mps']['n'],1)
        self.assertNotIn('recovery_mps',q)

    def test_freeze_decision_columns(self):
        import torch
        with torch.random.fork_rng(devices=[]):
            c = case()
            old = fit([c]*4)
            d = deepcopy(c)
            for i,o in enumerate(d['options']):
                o['x'] += [float(i)]*len(EXTRA)
            new = fit([d]*4,resume=old,extra=EXTRA)
        for m in (old,new):
            m.update(parent='test',blocks=[1,2])
        new.update(motor=motor(),motor_features=F)
        verify_pair(old,new)
        self.assertTrue(np.any(np.array(new['nets'][0][0])[:,len(FEATURES):]!=0))
        new['nets'][0][0][0][0] += .1
        with self.assertRaises(ValueError):
            verify_pair(old,new)

    def test_counterbalanced_motor_panel(self):
        order,arms = design(dict(window_part='adv-motor'))
        self.assertEqual(set(arms),set('KQZ'))
        self.assertEqual(len(set(order)),6)
        for slot in zip(*order):
            self.assertEqual({slot.count(a) for a in arms},{2})
