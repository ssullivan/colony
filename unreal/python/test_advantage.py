"""Tests for within-exposure learning and frozen evaluation."""
from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import numpy as np

from advantage_panel import validate_tasks
from decision_panel import make_manifest
from launch_advantage import FEATURES,MEMBERS,advantages,features,optics,rank,validate
from test_window import event
from train_advantage import fit,pairs,label


def proposal():
    e = event()
    e.update(margin=.8,limit=1.6)
    e['preview'].update(surface_error_m=.05,optics=optics(dict(
        future=[2.,.1,-.3],center=[2.,0.,0.],future_step=[0.,.01,-.1],
        forward=[1.,.01,-.1],center_age=.05)))
    for i,o in enumerate(e['options']):
        o.update(paint=[-1.,0.,0.],lane=i)
    return e


def case():
    e = proposal()
    return dict(event=e,options=[dict(x=features(e,o),y=[int(i==1),1,float(i==1)],
                arm='AWF'[i],delay=o['delay']) for i,o in enumerate(e['options'])])


class Advantages(TestCase):
    def test_grouping(self):
        c = case()
        x,l,r,y = pairs([c,deepcopy(c)])
        self.assertEqual(x.shape,(6,len(FEATURES)))
        self.assertTrue(np.all(l//3==r//3))
        self.assertEqual(y[:,0].tolist(),[1,0,-1]*2)

    def test_timing_and_simulator_labels_never_features(self):
        e = proposal()
        a = features(e,e['options'][1])
        e.update(ms=12.,tick=260,path='spinRingV',seed=531,shape=193,chosen=1,
                 hit=1,requested='W',reason='matched action')
        self.assertEqual(features(e,e['options'][1]),a)
        self.assertEqual(label(dict(touched=0,hit=0,error=None)),[0,0,0.])
        self.assertEqual(label(dict(touched=1,hit=0,error=40.))[:2],[0,1])

    def test_conservative_switch_and_support(self):
        e = proposal()
        m = dict(max_delay={'2':11,'4':8})
        d = np.zeros((MEMBERS,3,3))
        d[:3,1,0] = .4
        d[:4,2,0] = .2
        with patch('launch_advantage.advantages',return_value=d):
            self.assertEqual(rank(e,m),2)
            m['max_delay']['4'] = 7
            self.assertEqual(rank(proposal(),m),0)
            e['revision'] = 1
            self.assertEqual(rank(e,m),0)

    def test_neural_contrasts(self):
        import torch
        with torch.random.fork_rng(devices=[]):
            c = case()
            m = fit([c]*3)
        self.assertEqual(rank(c['event'],m),1)
        x = [o['x'] for o in c['options']]
        y = advantages(m,x)
        self.assertTrue((y[:,0]==0.).all())
        self.assertTrue(np.allclose(advantages(m,x[::-1])[:,2],-y[:,2]))
        m['features'] = ['bad']
        with self.assertRaises(ValueError):
            validate(m)

    def test_independent_vertical_cases(self):
        panel = make_manifest(set(),119)['parts']
        focus = panel['validate'][3::4]
        self.assertEqual(len(validate_tasks('adv-test',panel['compare']+focus)),16)
        self.assertEqual(len(validate_tasks('adv-b',focus)),12)
        focus[4] = focus[2]
        with self.assertRaises(ValueError):
            validate_tasks('adv-a',focus)
