"""Contact recalc, frozen inputs and safety checks on a known moving target."""
from copy import deepcopy
from types import SimpleNamespace as NS
from unittest import TestCase
from unittest.mock import patch

import numpy as np
from delay_choice import EXTRA
from delay_motion import F,forecast
from launch_advantage import MEMBERS
from resweep import compare,encode,verify,DELTA,displacement
from surface_aim import extrapolate
from test_advantage import case,proposal
from test_delay_motion import motor
from train_advantage import fit
from window_model import finalists
from window_panel import design
from window_rollout import rollout

def experiment(ring=False):
    def position(tick,seconds):
        t = np.asarray(seconds)
        return np.stack([2.+t*0,.08*np.sin(t),.1*np.cos(t)],axis=-1)
    e = proposal()
    e.update(ring=ring,delay=0.,speed=.65,limit=1.1)
    # Nominal and perturbed powered trajectories have deterministic speeds.
    env = NS(forecast=lambda u:np.where(np.isnan(u),.5,np.where(u==0,.25,1.1)),
             speed=.65,limit=1.1,delay=0,side=0.,side_current=0.,yaw_limit=1.8,
             commands=[.7],scale=1.,strength=1.,current=.0,motor=.6,confidence=.8,measures={})
    m = ((np.array([0.,1.,0.]) if ring else np.array([-1.,0.,0.])),
         np.array([.7,0.,0.] if ring else [0.,0.,.42]),.1,.04)
    aim = NS(path=NS(at=position),timing={'weights':[0.]*5},ring=ring,meet=32,lane=0)
    cache = {}
    e['options'] = rollout(aim,NS(tick=0,R=np.eye(3),x=np.zeros(3)),env,e['radius'],90,
                           m,e['preview'],None,cache)
    e['motor_state'] = forecast(env,e)
    return e,cache


def bias(speed):
    m = motor()
    for v in m.values():
        v['b'][0] = speed
    return m


class RecomputedContact(TestCase):
    def test_identity_all_lanes_and_perturbations(self):
        for ring in (False,True):
            e,cache = experiment(ring)
            original = cache['samples'].copy()
            ids = finalists(e['options'])
            self.assertEqual(len(ids),3)
            x = encode(e,bias(0.),cache)
            for i in ids[1:]:
                o = e['options'][i]
                for key,value in o['resweep'].items():
                    np.testing.assert_allclose(value,o[key],atol=1.e-12,rtol=0.)
                np.testing.assert_allclose(x[id(o)][-len(DELTA):],0.,atol=2.e-8)
            np.testing.assert_array_equal(cache['samples'],original)

    def test_faster_crossing_reprojects_paint(self):
        e,cache = experiment(True)
        encode(e,bias(.12),cache)
        n,w = cache['motion'][:2]
        for i in finalists(e['options'])[1:]:
            o = e['options'][i]
            r = o['resweep']
            self.assertLess(r['eta'],o['eta'])
            self.assertGreater(np.linalg.norm(np.subtract(r['point'],o['point'])),1.e-4)
            np.testing.assert_allclose(r['paint'],extrapolate(n,w,r['eta']))
            self.assertGreater(np.linalg.norm(np.subtract(r['paint'],o['paint'])),.001)
            ds = displacement(e,o,120)
            self.assertAlmostEqual(ds[len(o['response']['speed'])-1],o['response']['extra_m'])
            self.assertGreater(ds[-1],ds[20])
            self.assertLess(ds[-1]-ds[-2],1.e-5)

    def test_no_alternatives_or_future_labels(self):
        e,c = experiment()
        x = encode(e,bias(.04),c)
        e.update(ground_truth=[1,2],seed=999,contact_s=3.,hit=True)
        self.assertEqual(x,encode(e,bias(.04),c))
        for o in e['options'][1:]:
            o['feasible'] = False
        self.assertEqual(len(encode(e,bias(.04),{})),1)

    def test_unsafe_deferred_contact_is_never_promoted(self):
        e,c = experiment()
        ids = finalists(e['options'])
        # Make the swept body overlap before release in one particle only.
        for i in ids[1:]:
            c['samples'][1,i,e['options'][i]['lane'],1,:3] = 0.
        votes = np.zeros((MEMBERS,3,3))
        votes[:,1:,0] = .9
        m = dict(max_delay={'2':90,'4':90},motor=bias(.04))
        with patch('launch_advantage.advantages',return_value=votes):
            self.assertEqual(compare(e,m,c),0)
        for i in ids[1:]:
            o = e['options'][i]
            self.assertTrue(o['resweep']['early'])
            self.assertIn('unsafe',o['rejected'])

    def test_freeze_and_schema(self):
        import torch
        with torch.random.fork_rng(devices=[]):
            batch = [deepcopy(case()) for _ in range(3)]
            original = fit(batch)
            for c in batch:
                for i,o in enumerate(c['options']):
                    o['x'] += [i*.1]*len(EXTRA)
            parent = fit(batch,resume=original,extra=EXTRA)
            for c in batch:
                for i,o in enumerate(c['options']):
                    o['x'] += [i*.1]*len(DELTA)
            trained = fit(batch,resume=parent,extra=EXTRA+DELTA,kind='resweep-v1')
        for m in (parent,trained):
            m.update(motor=motor(),motor_features=F,parent='source',blocks=[1])
        verify(parent,trained)
        trained['nets'][0][0][0][-len(DELTA)-1] += .01
        with self.assertRaises(ValueError):
            verify(parent,trained)


    def test_rim_forecast_inputs_are_sensor_only(self):
        from rim_forecast import design as rim_inputs,FEATURES
        e,cache = experiment(True)
        encode(e,bias(.12),cache)
        n,w = cache['motion'][:2]
        sector = dict(mark=n.tolist(),omega=w.tolist())
        opt = e['options'][finalists(e['options'])[1]]
        x,m = rim_inputs(e,opt,sector)
        self.assertEqual(x.shape,(2,len(FEATURES)))
        np.testing.assert_allclose(m,opt['resweep']['paint'][1:])
        opt.update(measured=[0.,0.,1.],ground_truth_angle=34.,score=1)
        e.update(seed=34,shape=193,actual_mark=[1.,0.,0.])
        np.testing.assert_array_equal(x,rim_inputs(e,opt,sector)[0])
        self.assertIsNone(rim_inputs(e,opt,None))

    def test_rim_fit_wraparound(self):
        from rim_forecast import fit as train_rim,evaluate,FEATURES
        # Neighboring contacts straddle the -pi / +pi boundary.
        data = []
        for j in (-1,1):
            x = np.zeros((2,len(FEATURES)))
            phi = j*(np.pi-.01)
            v = np.array([np.cos(phi),np.sin(phi)])
            x[:,0] = v
            data.append(dict(x=x,seed=j,drive=2,truth=v,paint=v,phase=v,
                             path='spinRingV',angle=0.))
        report = evaluate(data,train_rim(data))
        self.assertLess(report['all']['azimuth'][1],1.)
        self.assertEqual(report['delayed']['n'],2)

    def test_matched_order(self):
        order,arms = design(dict(window_part='adv-sweep'))
        self.assertEqual(set(arms),set('KZY'))
        self.assertEqual(len(set(order)),6)
        for slot in zip(*order):
            self.assertEqual({slot.count(a) for a in arms},{2})
