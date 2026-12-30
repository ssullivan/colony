import unittest
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import numpy as np
from autonomous.intercept_models import Harmonic
from autonomous.intercept_time import timing
from autonomous.live import trial_limit, LIMIT
from autonomous.outer_split import long_panel,validate
from autonomous.slow_ramp import ramp
from autonomous.arrival_planner import appointment,joint_time
from types import SimpleNamespace
from autonomous.arc_bank import PlaneTrack
from autonomous.outer_memory import normal_at
from autonomous.outer_trial import render_slot
import sys
from unittest.mock import patch
from autonomous.policy import DT


class InterceptionModels(unittest.TestCase):
    def test_transfer_shapes(self):
        from autonomous.solid_trial import schedule,SHAPES
        from rotation_panel import tilt
        from spiky import validate_solid
        tasks=schedule(54136,[6.,1.6,12.5,25.5])
        self.assertEqual(len({t['seed'] for t in tasks}),24)
        for i in range(0,len(tasks),6):
            group=tasks[i:i+6]
            self.assertEqual({t['shape'] for t in group},set(SHAPES))
            self.assertEqual(len({(t['seed']%2**22,tilt(t['seed']),t['mode'][-1]) for t in group}),1)
        for shape,xyz in [(197,[-42.5,38,30]),(198,[-25.,7.,10.5]),(199,[-25.,25.5,34.])]:
            point=np.array(xyz)
            mark=np.array([-1.,0.,0.])
            validate_solid(shape,point,point,mark)
            with self.assertRaises(ValueError):
                validate_solid(shape,point*.7,point*.7,mark)
            with self.assertRaises(ValueError):
                validate_solid(shape,None,point,mark)

    def test_default_launcher_panel(self):
        from open_water import speed_cases
        from autonomous.rotate import schedule
        seeds=speed_cases(10734203,1,set())
        fixed=schedule(seeds)
        self.assertEqual([r['mode'] for r in fixed],['spin0','spin1','spin2','spin3'])
        self.assertEqual({trial_limit(t) for t in fixed},{1355})
        moves=schedule(seeds,period=25.5,path='diagonal')
        self.assertEqual({t['mode'] for t in moves},{'varSpinD'})
        self.assertEqual({t['seed']&2 for t in moves},{0,2})
        self.assertEqual(len({t['seed'] for t in moves}),4)
        self.assertEqual({trial_limit(t) for t in schedule(seeds,10.75)},{215})
        with self.assertRaises(ValueError):
            schedule(seeds,period=25.6)
        with self.assertRaises(ValueError):
            schedule(seeds,path='vertical')

    def test_reserve_backs_out_after_a_skipped_turn(self):
        from autonomous.phase_guard import reserve_speed
        self.assertLess(reserve_speed(.9,.55,5.),0.)
        self.assertAlmostEqual(reserve_speed(1.85,0.,4.),0.)
        self.assertGreater(reserve_speed(3.,0.,3.),0.)
        self.assertLess(reserve_speed(3.,0.,6.),reserve_speed(3.,0.,3.))

    def test_lead_bearing(self):
        from autonomous.lead_control import bearing
        from autonomous.paint import NOSE
        offsets=np.array([np.zeros(7),np.arange(7)*.1])
        still=np.zeros(2)
        aim=bearing(offsets,still,1.-NOSE,1.25)
        np.testing.assert_allclose(aim,[0.,math.atan(.25)])
        np.testing.assert_allclose(bearing(-offsets,still,1.-NOSE,1.25),-aim)
        self.assertGreater(bearing(offsets,still,1.-NOSE,1.25,1.)[1],aim[1])
        self.assertTrue(np.isfinite(bearing(offsets,still,.02,.45,1.5,.32)).all())
        self.assertLess(bearing(offsets,np.array([0.,.2]),1.-NOSE,1.25)[1],aim[1])
        self.assertTrue(np.isfinite(bearing(offsets,still,0.,0.)).all())

    def test_lead_sources(self):
        from autonomous.outer_trial import policy_sources
        self.assertEqual(set(policy_sources(['axial']))|{'lead_control'},
                         set(policy_sources(['bearing','hybrid'])))
        self.assertNotIn('lead_control',policy_sources(['anchor','axial']))
        self.assertEqual(set(policy_sources(['bearing']))|{'phase_guard'},
                         set(policy_sources(['guard','coast'])))

    def test_mixed_periods_and_budget(self):
        from autonomous.outer_split import mixed_panel,MIXED_PERIODS
        panels=mixed_panel(534218,24)
        validate(panels,24)
        from autonomous.outer_trial import select
        spec={'panels':panels}
        all_cases=select(spec,'mixed','all','rotating',0,[0])
        self.assertEqual(select(spec,'mixed','slow','assigned',0,[0]),
                         [t for t in all_cases if t['group']=='slow'])
        self.assertEqual({t['spin'][0] for t in panels['mixed']},set(MIXED_PERIODS))
        self.assertEqual({trial_limit(t)*DT for t in panels['mixed']},{67.75})
        with self.assertRaises(ValueError):
            mixed_panel(534218,8)
        paired=mixed_panel(534218,48)
        validate(paired,48)
        cases=select({'panels':paired},'mixed','all','rotating',0,[0])
        for period in MIXED_PERIODS:
            a,b=[case for case in cases if case['spin'][0]==period]
            self.assertNotEqual(a['mode'],b['mode'])
            self.assertNotEqual(a['seed']&2,b['seed']&2)

    def test_hold_replay_dependencies(self):
        from autonomous.outer_trial import policy_sources
        from autonomous.hold_control import motion,HoldMotion
        self.assertIs(motion('axial'),HoldMotion)
        self.assertEqual(set(policy_sources(['anchor']))|{'hold_control'},
                         set(policy_sources(['commit'])))
        self.assertNotIn('hold_control',policy_sources(['adaptive']))

    def test_signed_plane_fits_tilted_arcs(self):
        for seconds in (1.3,1.85,4.,8.,15.,25.5):
            for tilt in (-75,-20,30,65):
                m=PlaneTrack()
                axis=np.array([math.cos(math.radians(tilt)),math.sin(math.radians(tilt))])
                for i in range(round(1.15*seconds/DT)):
                    phi=i*DT*math.tau/seconds-.47
                    n=np.r_[-math.cos(phi),axis*math.sin(phi)]
                    m.advance(n if n[0]<-.83 else None)
                np.testing.assert_allclose(normal_at(m,0.),n,atol=1.e-5)
                self.assertAlmostEqual(m.rate,math.tau/seconds,places=4)

    @unittest.skipUnless(sys.platform=='win32','Windows simulation worker')
    def test_render_lock_release(self):
        with TemporaryDirectory() as temp, patch('mmap.mmap') as region:
            region.return_value.__enter__.return_value=bytes(4)
            for _ in range(2):
                with render_slot(Path(temp)):
                    self.assertTrue((Path(temp)/'.outer-render.lock').is_file())

    def test_appointment_rolls_and_honors_deadline(self):
        track=SimpleNamespace(phase=[1.,0.],rate=math.tau/20.)
        self.assertIsNone(appointment(track,16.75,3.,None))
        self.assertAlmostEqual(appointment(track,67.75,3.,None),20.)
        self.assertIsNone(appointment(track,1.,3.,None))

    def test_joint_center_and_side(self):
        track=SimpleNamespace(phase=[math.cos(-.55),math.sin(-.55)],rate=.55,
                              axis=np.array([1.,0.]))
        offsets=np.zeros((2,7))
        args=(track,1.,1.,.18,offsets,np.zeros(2),np.zeros(2),5.)
        t,v,error=joint_time(*args)
        self.assertLess(abs(t-1.),.05)
        self.assertLess(error,.025)
        self.assertLess(abs(v-1.),.07)
        offsets[1]=.35
        self.assertLess(joint_time(*args)[0],t)
        self.assertIsNone(joint_time(*args[:-1],.05))

    def test_lost_sinusoid(self):
        for cycle in (5.37,6.7,7.45):
            bank=Harmonic()
            def truth(t):
                return np.array([.71,-.82])+np.array([.4,-.5])*math.sin(.21+math.tau*t/cycle)
            for i in range(180):
                bank.update(truth(i*DT))
            for i in range(180,245):
                pred=bank.update(None)
            for j in (0,2,4,6):
                np.testing.assert_allclose(pred[j],truth(244*DT+.5*j),atol=.04)

    def test_fixed_and_empty(self):
        bank=Harmonic()
        self.assertIsNone(bank.update(None))
        for _ in range(80):
            pred=bank.update([.8,.55])
        np.testing.assert_allclose(pred[0],[.8,.55])

    def test_long_budget(self):
        spec=long_panel(82519,8)
        validate(spec,8)
        tasks=spec['endurance']
        self.assertEqual({trial_limit(t)*DT for t in tasks},{67.75})
        self.assertTrue(all(trial_limit(t)*DT>=2*t['spin'][0]+LIMIT*DT for t in tasks))
        self.assertEqual(trial_limit({}),335)
        tasks[0]['limit_ticks']=335
        with self.assertRaises(ValueError):
            validate(spec,8)

    def test_early_failure_cannot_win(self):
        rows=[]
        for a,times in [('adaptive',[10.,12.]),('new',[1.,8.])]:
            for i,t in enumerate(times):
                rows.append(dict(arm=a,family=i,mode='spinTilt',mask=0,hit=int(t>1),
                                 seconds=t,timeout=0))
        group=timing(rows,40.)['new']
        self.assertEqual(group['saved_s'],-13.)
        self.assertEqual(group['common_saved_s'],4.)
        self.assertEqual(group['success_by_s']['8.0'],1)
        with self.assertRaises(ValueError):
            timing(rows[:-1],40.)

    def test_ramp_changes_after_five(self):
        fixed=ramp(12.,12.,800)
        changed=ramp(12.,6.,800)
        np.testing.assert_allclose(fixed[:101],changed[:101])
        self.assertGreater(np.linalg.norm(changed[220]-fixed[220]),1.)
        np.testing.assert_allclose(np.linalg.norm(changed,axis=1),1.)


if __name__=='__main__':
    unittest.main()
