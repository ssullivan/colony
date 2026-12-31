import math
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import torch

from autonomous.clock_control import Approach,correction
from autonomous.clock_report import compare,response_change
from autonomous.motor_response import Feedback,choose,windows
from autonomous.contact_clock import history_features,features,network
from autonomous.policy import DT
from autonomous.live import check_fine_spin,worker_rate
from autonomous.contact_risk import features as risk_features,score,select
from autonomous.lead_control import rim_shift
from autonomous.landing import axes,adjustment,inputs as landing_inputs
from autonomous.landing_report import compare as compare_aim,summary as aim_summary
import numpy as np


class TestClockControl(unittest.TestCase):
    def test_flight_inputs_remove_shared_sideways_motion(self):
        from autonomous.flight import features
        velocity = torch.tensor([.2,-.4])
        offsets = velocity[:,None]*torch.arange(7)*.5
        x = features((offsets,velocity,torch.zeros(2),1.),np.array([1.,0.]),.8,.9)
        torch.testing.assert_close(x[:,1],torch.zeros(2))
        torch.testing.assert_close(x[:,5],torch.zeros(2))

    def test_flight_correction_limits_and_basis(self):
        from autonomous.flight import correction
        axis = np.array([1.,0.])
        for eta in (.2,1.1):
            np.testing.assert_allclose(correction([1.,1.],axis,eta),0.)
        np.testing.assert_allclose(correction([.17,.035],axis,.6),0.)
        np.testing.assert_allclose(correction([1.,-1.],axis,.6),[.1,-.1])

    def test_flight_rejects_different_motor_prefix(self):
        from autonomous.flight_report import compare
        a = dict(arm='rim_entry',task={},sent=torch.zeros(3),applied=torch.zeros(3))
        b = dict(a,arm='flight',outer=[{},dict(flight_point=[.2,.1])],sent=torch.tensor([0.,0.,1.]))
        self.assertEqual(len(compare(a,b)),1)
        b['sent'][1] = 1.
        with self.assertRaises(AssertionError):
            compare(a,b)

    def test_return_arc_builds_then_reverses_cross_track_aim(self):
        from autonomous.lead_control import return_shift
        from autonomous.return_report import transverse
        edge = np.array([.06,0.])
        np.testing.assert_allclose(return_shift(edge,1.6),0.)
        np.testing.assert_allclose(return_shift(edge,.8),[.24,0.])
        np.testing.assert_allclose(return_shift(edge,.2),[-.03,0.])
        poses = np.zeros((5,6))
        poses[:,1] = np.arange(5)
        poses[:,4] = 3*np.arange(5)
        result = transverse(poses,.05*np.arange(5),[1.,0.])
        self.assertAlmostEqual(result['cross_mps'],-.4)
        self.assertAlmostEqual(result['across_cm'],-8.)
        self.assertAlmostEqual(result['closer_cm'],-8.)

    def test_diagonal_window_matches_direct_first_contacts(self):
        from autonomous.corner_window import window
        rate = math.tau/.8
        side = math.sqrt(.5)
        center,width = window(rate,side,[0.,.18],[0.,.12],dt=.0001)
        self.assertEqual(width[0],0.)
        self.assertTrue(np.isnan(center[0]))
        # Independent forward collision check for each proposed start.
        t = np.arange(-.5,.5,.0001)
        c,s = np.cos(rate*t),np.sin(rate*t)
        hits = []
        for start in np.arange(.4,.7,.001):
            depth = start-1.28*t
            normal = depth*c+.18*s
            tangent = -depth*s+.18*c
            extent = np.maximum(abs(normal),side*(abs(tangent)+.12))
            i = np.flatnonzero(extent<=.425)[0]
            if normal[i]>=math.cos(math.pi/7)*math.sqrt(depth[i]**2+.18**2+.12**2):
                hits.append(start)
        self.assertAlmostEqual(width[1],len(hits)*.001,delta=.002)
        self.assertAlmostEqual(center[1],np.mean(hits),delta=.002)

    def test_axial_window_is_symmetric(self):
        from autonomous.corner_window import window
        center,width = window(6.,1.,.16,[.08,-.08])
        self.assertAlmostEqual(center[0],center[1])
        self.assertAlmostEqual(width[0],width[1])

    def test_corner_depth_at_face_on_and_spin_symmetry(self):
        from autonomous.landing import corner_gap
        axis = np.array([1.,0.])
        expected = .425*(math.sqrt(2)-1)-1.28*math.pi/4/6.
        self.assertAlmostEqual(corner_gap([0.,0.],axis,6.),expected)
        diagonal = np.array([.8,-.6])
        gap = corner_gap([.2,.05],diagonal,7.)
        self.assertAlmostEqual(gap,corner_gap([.2,.05],-diagonal,7.))
        self.assertGreater(gap,corner_gap([.2,.05],diagonal,6.))
        self.assertGreater(gap,corner_gap([.2,.1],diagonal,7.))

    def test_corner_timing_bounds_and_dead_band(self):
        from autonomous.landing import corner_advance
        self.assertEqual(corner_advance(.09,.8),0.)
        self.assertAlmostEqual(corner_advance(0.,1.),.017)
        self.assertAlmostEqual(corner_advance(.2,1.),-.045)
        self.assertAlmostEqual(corner_advance(.2,0.),0.)

    def test_corner_audit_rejects_earlier_control_changes(self):
        a = dict(arm='rim_entry',task={},sent=torch.zeros(3),applied=torch.zeros(3))
        b = dict(a,arm='corner',outer=[{},dict(landing_m=.17)],sent=torch.tensor([0.,1.,1.]))
        self.assertEqual(compare_aim(a,b,'corner')[0],1)
        b['sent'][0] = 1.
        with self.assertRaises(AssertionError):
            compare_aim(a,b,'corner')

    def test_tilt_steps_ignore_gaps_and_constant_offsets(self):
        from autonomous.axis_study import estimates
        axis = np.array([.6,-.8])
        history = [(i,-.8,*(v*axis+[b,0.]))
                   for i,v,b in [(1,.2,.3),(2,.3,.3),(10,.1,-.4),(11,.4,-.4)]]
        base,_,steps = estimates(SimpleNamespace(history=history,axis=axis))
        self.assertAlmostEqual(steps,base)
        self.assertGreater(base,45)

    def test_tilt_calibration_uses_only_training_labels(self):
        from autonomous.axis_study import compare
        train = [[1,50,46,47,45],[2,54,50,51,49]]
        test = [[3,40,42,44,41]]
        result = compare(train,test)
        np.testing.assert_allclose(result[0,-2:],[46,46])
        test[0][1] = 57
        np.testing.assert_allclose(compare(train,test)[0,2:],result[0,2:])
        test[0][0] = 1+(61<<22)
        with self.assertRaises(ValueError):
            compare(train,test)

    def test_landing_pair_checks_identical_commands_until_the_next_tick(self):
        a = dict(arm='rim_entry',task=dict(seed=123),terminal='miss',
                 applied=torch.zeros(5,4),sent=torch.zeros(5,4))
        b = dict(a,arm='landing',terminal='paint',sent=a['sent'].clone(),
                 outer=[{},{},dict(landing_m=.3,landing_shift=[.01,0.])])
        b['sent'][3,0] = 1.
        self.assertEqual(compare_aim(a,b)[0],2)
        b['sent'][2,0] = 1.
        with self.assertRaises(AssertionError):
            compare_aim(a,b)
        b['sent'][2,0] = 0.
        b['outer'][2]['landing_shift'] = [0.,0.]
        with self.assertRaises(AssertionError):
            compare_aim(a,b)

    def test_paired_summary_keeps_misses_and_times_only_mutual_hits(self):
        rows = [dict(base=a,terminal=b,base_s=7.,seconds=7.25,period=p)
                for a,b,p in [('paint','paint',.8),('miss','paint',.8),
                              ('paint','timeout',1.1),('miss','miss',1.1)]]
        result = aim_summary(rows)
        self.assertEqual([result[k] for k in ('n','won','lost','shared')],[4,1,1,1])
        self.assertEqual(result['mean_shared_s'],.25)
        self.assertEqual(result,aim_summary(rows))

    def test_landing_changes_only_along_track(self):
        for angle in np.linspace(0.,2*math.pi,81):
            axis = np.array([math.cos(angle),math.sin(angle)])
            frame = axes(axis)
            np.testing.assert_allclose(frame@frame.T,np.eye(2),atol=1.e-6)
            for value in (-.2,.12,.17,.22,.5):
                shift = adjustment([value,10.],axis)
                self.assertAlmostEqual(float(shift@frame[1]),0.)
                self.assertLessEqual(float(np.linalg.norm(shift)),.055001)
                self.assertEqual(np.sign(float(shift@frame[0])),np.sign(.17-value))
            np.testing.assert_allclose(adjustment([.18,1.],axis),0.)

    def test_landing_features_use_pitch_yaw_order(self):
        offsets = torch.zeros(2,7)
        offsets[1,3] = .25
        crossing = (offsets,torch.tensor([.15,.05]),torch.zeros(2),.95)
        x = landing_inputs(crossing,np.array([1.,0.]),1.3,6.)
        self.assertEqual(x.shape,(2,10))
        torch.testing.assert_close(x[0,:4],torch.tensor([.25,.5,-2.,.05]))
        self.assertTrue(x.isfinite().all())

    def test_rim_shift_is_transverse_and_bounded(self):
        for angle in np.linspace(0.,2*math.pi,91):
            axis = np.array([math.cos(angle),math.sin(angle)])
            shift = rim_shift(axis,.9)
            self.assertLessEqual(np.linalg.norm(shift),.060001)
            self.assertAlmostEqual(float(shift@axis[::-1]),0.)
            np.testing.assert_allclose(rim_shift(-axis,.9),-shift)
            np.testing.assert_allclose(rim_shift(axis,1.6),0.)

    def test_contact_risk_ignores_labels_and_has_neutral_reference(self):
        x = torch.randn(10,81)
        event = dict(eta=1.,mark=[-1.,0.,0.])
        def motor(history,commands):
            return commands.mean(1)*.1
        delta = torch.tensor([[0.,0.,0.],[.1,0.,.1],[0.,.1,.1]])
        obs,change = risk_features(x,torch.zeros(3),event,delta,motor)
        self.assertEqual(obs.shape,(3,16))
        self.assertTrue(obs.isfinite().all())
        torch.testing.assert_close(change[0],torch.zeros(3))
        event.update(terminal='paint',seed=123)
        other,_ = risk_features(x,torch.zeros(3),event,delta,motor)
        torch.testing.assert_close(other,obs)
        def predict(values):
            return torch.zeros(3,4)
        action,_ = select(predict,motor,x,torch.zeros(3),event,*delta[1:])
        torch.testing.assert_close(action,delta[0])
        self.assertEqual(event['choice'],'glimpse')

    def test_risk_scores_penalize_early_contact_and_respect_larger_hit_gain(self):
        pred = torch.tensor([[0.,4.,1.,0.],[0.,-4.,1.,0.],[0.,4.,1.,0.]])
        self.assertEqual(int(score(pred).argmax()),1)
        pred[2,0] = 3.
        self.assertEqual(int(score(pred).argmax()),2)

    def test_feedback_does_not_read_future_commands(self):
        model = Feedback().eval()
        x = torch.randn(5,43)
        changed = x.clone()
        changed[:,19:] = torch.randn(5,24)
        torch.testing.assert_close(model(x),model(changed),rtol=0,atol=0)

    def test_response_training_uses_only_past_observations(self):
        x = torch.zeros(14,81)
        y = torch.zeros(14,3)
        x[4:,80] = 1.
        y[3,2] = 1.6
        row = dict(x=x,y=y,valid=torch.ones(14,dtype=torch.bool))
        row['valid'][12] = False
        inputs,outputs = windows([row])
        self.assertEqual(inputs.shape,(1,43))
        self.assertEqual(inputs[0,:16].abs().sum(),0.)
        self.assertAlmostEqual(float(inputs[0,18]),1.6)
        torch.testing.assert_close(outputs[0],torch.tensor([0.,0.,.45]))

    def test_response_respects_saturation_and_can_abstain(self):
        def predict(past,commands):
            self.assertEqual(past.shape,(4,4))
            self.assertLessEqual(float(commands[...,2].max()),1.60001)
            return commands.mean(1)*.25
        x = torch.zeros(4,81)
        base = torch.tensor([0.,0.,1.6])
        axis = torch.tensor([1.,0.])
        delta,change = choose(predict,x,base,axis,1.,.4,5.7)
        self.assertGreater(float(delta[1]),0.)
        self.assertEqual(float(delta[2]),0.)
        self.assertEqual(float(change[2]),0.)
        neutral,_ = choose(predict,x,base,axis,1.,.08,5.7)
        torch.testing.assert_close(neutral,torch.zeros(3))
        _,limited = choose(predict,x,base,axis,1.,-.5,5.7,limited=True)
        self.assertLessEqual(float(limited[:2].norm()),.015)
        self.assertLessEqual(abs(float(limited[2])),1.3/60)
        self.assertLess(float(limited[2]),0.)

    def test_response_report_aligns_first_and_last_affected_ticks(self):
        a = dict(ack=list(range(12)),sensors=torch.zeros(12,15),timing=torch.zeros(12,6))
        b = dict(a,sensors=a['sensors'].clone(),timing=a['timing'].clone())
        b['sensors'][1:3,6] = -1.
        b['timing'][10:,4] = 1.
        row = response_change(a,b,dict(tick=1,response=[.1,0.,.1]))
        self.assertAlmostEqual(row['observed_pitch_rad'],DT)
        self.assertAlmostEqual(row['observed_travel_m'],DT)

    def test_fine_spin_requires_verified_rate_and_unmodified_exposure_cadence(self):
        self.assertEqual(worker_rate([{}]),60)
        self.assertEqual(worker_rate([{'worker_hz':120}]),120)
        with self.assertRaises(ValueError):
            worker_rate([{}, {'worker_hz':120}])
        episodes = [{'ack':[2,4]}]
        log = 'COLONY_LOCKSTEP_HZ 120\nPATCH_FRAME 2 0.1\nPATCH_FRAME 4 0.15'
        check_fine_spin(log,episodes)
        for bad in (log.replace('120','60'),log.replace('0.15','0.125'),log.splitlines()[0]):
            with self.assertRaises(ValueError):
                check_fine_spin(bad,episodes)

    def test_temporal_features_match_latest_observation(self):
        x = torch.randn(36,81)
        eta = torch.tensor(1.4)
        history = history_features(x,eta)
        self.assertEqual(history.shape,(20,16))
        torch.testing.assert_close(history[-1],features(x,eta))
        torch.testing.assert_close(history[0],features(x[:-19],eta+19*DT))
        torch.testing.assert_close(history_features(x[:1],eta)[0],features(x[:1],eta))
        net = network(True).eval()
        torch.testing.assert_close(net(history),net(history[None])[0])

    def test_report_checks_prefix_and_measures_tail(self):
        before = dict(task=dict(seed=1),ack=list(range(16)),terminal='miss',
                      sent=torch.ones(16,4),applied=torch.zeros(16,4),arm='glimpse')
        after = dict(before,arm='clock_early',sent=before['sent'].clone(),
                     clock_event=dict(tick=5,delta=[0.,0.,-.1],eta=1.,ready=True))
        after['sent'][5:,0] = .75
        unchanged = dict(after,clock_event=dict(after['clock_event'],delta=[0.,0.,0.]))
        with self.assertRaises(AssertionError):
            compare(before,unchanged)
        row = compare(before,after)
        self.assertEqual((row['base_full'],row['mean_abs_tail_change']),(9,.25))
        after['sent'][3,0] = .75
        with self.assertRaises(AssertionError):
            compare(before,after)
        with self.assertRaises(ValueError):
            compare(before,dict(after,task=dict(seed=2)))

    def test_no_intervention_requires_unchanged_swim(self):
        base = dict(task={},arm='memory_recovery',ack=[1],terminal='miss',
                    sent=torch.ones(1,4),applied=torch.zeros(1,4))
        new = dict(base,arm='clock_actor',clock_event=None)
        self.assertEqual(compare(base,new)['intervention'],0)
        with self.assertRaises(ValueError):
            compare(base,dict(new,terminal='paint'))

    def test_correction_sign_and_bounds(self):
        axis = torch.tensor([1.,0.])
        for sign in (1.,-1.):
            mark = torch.tensor([-math.cos(.5),sign*math.sin(.5),0.])
            delta = correction(mark,axis,5.,.4)
            self.assertGreater(sign*float(delta[2]),0.)
            self.assertLessEqual(abs(float(delta[2])),.22)
            self.assertLessEqual(float(delta[:2].abs().max()),.12)
            self.assertEqual(float(delta[0]),0.)

    def test_full_phase_keeps_lateral_aim_when_speed_cannot_increase(self):
        for sign in (-1.,1.):
            axis = torch.tensor([0.,sign])
            mark = torch.tensor([-math.cos(.32),0.,sign*math.sin(.32)])
            original = correction(mark,axis,5.,1.)
            turn = correction(mark,axis,5.,1.,full_phase=True)
            torch.testing.assert_close(turn[2],original[2])
            self.assertGreater(sign*float(turn[0]),sign*float(original[0]))
            self.assertAlmostEqual(float(turn[0]),sign*.12)
            self.assertEqual(float(turn[1]),0.)

    def plan(self,horizon):
        def predict(history,estimate):
            return torch.tensor(.8)
        predict.horizon = horizon
        with patch('autonomous.clock_control.restore',return_value=predict), \
             patch('autonomous.clock_control.fingerprint',return_value='digest'):
            return Approach(None,'parent',False)

    def test_horizon_freezes_and_tapers_once(self):
        for horizon in (1.,1.5):
            plan = self.plan(horizon)
            memory = SimpleNamespace(axis=[1.,0.])
            pace = SimpleNamespace(faceted=True,correction=SimpleNamespace(memory=memory))
            for i in range(21):
                x = torch.zeros(81)
                x[55] = 5.
                angle = 5*((i-20)*DT-.8)+.25
                x[64:66] = torch.tensor([-math.cos(angle),math.sin(angle)])
                plan.observe(i,x,torch.tensor(math.log1p(horizon+.1 if i<20 else horizon-.1)),pace)
            self.assertEqual(plan.event['tick'],20)
            base = torch.zeros(3)
            self.assertGreater(float(plan.apply(20,base)[2]),0.)
            plan.observe(21,x,torch.tensor(0.),pace)
            self.assertEqual(plan.event['tick'],20)
            torch.testing.assert_close(plan.apply(36,base),base)

    def test_abstains_without_visual_support(self):
        plan = self.plan(1.)
        plan.observe(0,torch.zeros(81),torch.tensor(0.),SimpleNamespace(correction=None))
        self.assertFalse(plan.event['ready'])
        base = torch.rand(3)
        self.assertIs(plan.apply(0,base),base)
