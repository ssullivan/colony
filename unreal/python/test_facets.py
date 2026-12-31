import math
import unittest
import numpy as np
import torch
from autonomous.facet_control import approach_speed, proposal, stereo_radius
from autonomous.facet_memory import FaceTrack
from autonomous.facets import FacetReader
from autonomous.paint import RADIUS
from autonomous.policy import DT


class TestFacets(unittest.TestCase):
    def test_advance_uses_lateral_velocity_in_paint_direction(self):
        from autonomous.facet_control import velocity_advance
        axis = np.array([1.,0.])
        self.assertEqual(velocity_advance(None,axis),0.)
        for speed,expected in [(-.2,0.),(.08,.019),(.3,.038)]:
            crossing = (None,torch.tensor([.45,speed]))
            self.assertAlmostEqual(velocity_advance(crossing,axis),expected)
            self.assertAlmostEqual(velocity_advance(crossing,axis,7.),.075)
            self.assertAlmostEqual(velocity_advance(crossing,axis,6.65),(.075+expected)/2)

    def test_first_contact_in_swimmer_frame(self):
        from autonomous.cube_approach import hull_position
        s = math.sqrt(.5)
        pose = np.array([1.,10.,20.,5.,8.,10.,5.,0.,0.,s,s])
        np.testing.assert_allclose(hull_position(np.array([-2.,4.,0.]),pose),
                                   [14.,0.,0.],atol=1.e-6)
        pose[-1] = 0.
        with self.assertRaises(ValueError):
            hull_position(np.zeros(3),pose)

    def test_terminal_turn_preserves_cross_axis(self):
        from autonomous.facet_control import terminal_turn
        rates = torch.tensor([.6,-.2])
        axis = np.array([1.,0.])
        for t in (.5,-.21):
            self.assertIs(terminal_turn(rates,axis,t,.95),rates)
        torch.testing.assert_close(terminal_turn(rates,axis,.1,-1.15),torch.tensor([.6,-1.15]))
        torch.testing.assert_close(terminal_turn(rates,-axis,.325,.8),torch.tensor([.6,-.5]))

    def test_edge_offset_preserves_lead_and_shortens_corner(self):
        from autonomous.lead_control import short_edge
        for axis in (np.array([.6,.8]),np.array([-.8,.6]),np.array([0.,-1.])):
            offset = short_edge(axis)
            self.assertAlmostEqual(offset@axis,.22)
            cross = offset-.22*axis
            self.assertLessEqual(np.linalg.norm(cross),.100001)
            self.assertGreaterEqual(abs(.42*axis+cross).max(),abs(.42*axis).max())
            np.testing.assert_allclose(short_edge(-axis),-offset)

    @staticmethod
    def slow_approach():
        from types import SimpleNamespace
        from autonomous.facet_control import FacetPace
        pace = FacetPace.__new__(FacetPace)
        pace.gap = np.float64(1.48)
        memory = FaceTrack()
        memory.tick = memory.last = 40
        memory.rate = .5
        memory.history.extend([(10,), (40,)])
        memory.phase = np.array([math.cos(.65),-math.sin(.65)])
        drive = SimpleNamespace(memory=memory,remaining=40.,elapsed=2.+DT,feedback=.02)
        return pace,drive,dict(closing=0.,delay_ticks=0)

    def test_slow_launch_holds_crossing_through_occlusion(self):
        pace,drive,trace = self.slow_approach()
        self.assertGreater(pace.slow_request(drive,trace),0.)
        self.assertEqual(trace['mode_sync'],'cross')
        self.assertIs(type(trace['phase_time']),float)
        arrival = drive.arrival
        self.assertGreater(arrival,3.3)
        drive.memory.rate = None
        drive.elapsed += 1.2
        self.assertGreater(pace.slow_request(drive,trace),1.)
        self.assertEqual(arrival,drive.arrival)
        drive.elapsed += 1.
        self.assertIsNone(pace.slow_request(drive,trace))
        self.assertIsNone(pace.crossing_time)

    def test_diagonal_path_compensates_for_sideways_drift(self):
        from autonomous.facet_control import diagonal_path
        offsets = torch.zeros((2,7))
        offsets[0,3:5] = torch.tensor([2.,3.])
        lat = torch.tensor([1.,0.])
        crossing = offsets,lat,None,None
        self.assertAlmostEqual(diagonal_path(crossing,1.5,1.75),math.hypot(1.65,2.34)-.15,places=6)
        self.assertEqual(diagonal_path(None,1.5,1.75),1.5)
        self.assertAlmostEqual(diagonal_path(crossing,1.5,7.),math.hypot(1.65,.16)-.15,places=6)

    def test_diagonal_launch_uses_anticipated_position(self):
        for offset,mode in ((0.,'stage'),(2.5,'cross')):
            pace,drive,trace = self.slow_approach()
            pace.slow_arm = 'diagonal'
            pace.speed = 0.
            pace.crossing = torch.tensor([[0.]*7,[offset]*7]),torch.zeros(2),None,None
            drive.memory.rate = .25
            command = pace.slow_request(drive,trace)
            self.assertEqual(trace['mode_sync'],mode)
            self.assertEqual(pace.diagonal,mode=='cross')
            if pace.diagonal:
                self.assertGreater(command,.7)

    def test_slow_launch_waits_only_when_time_remains(self):
        pace,drive,trace = self.slow_approach()
        drive.memory.last -= 20
        self.assertAlmostEqual(pace.slow_request(drive,trace),0.)
        self.assertTrue(drive.holding)
        self.assertIsNone(drive.arrival)
        self.assertEqual(trace['mode_sync'],'stage')
        drive.remaining = 2.
        self.assertIsNone(pace.slow_request(drive,trace))
        drive.remaining = 40.
        drive.memory.rate = 2.
        self.assertIsNone(pace.slow_request(drive,trace))

    def test_speed_student_only_takes_control_at_launch(self):
        from unittest.mock import Mock
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'student_speed'
        pace.crossing_model = Mock(return_value=.81)
        drive.memory.last -= 20
        self.assertAlmostEqual(pace.slow_request(drive,trace),0.)
        pace.crossing_model.assert_not_called()
        drive.memory.last += 20
        self.assertEqual(pace.slow_request(drive,trace),.81)
        pace.crossing_model.assert_called_once_with(pace.gap,trace['phase_time'],trace)
        self.assertEqual(trace['mode_sync'],'cross')

    def test_revise_uses_a_single_measurement_and_persists_during_occlusion(self):
        from autonomous.launch_error import TICKS
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'revise'
        drive.memory.axis = np.array([.8,-.6])
        trace.update(rate=.5,side=.3,sigma=.1,window_s=.1)
        for _ in range(TICKS):
            pace.slow_request(drive,trace)
            self.assertEqual(trace['shift_m'],0.)
            drive.elapsed += DT
        arrival = drive.arrival
        pace.slow_request(drive,trace)
        self.assertAlmostEqual(trace['shift_m'],.18)
        self.assertAlmostEqual(trace['crossing_lead'],.22)
        np.testing.assert_allclose(pace.transverse,[-.108,.144])
        trace['window_s'] = None
        drive.elapsed += DT
        drive.memory.rate = None
        pace.slow_request(drive,trace)
        self.assertEqual(drive.arrival,arrival)
        self.assertAlmostEqual(trace['shift_m'],.18)
        drive.elapsed += 3.
        self.assertIsNone(pace.slow_request(drive,trace))
        self.assertIsNone(pace.transverse)

    def test_follow_rechecks_a_late_sighting_after_the_first_clear_forecast(self):
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'follow'
        drive.memory.axis = np.array([1.,0.])
        trace.update(rate=.5,side=.3,sigma=.1,window_s=1.4)
        for _ in range(14):
            pace.slow_request(drive,trace)
            self.assertEqual(trace['shift_m'],0.)
            drive.elapsed += DT
        trace['window_s'] = -.5
        pace.slow_request(drive,trace)
        self.assertAlmostEqual(trace['shift_m'],.225)

    def test_inbound_glimpse_requires_consecutive_centering_motion(self):
        from autonomous.facet_control import inbound_glimpse
        memory = FaceTrack()
        memory.tick = 260
        for i in range(4):
            angle = .27-.018*i
            memory.history.append((257+i,-math.cos(angle),0.,math.sin(angle)))
        self.assertTrue(inbound_glimpse(memory))
        memory.tick += 1
        self.assertFalse(inbound_glimpse(memory))
        memory.tick -= 1
        memory.rate = .3
        self.assertFalse(inbound_glimpse(memory))
        memory.rate = None
        memory.history[-1] = (260,-math.cos(.32),0.,math.sin(.32))
        self.assertFalse(inbound_glimpse(memory))

    def test_inbound_launch_uses_only_unresolved_nearby_cube(self):
        for shape,launch in [(2,True),(1,False)]:
            pace,drive,trace = self.slow_approach()
            pace.glimpse = True
            pace.slow_arm = 'horizon'
            pace.initial_shape = shape
            m = drive.memory
            m.tick,m.rate = 260,None
            m.history.clear()
            for i in range(4):
                angle = .27-.018*i
                m.history.append((257+i,-math.cos(angle),0.,math.sin(angle)))
            request = pace.slow_request(drive,trace)
            if launch:
                self.assertGreater(request,1.)
                self.assertEqual(trace['mode_sync'],'cross')
            else:
                self.assertIsNone(request)

    def test_cube_angles_preserve_sign_and_recover_contact_error(self):
        from autonomous.cube_approach import contact_angles
        before = np.array([-math.cos(.5),-math.sin(.5),0.])
        mark = np.array([-1.,0.,0.])
        for along,across in [(-.2,.4),(.5,-.1),(0.,0.)]:
            point = 42.5*np.array([-math.cos(along)*math.cos(across),
                                   math.sin(along)*math.cos(across),-math.sin(across)])
            np.testing.assert_allclose(contact_angles(before,mark,point),np.degrees([along,across]))
            angle = np.arccos(mark@point/np.linalg.norm(point))
            self.assertAlmostEqual(math.cos(angle),math.cos(along)*math.cos(across))
        with self.assertRaises(ValueError):
            contact_angles(mark,mark,point)

    def test_continuity_preserves_fast_reversals(self):
        m = FaceTrack()
        m.continuity = True
        t = np.array([-1.,-.95,-.1,0.])
        self.assertEqual(len(m.arcs(t,.28*t)),1)
        self.assertEqual(len(m.arcs(t,np.array([.6,.75,-.7,-.55]))),2)
        self.assertEqual(len(m.arcs(t*3,.28*t)),2)

    def test_horizon_limits_late_cube_correction(self):
        pace,drive,trace = self.slow_approach()
        pace.initial_shape = 2
        pace.slow_arm = 'horizon'
        pace.crossing_time = 3.2
        pace.revise_tick = 6
        drive.memory.axis = np.array([0.,1.])
        trace.update(rate=1.,side=.4,sigma=.1,window_s=.1)
        pace.slow_request(drive,trace)
        np.testing.assert_allclose(pace.transverse,[.51,0.])
        self.assertAlmostEqual(trace['crossing_lead'],.34)

    def test_horizon_delays_only_on_a_precise_early_forecast(self):
        pace,drive,trace = self.slow_approach()
        pace.initial_shape = 2
        pace.slow_arm = 'horizon'
        pace.crossing_time = 2.7
        pace.revise_tick = 17
        drive.memory.axis = np.array([0.,1.])
        trace.update(rate=1.,side=.4,sigma=.3,window_s=.9)
        pace.slow_request(drive,trace)
        self.assertIsNone(pace.transverse)
        trace['sigma'] = .1
        pace.slow_request(drive,trace)
        np.testing.assert_allclose(pace.transverse,[-.16,0.])
        self.assertAlmostEqual(trace['crossing_lead'],-.12)

    def test_retry_limits_braking_to_one_unreachable_turn_with_budget(self):
        for used,remaining,expected in [(False,40.,'retry'),(False,9.,'cross'),(True,40.,'cross')]:
            pace,drive,trace = self.slow_approach()
            pace.slow_arm = 'retry'
            pace.crossing_time = 3.2
            pace.retried = used
            pace.revise_tick = 6
            drive.memory.axis = np.array([0.,1.])
            drive.remaining = remaining
            trace.update(rate=1.,side=.3,sigma=.1,window_s=.3)
            speed = pace.slow_request(drive,trace)
            self.assertEqual(trace['mode_sync'],expected)
            if expected=='retry':
                self.assertTrue(pace.retried)
                self.assertIsNone(pace.crossing_time)
                self.assertLess(speed,0.)

    def test_long_arc_rejects_brief_false_half_turn(self):
        m = FaceTrack()
        m.sustained = m.long_arc = m.relock = True
        for i in range(270):
            phi = .25*(i if i<100 else i-240)*DT-.5
            m.advance(np.array([-math.cos(phi),math.sin(phi),0.]) if i<80 or 240<=i<254 else None)
        self.assertEqual(m.last,79)
        self.assertAlmostEqual(m.rate,.25)

    def test_short_consistent_return_can_confirm_a_long_turn(self):
        m = FaceTrack()
        m.sustained = m.long_arc = m.relock = True
        for i in range(506):
            phi = math.tau*i/500-.5
            m.advance(np.array([-math.cos(phi),math.sin(phi),0.]) if i<80 or i>=500 else None)
        self.assertEqual(m.last,505)
        self.assertAlmostEqual(m.rate,math.tau/(500*DT))
        self.assertLess(m.sigma(1.),.1)

    def test_lagging_approach_can_keep_steering_for_a_bounded_time(self):
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'finish_pass'
        pace.crossing_time = 1.4
        pace.gap = .6
        self.assertAlmostEqual(pace.slow_request(drive,trace),1.4)
        self.assertGreater(drive.arrival,drive.elapsed)
        drive.elapsed += 1.
        self.assertIsNone(pace.slow_request(drive,trace))
        self.assertIsNone(pace.crossing_time)

    def test_timing_margin_uses_forecast_and_freezes_at_launch(self):
        for spread,lead in ((.10,0.),(.28,.11),(.7,.25)):
            pace,drive,trace = self.slow_approach()
            pace.slow_arm = 'margin'
            drive.memory.sigma = lambda t: spread*drive.memory.rate
            pace.slow_request(drive,trace)
            self.assertAlmostEqual(trace['crossing_lead'],lead)
            original = drive.arrival
            drive.memory.sigma = lambda t: 1.
            drive.elapsed += DT
            pace.slow_request(drive,trace)
            self.assertAlmostEqual(trace['crossing_lead'],lead)
            self.assertEqual(original,drive.arrival)

    def test_short_first_arc_defers_only_with_time_for_another_turn(self):
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'margin'
        drive.memory.history.popleft()
        drive.memory.history.appendleft((27,))
        self.assertAlmostEqual(pace.slow_request(drive,trace),0.)
        self.assertTrue(drive.holding)
        drive.remaining = 6.
        pace.slow_request(drive,trace)
        self.assertEqual(trace['mode_sync'],'cross')

    def test_late_spike_needs_a_dense_view(self):
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'pole'
        pace.initial_shape = 1
        drive.memory.phase = np.array([math.cos(.54),-math.sin(.54)])
        pace.slow_request(drive,trace)
        self.assertEqual(trace['mode_sync'],'stage')
        drive.memory.history.clear()
        drive.memory.history.extend((i,) for i in range(18,41))
        pace.slow_request(drive,trace)
        self.assertEqual(trace['mode_sync'],'cross')

    def test_paint_lead_in_camera_axis_order(self):
        from autonomous.lead_control import paint_offset
        pace,drive,_ = self.slow_approach()
        m = drive.memory
        m.axis = np.array([.6,-.8])
        np.testing.assert_allclose(paint_offset(m,1.5,.2),[0.,0.],atol=1.e-7)
        expected = np.array([-.8,.6])*RADIUS
        np.testing.assert_allclose(paint_offset(m,1.7,.2),expected*math.sin(.1))
        np.testing.assert_allclose(paint_offset(m,.1,.2),-expected*math.sin(.45))

    def test_inbound_late_launch_uses_shape_speed_and_budget(self):
        for shape,speed,remaining,mode in (
            (1,0.,40.,'stage'),(2,0.,40.,'stage'),
            (3,0.,40.,'cross'),(4,0.,40.,'cross'),
            (2,.4,40.,'cross'),(1,0.,4.,'cross'),
        ):
            with self.subTest(shape=shape,speed=speed,remaining=remaining):
                pace,drive,trace = self.slow_approach()
                pace.slow_arm = 'inbound'
                pace.initial_shape = shape
                drive.memory.phase = np.array([math.cos(.54),-math.sin(.54)])
                drive.remaining = remaining
                trace['closing'] = speed
                pace.slow_request(drive,trace)
                self.assertEqual(trace['mode_sync'],mode)

    def test_inbound_keeps_a_reachable_first_opening(self):
        pace,drive,trace = self.slow_approach()
        pace.slow_arm = 'inbound'
        pace.initial_shape = 2
        drive.memory.history.popleft()
        drive.memory.history.appendleft((27,))
        pace.slow_request(drive,trace)
        self.assertEqual(trace['mode_sync'],'cross')

    def test_ring_carry_is_confined_to_last_meter(self):
        from types import SimpleNamespace
        from unittest.mock import patch
        from autonomous.facet_control import FacetPace,ShapePace
        pace = FacetPace.__new__(FacetPace)
        pace.slow_arm = 'rim'
        pace.ring_drive = True
        pace.surface = SimpleNamespace(ring=True)
        for raw,gap,expected in ((.2,.65,1.2),(1.4,.65,1.4),(.2,1.1,.2),(.2,0.,.2)):
            pace.gap = gap
            with patch.object(ShapePace,'request',return_value=(torch.tensor(raw),None)):
                self.assertAlmostEqual(float(pace.request(None)[0]),expected,places=6)
        pace.ring_drive = False
        pace.gap = .55
        with patch.object(ShapePace,'request',return_value=(torch.tensor(.4),None)):
            self.assertAlmostEqual(float(pace.request(None)[0]),.4)

    def test_standoff_uses_visual_shape_for_waiting_range(self):
        pace,drive,trace = self.slow_approach()
        drive.memory.last -= 20
        pace.slow_arm = 'standoff'
        pace.initial_shape = 1
        self.assertGreater(pace.slow_request(drive,trace),.2)
        pace.initial_shape = 2
        self.assertAlmostEqual(pace.slow_request(drive,trace),0.)

    def test_stereo_ring_requires_five_strong_votes_and_expired_window(self):
        from unittest.mock import patch
        from autonomous.facet_control import FacetPace,ShapePace
        from autonomous.surface_reader import TORUS
        pace = FacetPace.__new__(FacetPace)
        pace.faceted = pace.ring_drive = pace.decided = False
        pace.slow_arm = 'relay'
        pace.reader = object()
        pace.frames = 20
        pace.samples = 5
        pace.probabilities = torch.tensor([0.,0.,0.,0.,0.,4.9])
        with patch.object(ShapePace,'locate',return_value=None):
            pace.locate(None,None,None)
            self.assertFalse(pace.ring_drive)
            pace.decided = True
            pace.probabilities[5] = 4.5
            pace.locate(None,None,None)
            self.assertFalse(pace.ring_drive)
            pace.probabilities[5] = 4.9
            pace.locate(None,None,None)
            self.assertTrue(pace.ring_drive)
            self.assertEqual(pace.surface.shape,TORUS)
            self.assertEqual(len(pace.surface.rows),19)
            self.assertIsNone(pace.correction)

    def test_reacquire_only_resets_a_missing_torus_outline(self):
        from unittest.mock import patch
        from autonomous.facet_control import FacetPace, ShapePace
        hint = (129.,113.,8.)
        with patch('autonomous.facet_control.proposal',return_value=hint), \
                patch('autonomous.facet_control.measure') as measure, \
                patch.object(ShapePace,'locate',return_value=None):
            for p,box,reset in ((1.,None,True),(.7,None,False),(1.,hint,False)):
                pace = FacetPace.__new__(FacetPace)
                pace.slow_arm = 'reacquire'
                pace.box,pace.gap,pace.focal = box,9.5,140.
                pace.ring_drive = pace.stereo = pace.include_spikes = False
                pace.net = pace.faceted = None
                pace.samples = 4
                votes = torch.tensor([1.-p,0.,0.,0.,0.,p])
                pace.probabilities = 4*votes
                measure.return_value = (votes,hint,0.,None)
                pace.locate(torch.zeros(1,1),None,None)
                self.assertEqual(pace.gap,pace.distance(hint) if reset else 9.5)
                self.assertEqual(pace.box,hint if reset else box)

    def test_guided_approach_uses_measured_rate(self):
        from autonomous.facet_control import FacetPace
        pace = FacetPace.__new__(FacetPace)
        pace.guided = pace.profile = pace.depth_hold = pace.anchor_cube = True
        for shape in (2,4):
            pace.initial_shape = shape
            self.assertFalse(pace.anchor_depth(.25))
            self.assertTrue(pace.anchor_depth(3.))
        pace.initial_shape = 2
        self.assertEqual(pace.travel_allowance(3.,.5),0.)
        self.assertEqual(pace.travel_allowance(1.,.5),.08)
        pace.initial_shape = 3
        self.assertFalse(pace.anchor_depth(4.))
        self.assertEqual(pace.travel_allowance(3.,.5),.08)
        self.assertEqual(pace.travel_allowance(4.,.5),.04)

    def test_vertex_delay_is_bounded_and_zero_for_slower_turns(self):
        from autonomous.facet_control import vertex_delay
        self.assertEqual(vertex_delay(0.),0.)
        self.assertEqual(vertex_delay(math.tau/2.5),0.)
        self.assertGreater(vertex_delay(math.tau/1.5),.05)
        self.assertEqual(vertex_delay(10.),.14)

    def test_short_false_sighting_does_not_split_slow_turn(self):
        memory = FaceTrack()
        memory.sustained = True
        omega = math.tau/25.5
        for tick in range(571):
            phase = (tick-50)*DT*omega
            normal = None
            if tick<=100 or tick>=510:
                normal = np.array([-math.cos(phase),math.sin(phase),0.])
            elif 300<=tick<305:
                normal = np.array([-1.,0.,0.])
            memory.advance(normal)
            if tick==304:
                self.assertEqual(memory.last,100)
        self.assertEqual(memory.last,570)
        self.assertAlmostEqual(memory.rate,omega,places=5)

    def test_recorded_spin_settings(self):
        from autonomous.solid_trial import conditions
        seed = (8<<16) + 3
        self.assertEqual(conditions(seed,'cube'),
                         dict(spin_sign=-1,initial_phase_deg=90.,tilt_deg=-(15+8192%61)))
        self.assertIsNone(conditions(seed,'torus')['tilt_deg'])
        self.assertEqual(conditions(seed-3,'cube')['spin_sign'],1)

    def test_balanced_panel(self):
        from autonomous.solid_trial import select_tasks
        periods = [1.4,2.5,25.5]
        full = select_tasks(517498,periods,balanced=True)
        self.assertEqual(len(full),72)
        self.assertEqual(len({t['seed'] for t in full}),72)
        self.assertEqual(select_tasks(517498,periods,['cube'],[2.5],True),
                         [t for t in full if t['lesson']=='cube' and t['spin'][0]==2.5])
        for j in range(0,len(full),24):
            group = full[j:j+24:6]
            self.assertEqual({(t['mode'][-1],t['seed']&2) for t in group},
                             {('H',0),('V',0),('H',2),('V',2)})
            self.assertEqual({(t['seed']>>16)%32//8 for t in group},set(range(4)))
            self.assertEqual({(t['seed']>>6)%61*4//61 for t in group},set(range(4)))
        for j in range(0,len(full),6):
            self.assertEqual(len({(t['seed']%(1<<22),(t['seed']>>6)%61)
                                  for t in full[j:j+6]}),1)

    def test_report_selects_complete_shape_period_pairs(self):
        from autonomous.facet_report import select
        from autonomous.solid_trial import select_tasks
        shapes, periods = ['cube','spiky'],[8.5,22.7]
        swims = [dict(task=t) for t in select_tasks(716257,[1.7,2.6,*periods])]
        filtered = select(swims,shapes,periods)
        self.assertEqual([e['task'] for e in filtered],
                         select_tasks(716257,[1.7,2.6,*periods],shapes,periods))
        with self.assertRaisesRegex(ValueError,'combination'):
            select(filtered[:-1],shapes,periods)
        with self.assertRaisesRegex(ValueError,'period'):
            select(swims,shapes,[8.5,25.5])

    def test_cylinder_lead_only_on_lateral_crossings(self):
        from autonomous.facet_control import cylinder_lead
        line = torch.linspace(-.5,.5,7)
        offsets = torch.stack((line*0,line))
        self.assertEqual(cylinder_lead(None,.5),0.)
        self.assertEqual(cylinder_lead((offsets,),1.4),0.)
        self.assertEqual(cylinder_lead((offsets.flip(0),),.5),0.)
        self.assertEqual(cylinder_lead((offsets*.01,),.5),0.)
        self.assertAlmostEqual(cylinder_lead((offsets,),1.1),.06)
        self.assertAlmostEqual(cylinder_lead((offsets,),.5),.12)

    def test_mixed_default_and_fallbacks(self):
        from unittest.mock import Mock, patch
        from autonomous import solid_trial
        with patch.object(solid_trial,'DEFAULT_READER') as faces, patch.object(solid_trial,'POLAR_READER') as ring:
            faces.is_file.return_value = ring.is_file.return_value = True
            with patch.dict(solid_trial.SPEED_MODELS,glimpse=Mock()) as models:
                models['glimpse'].is_file.return_value = True
                with patch.object(solid_trial,'FINE_WORKER') as worker, patch.object(solid_trial,'surface_ready') as ready:
                    worker.is_file.return_value = ready.return_value = True
                    with patch.object(solid_trial,'BLIND_WEIGHTS') as weights:
                        weights.is_file.return_value = True
                        with patch.object(solid_trial,'RANGE_WEIGHTS') as distance:
                            distance.is_file.return_value = True
                            self.assertEqual(solid_trial.controller(),'surface_inverse')
                            self.assertEqual(solid_trial.controller('surface_slant'),'surface_slant')
                            self.assertEqual(solid_trial.controller('surface_burst'),'surface_burst')
                            self.assertEqual(solid_trial.controller('surface_polish'),'surface_polish')
                            self.assertEqual(solid_trial.controller('surface_peak'),'surface_peak')
                            distance.is_file.return_value = False
                            self.assertEqual(solid_trial.controller(),'surface_peak')
                        self.assertEqual(solid_trial.controller('surface_sparse'),'surface_sparse')
                        self.assertEqual(solid_trial.controller('surface_axes'),'surface_axes')
                        self.assertEqual(solid_trial.controller('surface_dense'),'surface_dense')
                        weights.is_file.return_value = False
                        self.assertEqual(solid_trial.controller(),'surface_turn')
                    self.assertEqual(solid_trial.controller('spike_margin'),'spike_margin')
                    self.assertEqual(solid_trial.controller('surface_sync'),'surface_sync')
                    self.assertEqual(solid_trial.controller('glimpse'),'glimpse')
                    ready.return_value = False
                    self.assertEqual(solid_trial.controller(),'glimpse')
                    ready.return_value = True
                    worker.is_file.return_value = False
                    self.assertEqual(solid_trial.controller(),'glimpse')
                self.assertEqual(solid_trial.controller('horizon'),'horizon')
                self.assertEqual(solid_trial.controller('follow'),'follow')
                self.assertEqual(solid_trial.controller('rim'),'rim')
                self.assertEqual(solid_trial.controller('reacquire'),'reacquire')
                self.assertEqual(solid_trial.controller('guided'),'guided')
                models['glimpse'].is_file.return_value = False
                self.assertEqual(solid_trial.controller(),'guided')
            self.assertEqual(solid_trial.controller('spikes'),'spikes')
            ring.is_file.return_value = False
            self.assertEqual(solid_trial.controller(),'spikes')
            faces.is_file.return_value = False
            self.assertEqual(solid_trial.controller(),'routed')

    def test_camera_blackout_keeps_matched_starts(self):
        from autonomous.solid_trial import schedule,set_blackout
        tasks = schedule(721982,[.7],True)
        set_blackout(tasks,(30,40))
        for task,original in zip(tasks,schedule(721982,[.7],True)):
            self.assertEqual(task,dict(original,blackout=[30,40]))
        for setting in ((-1,10),(20,0),(1350,6)):
            with self.assertRaises(ValueError):
                set_blackout(tasks,setting)

    def test_bridge_requires_consistent_slow_motion(self):
        memory = FaceTrack()
        t = np.array([0.,.3,.6,.9,1.2,1.7,1.9])
        phi = .3*t-.4
        self.assertEqual(len(memory.arcs(t,phi)),2)
        memory.bridge = True
        self.assertEqual(len(memory.arcs(t,phi)),1)
        self.assertEqual(len(memory.arcs(t,phi*3)),2)
        jump = phi.copy()
        jump[-2:] -= .8
        self.assertEqual(len(memory.arcs(t,jump)),2)
        t[-2:] += 1.
        self.assertEqual(len(memory.arcs(t,phi)),2)

    def test_finish_selection(self):
        from autonomous.facet_control import finish_modes
        self.assertEqual(finish_modes(1,2.),(True,True))
        self.assertEqual(finish_modes(1,.6),(False,True))
        self.assertEqual(finish_modes(2,.6),(True,False))
        self.assertEqual(finish_modes(3,2.),(True,False))
        self.assertEqual(finish_modes(4,2.),(False,True))

    def test_sector_reader_wrap_and_blank(self):
        from autonomous.polar_reader import PolarReader
        with torch.random.fork_rng(), torch.no_grad():
            torch.manual_seed(102)
            model = PolarReader().eval()
            image = torch.rand(2,32,32)*255.
            logits = model(image)
            turned = torch.rot90(image,1,(-2,-1))
            torch.testing.assert_close(model(turned),logits.roll(16,1),atol=2e-5,rtol=1e-4)
            xy = model.direction(image)
            torch.testing.assert_close(model.direction(turned),torch.stack((-xy[:,1],xy[:,0]),1),
                                       atol=2e-5,rtol=1e-4)
            blank = model.direction(torch.full_like(image,128.))
            self.assertTrue((blank.norm(dim=1)<1e-5).all())

    def test_repeated_panel_keeps_original_targets(self):
        from autonomous.solid_trial import select_tasks
        periods = [1.9,4.4,11.7,24.3]
        full = select_tasks(681302,periods)
        subset = select_tasks(681302,periods,['spiky','octahedron'],[4.4,11.7])
        self.assertEqual(subset,[full[i] for i in (7,9,13,15)])
        self.assertEqual([t['seed'] for t in subset],[809754848,1321459936,640109746,1151814834])
        with self.assertRaises(ValueError):
            select_tasks(681302,periods,period_filter=[9.9])

    def test_stereo(self):
        left = np.full((256,256),170.,dtype=np.float32)
        self.assertIsNone(proposal(left))
        self.assertIsNone(stereo_radius(np.stack([left,left]),(127,127,16),.06))
        left[110:144,110:144] = 70
        box = proposal(left)
        np.testing.assert_allclose(box[:2],[126.5,126.5],atol=1)
        right = np.roll(left,-2,axis=1)
        self.assertAlmostEqual(stereo_radius(np.stack([left,right]),box,.06),2*RADIUS/.06,places=3)

    def test_reader(self):
        result = FacetReader().eval()(torch.zeros(3,1,32,32))
        self.assertEqual([tuple(t.shape) for t in result],[(3,6),(3,3),(3,1),(3,3)])

    def test_occlusion_does_not_create_sightings(self):
        memory = FaceTrack()
        for i in range(16):
            theta = (i-8)*DT
            memory.advance(np.array([-math.cos(theta),math.sin(theta),0.]))
        before = memory.tick, memory.last, len(memory.history), memory.rate, memory.sigma()
        for _ in range(160):
            memory.advance(None)
        self.assertEqual(memory.tick,before[0]+160)
        self.assertEqual((memory.last,len(memory.history),memory.rate),before[1:4])
        self.assertGreater(memory.sigma(),before[4])
        np.testing.assert_allclose(memory.phase,[math.cos(theta+8),math.sin(theta+8)],atol=1.e-5)

    def test_finish_reserves_travel_for_acceleration(self):
        eta,lag,closing = 1.9,.28,.7
        d = 1.7
        speed = approach_speed(d,eta,closing,lag,0.)
        t = eta-.65
        end_speed = speed+(closing-speed)*math.exp(-t/lag)
        ramp = speed*t+(closing-speed)*lag*(1-math.exp(-t/lag))
        finish = 1.32*.65+(end_speed-1.32)*lag*(1-math.exp(-.65/lag))
        self.assertAlmostEqual(ramp+finish,d)
        self.assertLess(speed,1.32)

    def test_repeated_sightings(self):
        for period in (1.6,6.,12.5,25.5):
            for sign in (-1,1):
                self.check_period(period,sign)

    def check_period(self,period,sign):
        memory = FaceTrack()
        direction = sign*np.array([-.6,.8])
        for tick in range(round(1.9*period/DT)):
            theta = math.tau*(tick*DT/period-.3)
            n = np.r_[-math.cos(theta),direction*math.sin(theta)]
            memory.advance(n if n[0]<-.78 else None)
        with self.subTest(period=period):
            self.assertAlmostEqual(memory.rate,math.tau/period,places=5)
            np.testing.assert_allclose(memory.axis,direction,atol=1.e-6)
            np.testing.assert_allclose(memory.phase,[math.cos(theta),math.sin(theta)],atol=1.e-6)
