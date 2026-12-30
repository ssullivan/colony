import unittest
from unittest.mock import patch
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import numpy as np
import torch
from strategic import Strategy,Arrival,orbit,features,preference
from open_water import crossing_cases
from audit_crossings import check_delay,meeting_errors,audit_retarget,schedule_margin
from report_track_memory import check_reference


class CrossingTests(unittest.TestCase):
    def test_speed_panel(self):
        cases = crossing_cases(20192,12)
        self.assertEqual(len(set(x[0] for x in cases)),36)
        for i in range(0,36,3):
            pair = {}
            for seed,path,shape in cases[i:i+3]:
                self.assertEqual(bool(seed&1024),path.startswith('fast_'))
                self.assertEqual((seed>>6)%5,2 if path.endswith('accelerate') else 1)
                pair[path] = (seed&8,(seed>>12)%8,(seed>>16)%40)
            self.assertEqual(pair['loop'],pair['fast_loop'])

    def test_nine_seconds(self):
        for w in (-1.2,1.2):
            def point(i):
                return np.array([7.,.1+np.cos(w*i*.05),np.sin(w*i*.05)])
            obs = [(i,point(i)) for i in range(61)]
            pred,trust,*_ = orbit(obs,60)
            self.assertEqual(pred.shape,(180,3))
            self.assertGreater(trust,.8)
            np.testing.assert_allclose(pred[-1],point(240),atol=.015)
            self.assertIsNone(orbit(obs[:8],7))
            self.assertIsNone(orbit(obs,69))

    def test_deadline(self):
        s = Strategy(Arrival())
        o = SimpleNamespace(tick=40,x=np.zeros(3),R=np.eye(3))
        c = SimpleNamespace(meta={},goal=np.ones(3))
        passage = SimpleNamespace()
        def plan(*args):
            return dict(start=o.tick,action='wait',launch=o.tick+16,deadline=130,
                        point=[5.,0.,0.],trust=.9,eta=4.)
        s.search = plan
        for tick in range(40,57):
            o.tick = tick
            s.guide(c,o,passage)
            self.assertEqual(s.release,56)
        self.assertEqual(c.meta['strategy'],'launch')
        s.step({},o)
        self.assertIsNone(s.plan)

    def trial(self,commitment=True,alternative=2.,drift=0.,action='wait'):
        s = Strategy(Arrival(),commitment=commitment)
        o = SimpleNamespace(tick=40,x=np.zeros(3),R=np.eye(3))
        c = SimpleNamespace(meta={},goal=np.ones(3))
        control = SimpleNamespace()
        def search(*args):
            original = o.tick==40
            # The arrival at tick 100 is the same even if departing now
            # makes the cheaper interception happen at tick 90.
            forecast = [[(o.tick+5*i)/20.,0.,0.] for i in range(1,37)]
            if not original:
                forecast[(100-o.tick)//5-1][1] += drift
            return dict(start=o.tick,deadline=100 if original else 90,
                        launch=56 if original else o.tick,action=action if original else 'cut',
                        point=[5.,0. if original else alternative,0.],trust=.9,eta=2.,
                        forecast=forecast)
        s.search = search
        s.guide(c,o,control)
        o.tick = 45
        c.meta = {}
        s.guide(c,o,control)
        return s,c,o,control

    def test_same_time_keeps_launch(self):
        baseline,c,_,_ = self.trial(commitment=False)
        self.assertEqual(c.meta['cancel_reason'],'point_shift')
        self.assertIsNone(baseline.plan)
        for action in ('wait','glide'):
            s,c,o,control = self.trial(action=action)
            self.assertEqual(c.meta['crossing_drift_m'],0.)
            for tick in range(46,61):
                o.tick = tick
                c.meta = {}
                s.guide(c,o,control)
                if tick<60:
                    self.assertEqual(c.meta['deadline'],100)
                    self.assertEqual(c.meta['launch'],56)
                    self.assertEqual(c.meta['strategy'],action if tick<56 else 'launch')
            self.assertEqual(c.meta['strategy'],'cut')

    def test_same_time_detects_hidden_drift(self):
        s,c,_,_ = self.trial(alternative=.1,drift=.81)
        self.assertIsNone(s.plan)
        self.assertEqual(s.release,0)
        self.assertEqual(c.meta['cancel_reason'],'forecast_shift')
        self.assertAlmostEqual(c.meta['crossing_drift_m'],.81)

    def test_commitment_requires_fresh_track_and_plan(self):
        s,c,o,control = self.trial()
        s.step(dict(observation=[3.,0.,0.]),o)
        o.tick += 8
        s.step({},o)
        self.assertIsNotNone(s.plan)
        o.tick += 1
        p = {}
        s.step(p,o)
        self.assertIsNone(s.plan)
        self.assertEqual(p['cancel_reason'],'lost_track')
        s,c,o,control = self.trial()
        s.search = lambda *args: None
        o.tick = 50
        c.meta = {}
        s.guide(c,o,control)
        self.assertIsNone(s.plan)
        self.assertEqual(c.meta['cancel_reason'],'no_plan')

    def test_cancellation_replay(self):
        for committed in (False,True):
            s,c,_,_ = self.trial(commitment=committed)
            original = self.trial()[0].plan
            rows = [dict(prediction={}) for _ in range(46)]
            rows[40]['prediction']['search'] = original
            rows[45]['prediction'] = c.meta
            d = dict(start=40,meeting=100,launch=56,launch_observed=False)
            check_delay(rows,d,committed)
            self.assertEqual(d['outcome'],'interrupted' if committed else 'point_shift')
            self.assertEqual(d['disagreement'],'keep')
            self.assertEqual(d['check_tick'],45)
            with self.assertRaisesRegex(ValueError,'Incorrect cancellation'):
                check_delay(rows,d,not committed)

    def test_meeting_error_uses_absolute_time_and_each_origin(self):
        rows = [dict(viewpoint=dict(body=[0.,0.,0.])) for _ in range(10)]
        rows[0]['prediction'] = dict(search=dict(start=0,point=[4.,0.,0.],
                                              forecast=[[0.,0.,0.],[5.,0.,0.]]))
        rows[5]['prediction'] = dict(search=dict(start=5,forecast=[[3.,0.,0.]]))
        truth = np.zeros((11,2,3))
        truth[0,0,0],truth[5,0,0] = 1.,2.
        truth[10,:,0] = [5.,6.]
        d = dict(meeting=10,start=0,check_tick=5)
        meeting_errors(rows,truth,d)
        self.assertEqual(d['original_error_m'],0.)
        self.assertEqual(d['revised_error_m'],1.)
        self.assertEqual(d['body_to_plan_m'],0.)
        meeting_errors(rows[:9],truth,d)
        self.assertIsNone(d['original_error_m'])
        self.assertIsNone(d['body_to_plan_m'])

    def start_retarget(self,eta,action='glide'):
        travel = lambda x: torch.full((len(x),),float(eta))
        s = Strategy(Arrival(),retarget=(travel,.2))
        o = SimpleNamespace(tick=40,x=np.zeros(3),R=np.eye(3))
        c = SimpleNamespace(meta={},goal=np.zeros(3),ring=False,radius=.15)
        passage = SimpleNamespace(thrust=.3)
        s.body.extend(np.zeros((6,3)))
        s.obs.append((40,np.ones(3)))
        s.search = lambda *args: dict(start=40,deadline=100,launch=56,action=action,
                                     point=[5.,0.,0.],trust=1.,eta=2.,
                                     forecast=[[5.,0.,0.]]*36)
        s.guide(c,o,passage)
        s.search = lambda *args: self.fail('Replanned a fixed launch')
        return s,c,o,passage

    def test_continuous_aim_and_absolute_launch(self):
        s,c,o,passage = self.start_retarget(1.)
        original = c.meta['search']
        for t in range(41,60):
            o.tick = t
            c.meta = dict(observation=[5.,1.,0.])
            s.step(c.meta,o)
            forecast = np.zeros((180,3))
            forecast[100-t-1] = [5.,2.,0.]
            with patch('strategic.orbit',return_value=(forecast,1.,0.,0.,0.)):
                s.guide(c,o,passage)
            self.assertEqual(c.meta['launch'],56)
            self.assertEqual(c.meta['deadline'],100)
            self.assertEqual(c.meta['strategy'],'glide' if t<56 else 'launch')
            self.assertTrue(c.meta['retarget']['fresh'])
            self.assertGreater(c.goal[1],0)
            self.assertGreater(c.meta['retarget']['point'][1],.8)
        self.assertEqual(original['point'],[5.,0.,0.])
        self.assertEqual(original['eta'],2.)

    def test_unreachable_or_leave_early(self):
        for eta,can_save in [(2.8,True),(4.,False)]:
            s,c,o,passage = self.start_retarget(eta,'wait')
            o.tick = 41
            c.meta = {}
            passage.crossing = None
            s.guide(c,o,passage)
            self.assertEqual(c.meta['cancel_reason'],'unreachable')
            self.assertLess(c.meta['retarget']['slack_s'],0.)
            self.assertEqual(c.meta['retarget']['early_launch'],can_save)
            if can_save:
                self.assertEqual(c.meta['strategy'],'launch')
                self.assertEqual(c.meta['launch'],41)
                self.assertEqual(c.meta['retarget']['launch'],56)
            else:
                self.assertIsNone(s.plan)
                self.assertIsNone(passage.crossing)

    def test_occlusion_freezes_point_through_launch(self):
        s,c,o,passage = self.start_retarget(1.,'wait')
        for t in range(41,60):
            o.tick = t
            c.meta = {}
            c.goal = None
            s.step(c.meta,o)
            s.guide(c,o,passage)
            self.assertEqual(c.meta['retarget']['point'],[5.,0.,0.])
            self.assertFalse(c.meta['retarget']['fresh'])
            self.assertNotIn('observation',c.meta)
            self.assertEqual(c.meta['launch'],56)
        o.tick = 60
        s.step({},o)
        self.assertIsNone(s.plan)

    def test_retarget_preserves_ring_surface(self):
        s,c,o,passage = self.start_retarget(1.)
        c.ring = True
        o.tick = 41
        o.x[1] = .3
        c.meta = {}
        s.guide(c,o,passage)
        self.assertAlmostEqual(c.meta['retarget']['point'][1],.78*c.radius)
        self.assertEqual(c.meta['retarget']['center'],[5.,0.,0.])

    def test_reachability_replay(self):
        for eta,expected in [(1.,'launch'),(2.8,'early_launch'),(4.,'replan')]:
            s,c,o,passage = self.start_retarget(eta,'wait')
            c.meta['search']['slack'] = 0.
            rows = [None]*40+[dict(prediction=c.meta)]
            for t in range(41,57):
                o.tick = t
                c.meta = {}
                s.guide(c,o,passage)
                rows.append(dict(prediction=c.meta,action=[1.]))
                if c.meta.get('cancelled'):
                    break
            d = dict(start=40,launch=56,meeting=100,strategy='wait',
                     launch_observed=expected=='launch')
            check_delay(rows,d,False)
            audit_retarget(rows,None,d,.2)
            self.assertEqual(d['outcome'],expected)
            self.assertEqual(d['early_thrust'],expected=='early_launch')
            rows[41]['prediction']['retarget']['deadline'] += 1
            with self.assertRaisesRegex(ValueError,'Moving launch'):
                audit_retarget(rows,None,d,.2)

    def test_proposal_disagreement(self):
        view = dict(body=[0.,0.,0.],right=[0.,1.,0.])
        rows = [dict(viewpoint=view,sensors=[0.]*12)]*6
        proposal = dict(slack=.05,point=[4.,0.,0.])
        models = (lambda x: torch.tensor([4.]),lambda x: torch.tensor([4.5]))
        self.assertAlmostEqual(schedule_margin(rows,5,proposal,.2,models),-.25)
        self.assertAlmostEqual(schedule_margin(rows,5,proposal,.2,None),.25)

    def test_reused_reference_requires_matching_paths_and_models(self):
        spec = dict(tasks=[[123,'loop',0]],retarget='same',strategic='base')
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/'experiment.json').write_text(json.dumps(spec))
            with (root/'swims.jsonl').open('w') as f:
                for arm in ('retarget','strategic'):
                    print(json.dumps(dict(arm=arm,seed=123,path='loop',shape=0)),file=f)
            current = dict(spec,original_proposals=False,baseline_from='../first')
            self.assertEqual(check_reference(current,root)[0]['arm'],'strategic')
            for mismatch in [dict(strategic='other'),dict(tasks=[[124,'loop',0]])]:
                with self.assertRaisesRegex(ValueError,'conditions'):
                    check_reference(dict(current,**mismatch),root)

    def test_drive_preference(self):
        for action,index in [('glide',4),('wait',2),('launch',0)]:
            b = preference(torch.zeros(50,24,3),torch.zeros(50,24),
                           (action,np.ones(3),3.,1.,2.))
            self.assertEqual(int(b.argmax())//10,index)

    def test_context_ignores_labels(self):
        o = SimpleNamespace(x=np.zeros(3),tick=0)
        s = Strategy(Arrival())
        s.step(dict(seed=7,shape=193,path='loop',position=[7,1,1]),o)
        self.assertEqual(len(s.obs),0)
        self.assertEqual(features(np.ones((3,3)),np.zeros(3),np.ones(3),0).shape,(3,6))
