"""Regression checks for first contact and the optional adaptive planner."""
from pathlib import Path
from types import SimpleNamespace as NS
import tempfile
import unittest
import numpy as np
import torch

from arrival import ArrivalNet, DT, encounters, restore, PARENTS, VERSION
from arrival_planner import ArrivalDecision, at_entry, clock_forecast, distances, fit_disk, paths, window
from arrival_report import phase_error, summarize
from arrival_planner import size_forecast, wait_budget
from propulsion_trial import rotation_ticks
from propulsion_report import outline_check
from intercept_motion import Pulse
from surface_aim import extrapolate


class ArrivalTests(unittest.TestCase):
    def test_first_crossing_beats_closer_later_pass(self):
        fish = np.zeros((1,8,3))
        fish[0,:,0] = [.2,.4,.5,.3,.2,.5,.9,1.]
        x,k,normal = encounters(fish,np.array([1.,0.,0.]),.4,False,0.,0.)
        self.assertEqual(k[0],2)
        self.assertAlmostEqual(x[0,9],.13,places=5)
        self.assertAlmostEqual(x[0,8],-.04,places=5)
        np.testing.assert_allclose(normal,[[-1.,0.,0.]])

    def test_expansion_can_hit_before_launch(self):
        fish = np.zeros((1,4,3))
        point = np.array([.41,0.,0.])
        self.assertEqual(encounters(fish,point,.2,False,0.,0.)[0][0,13],0)
        z,k,_ = encounters(fish,point,[.2,.4,.37,.2],False,0.,0.)
        self.assertEqual(k[0],1)
        self.assertEqual(z[0,13],1)
        self.assertLess(z[0,9],.1)

    def test_ring_hole_and_tube(self):
        fish = np.zeros((2,10,3))
        fish[:,:,0] = np.linspace(.2,1.1,10)
        fish[1,:,1] = .78*.425
        point = np.array([1.,0.,0.])
        z,k,normal = encounters(fish,point,.425,True,.15,.1)
        np.testing.assert_array_equal(z[:,13],[0,1])
        self.assertTrue(np.isfinite(normal).all())
        self.assertEqual(encounters(fish,point,.425,False,0.,0.)[0][0,13],1)

    def test_slow_turn_extension_and_wait_limit(self):
        self.assertEqual(rotation_ticks(16.75),335)
        self.assertEqual(rotation_ticks(10.75),215)
        for invalid in (0.,float('nan'),11.01):
            with self.assertRaises(ValueError):
                rotation_ticks(invalid)
        self.assertEqual(wait_budget(2.,.6,1.4,32),0.)
        self.assertAlmostEqual(wait_budget(2.,.6,1.4,152),7.6-2./.85-.25)

    def test_report_keeps_both_deadlines(self):
        row = dict(touched=1,success=1,latency=[60.],obstacles=0,all_obstacles=0,
                   touched_by_215=0,marked_by_215=0,arrival_ticks=1)
        report = summarize([row,dict(row,touched_by_215=1,marked_by_215=1)])
        self.assertEqual(report['success'],2)
        self.assertEqual(report['marked_by_215'],1)

    def test_report_does_not_treat_timeout_as_zero_error(self):
        self.assertIsNone(phase_error(dict(path='medium',touch_radius_cm=None)))
        self.assertAlmostEqual(phase_error(dict(path='pulse',touch_radius_cm=20.)),0.)
        self.assertAlmostEqual(phase_error(dict(path='pulse',touch_radius_cm=42.5)),1200.)
        self.assertAlmostEqual(phase_error(dict(path='medium',touch_radius_cm=20.)),600.)

    def test_minimum_and_both_medium_crossings(self):
        clock = Pulse()
        for t in np.arange(0.,4.81,DT):
            clock.observe(t,.31+.11*np.sin(2*np.pi*t/2.4),.9)
        t = np.array([.1,1.2,1.8,2.4])
        radius,delay = clock_forecast(clock,4.8,t,'minimum')
        self.assertAlmostEqual(radius[2],.2,places=3)
        self.assertAlmostEqual(delay[2],0.,places=3)
        _,delay = clock_forecast(clock,4.8,t,'medium')
        np.testing.assert_allclose(delay[[0,1,3]],[-.1,0.,0.],atol=.001)
        self.assertAlmostEqual(abs(delay[2]),.6,places=3)
        self.assertIsNone(clock_forecast(clock,6.6,t,'minimum'))

    def test_interpolated_entry_precedes_sampled_window(self):
        # Target reaches requested phase at 0.15 s, hull arrives at 0.11 s.
        self.assertAlmostEqual(at_entry(0.,2,.11),.04)
        self.assertAlmostEqual(at_entry(-.07,2,.11),-.03)

    def test_size_fallback_requires_fresh_periodic_evidence(self):
        clock,tracker = Pulse(),Pulse()
        t = np.array([.1,.2])
        for now in np.arange(0.,4.81,DT):
            tracker.observe(now,.31+.11*np.sin(2*np.pi*now/2.4),.9)
        curve,source,_ = size_forecast(clock,tracker,4.8,t,'medium')
        self.assertEqual(source,'tracker')
        self.assertEqual(len(curve[0]),2)
        self.assertEqual(size_forecast(tracker,tracker,4.8,t,'medium')[1],'outline')
        self.assertIsNone(size_forecast(clock,tracker,5.6,t,'medium'))
        tracker.quality = .4
        self.assertIsNone(size_forecast(clock,tracker,4.8,t,'medium'))

    def test_window_sign_matches_rotating_normal(self):
        target = np.array([[-1.,0.,0.]])
        for omega in (np.array([0.,0.,1.2]),np.array([0.,-2.,0.])):
            marks = extrapolate(target[0],omega,np.array([-.15,.22]))
            delay,width = window(np.repeat(target,2,0),marks,omega)
            np.testing.assert_allclose(delay,[.15,-.22],atol=1.e-6)
            self.assertGreater(width,0.)

    def test_diameter_audit_requires_unique_central_matches(self):
        good = [125.,120.,21.,.65,0.]
        edge = [45.,120.,21.,.7,0.]
        p = dict(observation=[2.,0.,0.],shape_in_frame=True,observed_radius=.29,disk_radius=.31)
        rows = [dict(ack=1,prediction=dict(p,peaks=pair)) for pair in
                ([[good],[good]],[[edge],[good]],[[good,edge],[good]])]
        stats = outline_check(rows,{1:np.array([0.,0.,0.,200.,0.,0.])},{1:[30.]})
        self.assertEqual(stats['overall']['frames'],3)
        self.assertEqual(stats['central_by_diameter_px'],{40:dict(frames=1,fitted=1)})

    def test_binocular_size_requires_two_good_limbs(self):
        rig = NS(focal=140.,baseline=.06,camera=lambda pose,side:torch.eye(3))
        odom = NS(rig=rig,pose=None,x=np.zeros(3),R=np.eye(3))
        c = NS(meta=dict(observation=[2.12,0.,.02],observed_radius=.32,shape_in_frame=True))
        y,x = np.indices((256,256))
        eyes = [np.uint8(np.hypot(x-127.5+side*2.1,y-127.5)<22.7)*225 for side in (-1,1)]
        self.assertAlmostEqual(fit_disk(c,odom,eyes),.32,delta=.012)
        self.assertIsNone(fit_disk(c,odom,[eyes[0],np.zeros_like(eyes[0])]))
        c.meta['shape_in_frame'] = False
        self.assertIsNone(fit_disk(c,odom,eyes))

    def test_neural_outputs_are_trainable_and_bounded(self):
        net = ArrivalNet()
        x = torch.randn(39,14)
        odds,offset = net(x)
        self.assertTrue(torch.all(offset.abs()<=.45))
        utility = net.utility(x,offset,offset.new_full((39,),.1),offset.new_full((39,),.2))
        (odds+offset+utility).sum().backward()
        self.assertTrue(all(p.grad is not None and torch.isfinite(p.grad).all()
                            for p in net.parameters()))

    def test_parent_verification_and_frozen_load(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'arrival.pt'
            spec = {k:k+'-hash' for k in PARENTS}
            torch.save(dict(meta=dict(version=VERSION,parents=spec),weights=ArrivalNet().state_dict()),p)
            net,_ = restore(p,spec)
            self.assertFalse(any(t.requires_grad for t in net.parameters()))
            with self.assertRaisesRegex(ValueError,'surge'):
                restore(p,dict(spec,surge='other'))

    def test_pulse_shortfall_uses_only_sent_thrust(self):
        decision = ArrivalDecision(ArrivalNet())
        e = NS(forecast=lambda req:np.nan_to_num(req,nan=.5),speed=.7,delay=2,commands=[.3])
        decision.last_launch = 3
        loss = decision.execution(e,4)
        self.assertGreater(loss,0.)
        raw,corrected = distances(e,50),distances(e,50,loss)
        self.assertLess(corrected[0,-1],raw[0,-1])
        np.testing.assert_allclose(corrected[:,:3],raw[:,:3])
        np.testing.assert_allclose(corrected[3,:32],raw[3,:32])
        self.assertLess(decision.execution(e,5),loss)

    def test_distinct_launches_and_guarded_activation(self):
        def forecast(requests):
            return np.nan_to_num(requests,nan=.5)
        e = NS(forecast=forecast,speed=.7,delay=1,limit=1.6,current=0.,scale=1.,yaw_limit=1.,nominal=1.4)
        target = np.tile([1.5,0.,0.],(80,1))
        fish,_,_ = paths(e,np.array([1.,0.,0.]),target,.4*np.ones(80),False,None)
        self.assertEqual(fish.shape,(39,80,3))
        self.assertGreater(fish[0,8,0],fish[-1,8,0])
        decision = ArrivalDecision(ArrivalNet())
        odom = NS(tick=0,R=np.eye(3),x=np.zeros(3))
        c = NS(objective='pursuit',radius=.4,goal=None,ring=False)
        passage = NS(pilot=NS(envelope=e),crossing=None)
        strategy = NS(obs=[])
        for i in range(6):
            odom.tick = i
            c.meta = dict(observation=target[0],age=.0,position=target[0],target_knots=target[:10])
            decision.guide(c,odom,passage,None,strategy)
        self.assertIsNone(passage.crossing)
        c.goal = target[0]
        decision.guide(c,odom,passage,None,strategy)
        self.assertEqual(len(c.cost),5)
        self.assertEqual(c.meta['arrival']['candidates'],39)
        self.assertTrue(np.isfinite(c.cost).all())
        self.assertEqual(passage.crossing[6],np.argmin(c.cost))
        odom.tick += 20
        c.meta = {}
        passage.crossing = None
        decision.guide(c,odom,passage,None,strategy)
        self.assertIsNone(passage.crossing)


if __name__=='__main__':
    unittest.main()
