"""Deterministic optical, timing and offline first-touch checks."""
import itertools
import math
from types import SimpleNamespace as NS
import unittest

import numpy as np
import torch

from rotating_contact import ARMS,ORDER,ContactAim,first_crossing,options,schedules
from rotation_memory import HALF,RotationMemory,binocular_mark
from rotation_report import waits,launch_record,anticipated_hit
from propulsion_report import patch_history
from surface_aim import SurfaceAim,extrapolate,unit
from strategic import DT


class Memory(unittest.TestCase):
    def test_sparse_arc_through_gap(self):
        for speed in (-2.21,1.35):
            w = speed*unit(np.array([1.,-3.,2.]))
            n = unit(np.cross(w,[.2,.4,-.1]))
            m = RotationMemory()
            for j in (1,2,5,7,10,15,19,20):
                self.assertTrue(m.update(j,extrapolate(n,w,j*DT),.98))
            near,far = m.state(21),m.state(120)
            np.testing.assert_allclose(far[0],extrapolate(n,w,120*DT),atol=1e-6)
            np.testing.assert_allclose(far[1],w,atol=1e-6)
            self.assertGreater(far[2],near[2])
            self.assertIsNone(m.state(171))
            self.assertTrue(m.update(120,far[0],.9))
            np.testing.assert_allclose(m.state(130)[0],extrapolate(n,w,130*DT),atol=1e-6)

    def test_no_launch_from_one_sample(self):
        m = RotationMemory()
        n = np.array([-1.,0.,0.])
        self.assertFalse(m.update(0,n,.3))
        self.assertTrue(m.update(1,n,1.))
        self.assertFalse(m.update(1,n,1.))
        self.assertGreater(m.state(1)[3],.65)
        self.assertIsNone(m.state(7))
        for j in range(2,17):
            self.assertTrue(m.update(j,n,.99))
        np.testing.assert_array_equal(m.state(24)[1],np.zeros(3))
        self.assertFalse(m.update(17,-n,.99))
        self.assertEqual(m.last,16)
        self.assertFalse(m.update(18,-n,.99))
        self.assertTrue(m.update(19,-n,.99))
        self.assertEqual(len(m.samples),3)

    def test_rate_reversal(self):
        m = RotationMemory()
        n = np.array([-1.,0.,0.])
        w = np.array([0.,0.,2.])
        for j in range(1,36):
            m.update(j,extrapolate(n,w,min(j,32-j)*DT),1.)
        np.testing.assert_allclose(m.state(35)[1],-w,atol=.1)

    def test_spatial_stereo_agreement(self):
        rig = NS(focal=144.,camera=lambda pose,side:torch.eye(3))
        box = (127.5,127.5,35.)
        y,x = np.mgrid[:256,:256]-127.5
        k = 35./math.hypot(144.,35.)
        radius = 144.*k*math.sin(HALF)/(1.-k*math.cos(HALF))
        disk = np.where(np.hypot(x,y)<radius,20,198).astype(np.uint8)
        def find(right):
            return binocular_mark([disk,right],[box,box],rig,None,np.eye(3))
        self.assertIsNone(find(np.zeros_like(disk)))
        self.assertIsNone(find(np.roll(disk,16,axis=1)))
        n,q = find(disk)
        self.assertGreater(q,.84)
        self.assertGreater(-n[0],.99)

    def test_baseline_has_independent_expiry(self):
        a = SurfaceAim()
        a.center = np.ones(3)
        a.omega = np.ones(3)
        a.samples.append((2,np.array([-1.,0.,0.])))
        a.last_center = 5
        self.assertIsNotNone(a.motion(17))
        self.assertIsNone(a.motion(18))
        a.last_center = 52
        self.assertIsNotNone(a.motion(52))
        self.assertIsNone(a.motion(53))


class Launch(unittest.TestCase):
    def setUp(self):
        # A calibrated constant velocity response isolates scheduling from
        # neural motor variation. Check the real envelope in the motor suite.
        self.e = NS(speed=0.,delay=0,limit=1.,nominal=1.,yaw_limit=1.,side_current=0.,
                    side=0.,current=0.,scale=1.,measures={'stop_m':.22},
                    forecast=lambda u:np.nan_to_num(u)/1.6)
        self.r = np.array([2.,0.,0.])
        self.motion = np.array([1.,0.,0.]),np.array([0.,0.,1.]),.05,.03
        self.odom = NS(tick=40,R=np.eye(3),x=np.zeros(3))
        self.passage = NS(pilot=NS(envelope=self.e))
        self.c = NS(meta={},radius=.36)

    def test_early_expansion_and_coast(self):
        # Fixed clearance from the center, but changing reach of the surface.
        gap = np.array([[.565,.55,.54,.53,.52],[1.,.96,.93,.9,.88]])
        np.testing.assert_array_equal(first_crossing(gap,.36),[-1,-1])
        np.testing.assert_array_equal(first_crossing(gap,[.33,.39,.41,.44,.42]),[2,-1])

    def test_delayed_launch_recomputes_eta_and_aim(self):
        scores,eta,_,_,_,drive,delay,marks,_ = options(
            self.e,np.eye(3),self.r,.36,180,self.motion,locked=(2,20))
        self.assertEqual((drive[-1],delay[-1]),(2,20))
        self.assertAlmostEqual(eta[-1,0]-eta[0,0],1.)
        self.assertLess(marks[-1,0]@marks[0,0],.6)
        self.assertTrue(np.isfinite(scores[-1,0]))
        i,k = np.unravel_index(scores.argmax(),scores.shape)
        self.assertGreater(delay[i],20)
        self.assertGreater(eta[i,k],eta[0,k])
        self.assertGreater(marks[i,k]@np.array([-1.,0.,0.]),.9)
        _,_,reach = schedules(self.e,180,(2,100))
        self.assertAlmostEqual(reach[-1,99],0.)
        self.assertGreater(reach[-1,101],0.)

    def test_no_delayed_path_after_unavoidable_crossing(self):
        self.e.forecast = lambda u:np.ones_like(u)
        score,*_ = options(self.e,np.eye(3),self.r,.36,80,self.motion,(2,45))
        self.assertTrue(np.isneginf(score[-1]).all())
        self.assertTrue(np.isfinite(score[0]).all())

    def test_brake_replan_then_commit(self):
        a = ContactAim(True,True,335)
        a.anchor = self.r
        a.centers.extend([self.r]*5)
        a.guide(self.c,self.odom,self.passage)
        self.assertEqual(self.c.meta['holding_reason'],'reacquire')
        self.assertEqual(self.c.cost.argmin(),2)
        self.assertNotIn('deadline',self.c.meta)
        a.choose(self.odom,self.e,self.r,.36,180,self.motion,self.c.meta,.7)
        self.assertGreater(a.launch,self.odom.tick)
        self.assertGreater(a.meet,a.launch)
        self.odom.tick = a.launch
        a.next_check = a.launch+1
        a.guide(self.c,self.odom,self.passage)
        self.assertEqual(self.c.meta['strategy'],'launch')
        self.assertEqual(self.c.cost.argmin(),0)

    def test_limit_and_stopping_override(self):
        for remaining,margin,reason in [(2,1.,'time limit'),(180,.04,'inside stopping distance')]:
            a = ContactAim(False,True,335)
            a.choose(self.odom,self.e,self.r,.36,remaining,None,self.c.meta,margin)
            self.assertEqual(self.c.meta['release_reason'],reason)
            self.assertEqual(a.launch,self.odom.tick)


class Defaults(unittest.TestCase):
    def test_standalone_combined_controller(self):
        from propulsion_trial import rotation_controller,rotation_order
        spec = {}
        self.assertEqual(rotation_order(spec),('B',))
        self.assertEqual(spec['default_arm'],'B')
        c = rotation_controller(spec,'B',335)
        self.assertIsInstance(c.memory,RotationMemory)
        self.assertTrue(c.planning)
        self.assertEqual(c.limit,335)

    def test_study_and_legacy_remain_explicit(self):
        from propulsion_trial import rotation_controller,rotation_order
        spec = dict(rotation_study=True)
        self.assertEqual(rotation_order(spec),ORDER)
        for arm in 'RWB':
            c = rotation_controller(spec,arm,335)
            self.assertEqual((c.memory is not None,c.planning),ARMS[arm])
        old = dict(legacy_rotation=True)
        self.assertEqual(rotation_order(old),('VH','HV'))
        self.assertNotIn('arms',old)
        from open_water import run
        with self.assertRaisesRegex(ValueError,'legacy-rotation'):
            run(None,None,legacy_rotation=True,rotating=True,rotation_study=True)

    def test_budget_uses_unrounded_p95_and_preserves_50ms_physics(self):
        from control_budget import control_timing
        from tracker_control import CONTROL_BUDGET_MS
        from rotation_report import profile
        from compare_control import stats
        self.assertEqual(CONTROL_BUDGET_MS,85)
        self.assertEqual(DT,.05)
        self.assertTrue(control_timing([85.])['p95_within_budget'])
        self.assertFalse(control_timing([85.00001])['p95_within_budget'])
        samples = [81.]*19+[86.]
        report = profile([dict(control_ms=v,planning_ms=8.) for v in samples])
        self.assertTrue(report['p95_within_budget'])
        self.assertEqual(report['over_budget_pct'],5.)
        self.assertEqual(report['over80_pct'],100.)
        self.assertEqual(stats([np.column_stack((samples,samples))])['late'],1)


class Evidence(unittest.TestCase):
    def test_balanced_crossover(self):
        self.assertEqual(set(ARMS.values()),set(itertools.product([True,False],repeat=2)))
        for position in zip(*ORDER):
            self.assertEqual(set(position),set(ARMS))
        self.assertEqual(len({a+b for order in ORDER for a,b in zip(order,order[1:])}),12)

    def test_wait_needs_a_stop_then_real_thrust(self):
        data = [dict(wait=2<=i<12,power=i>=12,speed=1.,angle=130 if 1<i<16 else 24,
                     fix=i in (0,18)) for i in range(20)]
        self.assertFalse(waits(data))
        for p in data[8:12]:
            p['speed'] = 0.
        t, = waits(data)
        self.assertTrue(t['anticipated'] and t['reacquired'])
        self.assertAlmostEqual(t['back_s']-t['release_s'],.2)
        self.assertFalse(waits(data[:14]))

    def test_contact_prediction_distinguishes_thrust_from_commit(self):
        data = [dict(t=i*DT,wait=2<=i<12,power=i>=12,speed=0. if i<12 else 1.,
                     guide='launch' if i>=14 else 'holding',reason=None,release=14,deadline=18,
                     angle=130 if 1<i<16 else 24,fix=i in (0,18),age=i*DT,error=8.)
                for i in range(20)]
        result = dict(waits=waits(data),marked=True,schedule=launch_record(data,1.))
        self.assertAlmostEqual(result['schedule']['lead_s'],.1)
        self.assertAlmostEqual(result['schedule']['timing_error_s'],.1)
        self.assertTrue(anticipated_hit(result))
        data[14]['reason'] = 'time limit'
        result.update(schedule=launch_record(data,1.))
        self.assertIsNone(result['schedule']['timing_error_s'])
        self.assertFalse(anticipated_hit(result))

    def test_odometry_alone_cannot_certify_a_hold(self):
        data = [dict(wait=i<10,power=i>=10,speed=0.,travel=.45,
                     angle=130 if i<13 else 20,fix=True) for i in range(17)]
        self.assertFalse(waits(data))
        for p in data:
            p['travel'] = .02
        self.assertTrue(waits(data))

    def test_reject_nonrotation_study_before_loading(self):
        from open_water import run
        with self.assertRaisesRegex(ValueError,'rotating'):
            run(None,None,rotation_study=True,rotating=False)
        with self.assertRaisesRegex(ValueError,'hybrid-world'):
            run(None,None,rotation_study=True,rotating=True)

    def test_use_fitted_direction_for_forecast(self):
        rows = [dict(ack=2,prediction=dict(patch_normal=[0,1,0],memory_mark=[1,0,0],
                                          patch_omega=[0,0,0]))]
        self.assertAlmostEqual(patch_history(rows,{2:np.array([1.,0.,0.])})['forecast_error_deg'],0.)


if __name__=='__main__':
    unittest.main()
