import math
from types import SimpleNamespace
import unittest
import numpy as np

from autonomous.hull_plan import Approach,commands
from autonomous.hull_native import DLL,Native
from autonomous.hull_rollout import cube_rotation,first_contact,rollout,motor_state,HULL


class TestHullPlan(unittest.TestCase):
    def test_settle_rechecks_first_touch_and_preserves_thrust_and_history(self):
        from autonomous.inverse_entry import settle

        class Model:
            def rollout(self,R,v,w,m,u,P):
                path = np.zeros((len(u),u.shape[1]*6,3))
                path[:,:,0] = .44+u[:,-1,1,None]
                return path,np.broadcast_to(np.eye(3),(*path.shape[:2],3,3))

            def contact(self,*args,edges):
                return [self.tick],[self.angle],None

        def predict(t):
            return np.tile([1.,0.,0.],(len(t),1)),np.tile(np.eye(3),(len(t),1,1))

        track = SimpleNamespace(range_correction=0.,predict=predict)
        seq = np.zeros((100,5))
        info = dict(refine_tick=45,seconds=4.,angle=24.)
        backend = Model()
        for tick,angle,ok in [(479,24.,True),(478,24.,False),(479,26.,False)]:
            backend.tick,backend.angle = tick,angle
            out,stats = settle(backend,range(5),track,seq,info)
            self.assertEqual(stats.get('settled',False),ok)
            np.testing.assert_array_equal(out[:45],seq[:45])
            np.testing.assert_array_equal(out[:,0],seq[:,0])
            np.testing.assert_allclose(out[45:,1],.007 if ok else 0.,atol=1.e-9)
        self.assertFalse(seq.any())

    @unittest.skipUnless(DLL.is_file(),'Native hull kernel unavailable')
    def test_inverse_fit_keeps_the_committed_prefix_in_every_rollout(self):
        from autonomous.inverse_entry import iterations,LOCK
        from autonomous.cube_outline import Track
        track = Track(3.5,np.array([.8,.6]),1.,5*np.pi,1.,np.zeros((3,2)),0.,0.)
        track.range_correction = .005
        state = np.eye(3),np.zeros(3),np.zeros(3),np.zeros(5),np.zeros(3)
        prefix = np.full((LOCK,5),.1)
        class Checked(Native):
            def rollout(self,R,v,w,m,u,P):
                np.testing.assert_array_equal(u[:,:LOCK],np.broadcast_to(prefix,u[:,:LOCK].shape))
                return super().rollout(R,v,w,m,u,P)
        rows = list(iterations(state,track,Checked(),prefix,5.,(np.array([-1.,0.]),1),
                               count=2,rounds=18))
        self.assertEqual(len(rows),18)
        self.assertEqual(track.depth,3.5)

    def test_inverse_buffers_commands_and_vetoes_uncertain_recoveries(self):
        from unittest.mock import patch
        from autonomous.inverse_entry import recover,LOCK
        track = SimpleNamespace(axis=np.array([.31,.95]))
        goal = (np.array([0.,-1.]),0)
        commands = np.arange(100).reshape(20,5)/100.
        plans = [(commands.copy(),dict(angle=31.,revision=i)) for i in range(20)]
        candidate = commands.copy()
        candidate[LOCK:] *= -1
        for angle,cost,accepted in [(24.,.8,True),(26.,.7,False),(24.,1.,False)]:
            answer = candidate,dict(angle=angle,cost=cost)
            with patch('autonomous.hull_plan.peak_window',return_value=(6.,goal)), \
                 patch('autonomous.inverse_entry.iterations',return_value=iter([None]*49+[answer])) as fit:
                rows = list(recover(iter(plans),(),track,None,7.))
                np.testing.assert_array_equal(fit.call_args.args[3],commands[:LOCK])
                self.assertEqual([p['revision'] for _,p in rows[:LOCK]],list(range(LOCK)))
                if accepted:
                    self.assertEqual(len(rows),LOCK+1)
                    self.assertIs(rows[-1][0],candidate)
                    self.assertEqual(rows[-1][1]['advance_s'],1.)
                else:
                    self.assertEqual(rows,plans)

    def test_inverse_skips_short_transverse_or_already_successful_approaches(self):
        from unittest.mock import patch
        from autonomous.inverse_entry import recover
        for eta,axis,angle,n,j in [(4.,.9,31.,18,1),(6.,.4,31.,18,1),(6.,.9,29.,18,1),
                                   (6.,.9,31.,9,1),(6.,.9,31.,18,0)]:
            plans = [(None,dict(angle=angle)) for _ in range(n)]
            goal = (np.eye(2)[j],1-j)
            with patch('autonomous.hull_plan.peak_window',return_value=(eta,goal)), \
                 patch('autonomous.inverse_entry.iterations') as fit:
                self.assertEqual(list(recover(iter(plans),(),SimpleNamespace(axis=[axis,axis]),None,7.)),plans)
                fit.assert_not_called()

    def test_entry_rejects_an_earlier_corner_or_missing_contact(self):
        from autonomous.hull_plan import prefer_entry
        current = dict(route='original',cost=1.8,seconds=3.)
        other = dict(route='entry_short',cost=1.8,seconds=2.8,angle=29.)
        self.assertFalse(prefer_entry(current,other))
        self.assertTrue(prefer_entry(current,dict(other,cost=1.6)))
        self.assertFalse(prefer_entry(current,dict(other,cost=1.,angle=45.)))
        self.assertFalse(prefer_entry(current,dict(other,cost=1.,seconds=0.)))
        self.assertTrue(prefer_entry(dict(current,route='long'),dict(other,route='entry_long')))

    def test_entry_commits_to_one_sequence_without_mixing_prefixes(self):
        from unittest.mock import patch
        from autonomous import hull_plan
        track = SimpleNamespace(depth=3.,axis=np.array([.95,-.312]),range_correction=.004)
        def route(tag,cost):
            for i in range(3):
                yield (tag,i),dict(route='original',seconds=3.,cost=cost,angle=32.)
        for loss,expected in [(1.,'new'),(2.,'old')]:
            with patch.object(hull_plan,'peak_window',return_value=(3.,(np.array([1.,0.]),1))), \
                 patch.object(hull_plan,'proposals',return_value=route('new',loss)) as search:
                result = list(hull_plan.entry_search(route('old',1.5),3.,track=track,backend=None))
            self.assertEqual([cmd for cmd,_ in result],[(expected,i) for i in range(3)])
            self.assertEqual([r['route'] for _,r in result],['entry_short' if loss==1. else 'original']*3)
            self.assertAlmostEqual(search.call_args.args[-1],2.98)
            self.assertAlmostEqual(search.call_args.kwargs['track'].depth,2.996)
            self.assertEqual(track.depth,3.)

    def test_entry_features_exclude_measured_angles_and_validate_groups(self):
        from autonomous.entry_study import grouped,features,OPTIONS
        rows = [dict(seed=s,finish=f,offset=o,tilt=t,correct=True,angle=29.,cost=1.5,
                     seconds=2.9,reference=21.) for s in (3,4) for f,o,t in OPTIONS]
        ids,data = grouped(rows)
        self.assertEqual(ids,[3,4])
        x = features(data)
        data[:,:,3] = 180.
        np.testing.assert_array_equal(features(data),x)
        for broken in (rows[:-1],rows+[rows[0]],[dict(r,angle=np.nan) for r in rows]):
            with self.assertRaises(ValueError):
                grouped(broken)

    def test_entry_training_excludes_all_labels_of_the_held_out_start(self):
        from autonomous.entry_study import held_out
        rng = np.random.default_rng(60)
        x = rng.normal(size=(3,12,6))
        y = rng.random((3,12))>.5
        for hidden in (0,16):
            first = held_out(x,y,hidden,'cpu')
            y[0] = ~y[0]
            second = held_out(x,y,hidden,'cpu')
            np.testing.assert_array_equal(first[0],second[0])
            self.assertFalse(np.array_equal(first[1:],second[1:]))

    def test_slant_only_on_fast_transverse_approaches(self):
        from autonomous.hull_plan import use_slant
        track = SimpleNamespace(coefficients=np.array([[0.,0.],[1.,0.],[0.,.03]]),
                                rate=15.7,axis=np.array([.4,.9165]))
        self.assertTrue(use_slant(track))
        track.rate = 12.57
        self.assertFalse(use_slant(track))
        track.rate = 15.7
        track.coefficients = track.coefficients[:,::-1]
        self.assertFalse(use_slant(track))
        track.axis = np.array([1.,0.])
        self.assertFalse(use_slant(track))

    def test_slant_uses_corrected_range_once_and_preserves_track(self):
        from unittest.mock import patch
        from autonomous import hull_plan
        track = SimpleNamespace(depth=3.,axis=np.array([.4,-.9165]),range_correction=.004)
        with patch.object(hull_plan,'peak_window',return_value=(4.,(np.array([1.,0.]),0))), \
             patch.object(hull_plan,'proposals',return_value=[(None,{})]) as search:
            _,info = next(hull_plan.slant_search(3.,track=track,backend=None))
        inputs = search.call_args.kwargs
        self.assertAlmostEqual(inputs['track'].depth,2.996)
        self.assertEqual(track.depth,3.)
        np.testing.assert_allclose(inputs['cross_goal'][0],np.array([1.,-1.])/math.sqrt(2))
        self.assertEqual(info['route'],'slant')
        self.assertEqual(info['advance_s'],-1.)

    def test_clearance_checks_earlier_hull_extent(self):
        from autonomous.clearance_study import residual
        poses = np.broadcast_to(np.eye(3),(2,24,3,3))
        path = np.zeros((2,24,3))
        path[:,:,0] = -.65
        path[:,-1,0] = -.421-HULL[0]
        path[1,0,0] = -.425-HULL[0]+.01
        loss = residual(path,poses,np.zeros((24,3)),poses[0],np.array([23,23]),2,.005)
        np.testing.assert_allclose(loss[0],0.,atol=1e-12)
        np.testing.assert_allclose(loss[1,:-1],0.,atol=1e-12)
        self.assertAlmostEqual(loss[1,-1],-.06)

    @unittest.skipUnless(DLL.is_file(),'Build the native hull kernel')
    def test_clearance_keeps_issued_commands_and_skips_short_windows(self):
        from autonomous.clearance_study import evaluate,corrections
        backend = Native()
        if not backend.can_resume:
            self.skipTest('Rebuild the kernel to enable checkpoints')
        state = np.eye(3),np.array([1.,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        seq = np.zeros((22,5))
        seq[:,0] = 1.
        center = np.tile([1.4,.15,.14],(132,1))
        rot = cube_rotation(np.array([.6,.8]),np.arange(132)*math.pi/24)
        args = backend,state,seq,center,rot,6
        self.assertEqual(list(corrections(*args,58)),[])
        with self.assertRaises(ValueError):
            list(corrections(*args,132))
        cmd,loss,angle,tick = evaluate(*args,84,axis=np.array([.6,.8]),rounds=3)
        np.testing.assert_array_equal(cmd[:6],seq[:6])
        np.testing.assert_array_equal(cmd[:,0],seq[:,0])
        self.assertTrue(np.isfinite(loss) and np.isfinite(angle))
        self.assertTrue(np.all(abs(cmd)<=1))

    @unittest.skipUnless(DLL.is_file(),'Build the native hull kernel')
    def test_resume_reproduces_every_substep(self):
        backend = Native()
        if not backend.can_resume:
            self.skipTest('Rebuild the kernel to enable checkpoints')
        rng = np.random.default_rng(58)
        state = (np.eye(3),rng.normal(size=3),rng.normal(size=3),
                 rng.uniform(-1,1,5),np.array([1.5,-.5,1.25]))
        for cut in (1,45,110):
            cmds = rng.uniform(-1.3,1.3,(8,125,5))
            cmds[:,:cut] = cmds[0,:cut].copy()
            path,pose = backend.rollout(*state[:4],cmds,state[-1])
            p,q,checkpoint = backend.prefix(state,cmds[0,:cut])
            a,b = backend.resume(checkpoint,cmds[:,cut:])
            np.testing.assert_array_equal(p,path[:1,:cut*6])
            np.testing.assert_array_equal(q,pose[:1,:cut*6])
            np.testing.assert_array_equal(a,path[:,cut*6:])
            np.testing.assert_array_equal(b,pose[:,cut*6:])
        with self.assertRaises(ValueError):
            backend.resume(checkpoint[:-1],cmds)
        with self.assertRaises(ValueError):
            backend.prefix(state,cmds[0,:0])

    def test_refinement_checks_early_contact_before_skipping(self):
        from autonomous.hull_plan import refine_route
        class Fake:
            can_resume = True
            calls = 0
            def prefix(self,state,commands):
                return 1,None,object()
            def resume(self,checkpoint,commands):
                raise AssertionError('A perturbed corner has already hit')
            def rollout(self,R,v,w,m,commands,P):
                return len(commands),None
            def contact(self,n,pose,center,rotation,edges):
                self.calls += 1
                return np.full(n,4 if self.calls==3 else -1),np.full(n,180.),None
        tr = SimpleNamespace(axis=np.array([1.,0.]),phase=0.,rate=12.,range_correction=.003,
                predict=lambda t:(np.zeros((len(t),3)),np.tile(np.eye(3),(len(t),1,1))))
        back = Fake()
        seq = np.zeros((70,5))
        result = list(refine_route([(seq,dict(seconds=3.,params=[]))],range(5),tr,back))
        self.assertEqual(back.calls,3+24*11)
        self.assertEqual(result[-1][1]['seconds'],0.)

    def test_finish_preserves_the_first_motor_command_and_uses_lower_cost(self):
        from unittest.mock import patch
        from autonomous.hull_plan import finish_cube
        for cost,turns,chosen in ((.8,0,0),(1.2,2,2),(1.6,5,5),(1.2,2,0)):
            state = [np.ones(3)]
            calls = []
            def propose(snapshot,**kwargs):
                np.testing.assert_array_equal(snapshot[0],np.ones(3))
                k = kwargs['turns']
                calls.append(k)
                seq = np.full((8,5),k)
                if k:
                    np.testing.assert_array_equal(kwargs['prefix'],np.zeros((1,5)))
                    seq[:1] = kwargs['prefix']
                yield seq,{'cost':cost if not k else (.45 if chosen else 1.8)}
                yield seq,{'cost':1.}
            with patch('autonomous.hull_plan.proposals',propose):
                search = finish_cube(state,track=None,backend=None,position_margin=.012)
                next(search)
                state[0][:] = 2.
                seq,_ = next(search)
                self.assertEqual(calls,[0,turns] if turns else [0])
                np.testing.assert_array_equal(seq[0],np.zeros(5))
                np.testing.assert_array_equal(seq[1],np.full(5,chosen))

    def test_reconsider_only_replaces_risky_direct_crossings(self):
        from unittest.mock import patch
        from autonomous.hull_plan import reconsider_cube
        for delay,cost,brake in ((.6,1.,True),(0.,.8,True),(0.,1.,False),(0.,1.,True)):
            state = [np.ones(3)]
            seq = np.arange(60,dtype=float).reshape(12,5)
            seq[4,0] = -1. if brake else 1.
            direct = [(seq,dict(delay_s=delay,cost=cost))]*6
            with patch('autonomous.hull_plan.finish_cube',return_value=iter(direct)), \
                 patch('autonomous.hull_plan.proposals',return_value=iter([])) as proposals:
                search = reconsider_cube(state,track=None,backend=None,position_margin=.012)
                next(search)
                state[0][:] = 3.
                rest = list(search)
                if delay or cost<.9:
                    proposals.assert_not_called()
                    self.assertEqual(len(rest),5)
                    continue
                args,opts = proposals.call_args
                np.testing.assert_array_equal(args[0][0],np.ones(3))
                np.testing.assert_array_equal(opts['prefix'],seq[:5])
                self.assertEqual(opts['turns'],1)
                self.assertEqual(opts['position_margin'],.006 if brake else .012)

    def test_approach_speeds_use_precontact_relative_motion(self):
        from autonomous.surface_report import approach_speeds
        positions = {12:np.array([0.,0.,0.,100.,0.,0.]),16:np.array([10.,0.,0.,95.,-8.,0.])}
        speeds = approach_speeds(positions,[12,14,16,18])
        self.assertEqual(speeds['fish_mps'],1.)
        self.assertEqual(speeds['relative_mps'],1.7)
        self.assertAlmostEqual(speeds['closing_mps'],(100.-math.hypot(85,8))/10.,places=4)

    def test_flank_opposes_horizontal_component(self):
        from autonomous.hull_plan import flank_direction
        for y,z in ((-.3,.95),(.3,.95),(-.3,-.95),(.3,-.95)):
            self.assertLess(-z*flank_direction([y,z])*y,0.)
            self.assertEqual(flank_direction([z,y]),0.)

    def test_early_crossing_requires_speed_and_tilt_clearance(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import early_crossing
        track = SimpleNamespace(axis=np.array([-.6,.8]),rate=4*math.pi,depth=3.59)
        self.assertIsNone(early_crossing(track,3.25))
        track.axis = np.array([-.5,-math.sqrt(.75)])
        self.assertAlmostEqual(early_crossing(track,3.25),2.75)
        for eta in [2.4,2.9,3.6,4.]:
            self.assertIsNone(early_crossing(track,eta))
        track.rate = 2*math.pi/.6
        self.assertIsNone(early_crossing(track,3.25))

    def test_stride_relaxes_diagonal_and_speed_limits_only_in_middle_band(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import early_crossing
        track = SimpleNamespace(axis=np.sqrt(.5)*np.ones(2),rate=2*math.pi/.6,depth=3.64)
        self.assertAlmostEqual(early_crossing(track,3.1,True),2.5)
        self.assertIsNone(early_crossing(track,3.0,True))
        for period in [.5,.7]:
            track.rate = 2*math.pi/period
            self.assertIsNone(early_crossing(track,3.25,True))

    def test_steering_study_preserves_prefix_and_checks_tail(self):
        from autonomous.steering_study import alter,check_commands
        seq = np.zeros((40,5))
        for mode,width in [('tight',8),('curve',12),('turn',8),('tail',10)]:
            altered = alter(seq,mode,18,np.full((1,width),.2))[0]
            self.assertTrue(np.any(altered[18:]))
            if mode=='tail':
                with self.assertRaises(AssertionError):
                    check_commands(seq,altered,18)
            else:
                check_commands(seq,altered,18)
                altered[17,2] = .1
                with self.assertRaises(AssertionError):
                    check_commands(seq,altered,18)
        with self.assertRaises(ValueError):
            check_commands(seq,seq,40)

    def test_refinement_preserves_sent_prefix_and_thrust(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import refine_route
        class Fake:
            def rollout(self,R,v,w,m,cmds,P):
                return cmds,None

            def contact(self,path,pose,center,rotation,edges):
                return np.full(len(path),300),25.-path[:,-1,1],None

        for seconds in (2.55,4.5):
            track = SimpleNamespace(axis=np.array([1.,0.]),phase=0.,rate=12.,range_correction=.003,
                predict=lambda t:(np.zeros((len(t),3)),np.tile(np.eye(3),(len(t),1,1))))
            seq = np.zeros((100,5))
            seq[:,0] = 1.
            info = dict(seconds=seconds,params=[0.]*10)
            plans = refine_route([(seq,info)]*39,range(5),track,Fake())
            for tick,(cmd,plan) in enumerate(plans):
                if tick<39:
                    continue
                start = plan['refine_tick']
                self.assertLess(tick,start)
                np.testing.assert_array_equal(seq[:start],cmd[:start])
                np.testing.assert_array_equal(seq[:,0],cmd[:,0])
                self.assertLessEqual(abs(cmd).max(),1.)
            self.assertGreater(tick,39)
            self.assertGreater(cmd[-1,1],0.)

    def test_peak_window_respects_travel_time_and_signed_translation(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import peak_window
        for j in (0,1):
            for along in (False,True):
                axis = np.array([-.8,.6])
                if (j==0)!=along:
                    axis = axis[::-1]
                coeff = np.zeros((3,2))
                coeff[1,j] = .65
                track = SimpleNamespace(coefficients=coeff,axis=axis,rate=4*np.pi,
                                        frequency=1.,depth=3.95,phase=.37)
                t,(goal,pick) = peak_window(track,3.4)
                self.assertGreaterEqual(t,(track.depth-.565)/1.22)
                self.assertLess(t,(track.depth-.565)/1.22+6.)
                self.assertAlmostEqual(np.cos(track.phase+t*track.rate-(1.85 if along else -.5)),1.)
                self.assertEqual(pick,1-j if along else j)
                self.assertLess(goal[j]*np.cos(t),0.)
                self.assertEqual(goal[1-j],0.)

    def test_peak_search_keeps_one_shared_history_and_commits(self):
        from unittest.mock import patch
        from autonomous.hull_plan import peak_search
        histories = {0:[],1:[],2:[]}
        def route(i):
            for tick in range(24):
                seq = np.full((24,5),i,dtype=float)
                seq[:tick] = np.array(histories[i]).reshape(-1,5)
                cost = .45 if i==tick%3 else 1.
                sent = yield seq,dict(cost=cost,seconds=3.+i)
                histories[i].append(seq[tick] if sent is None else sent.copy())
        def proposal(*args,finish,**kwargs):
            return route(1 if finish<1 else 2)
        with patch('autonomous.hull_plan.proposals',proposal),patch(
                'autonomous.hull_plan.peak_window',return_value=(5.,None)):
            result = list(peak_search(route(0),3.,track=None,backend=None,original=3.))
        self.assertEqual(len(result),24)
        self.assertEqual([info['route'] for _,info in result[:3]],['original','short','long'])
        self.assertEqual(result[1][1]['advance_s'],-2.)
        for t,(seq,info) in enumerate(result):
            np.testing.assert_array_equal(seq[:t,0],[j%3 if j<19 else 0 for j in range(t)])
            if t>=18:
                self.assertEqual(info['route'],'original')

    def test_diagonal_window_considers_early_and_late_motion(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import diagonal_window
        track = SimpleNamespace(axis=np.sqrt(.5)*np.ones(2),rate=4*np.pi,frequency=1.,
                                coefficients=np.zeros((3,2)))
        # At pi the center moves against the paint. Reversing the motion
        # makes the previous turn reachable with a fast crossing.
        track.coefficients[1,0] = .7
        self.assertAlmostEqual(diagonal_window(track,np.pi),np.pi)
        track.coefficients[1,0] = -.7
        self.assertAlmostEqual(diagonal_window(track,np.pi),np.pi-.5)
        track.coefficients[1,0] = -.4
        self.assertAlmostEqual(diagonal_window(track,np.pi),np.pi+3.)
        track.axis = np.array([.8,.6])
        self.assertAlmostEqual(diagonal_window(track,np.pi),np.pi+.5)

    def test_crossing_goal_opposes_translation_and_uses_nearest_turn(self):
        from types import SimpleNamespace
        from autonomous.hull_plan import crossing_goal
        track = SimpleNamespace(axis=np.array([.8,-.6]),phase=.3,rate=10.5,
                                frequency=1.,coefficients=np.zeros((3,2)))
        for j in range(2):
            for sign in (-1,1):
                track.coefficients[:] = 0.
                track.coefficients[1,j] = sign
                t,direction,pick = crossing_goal(track,np.pi)
                self.assertLess(abs(t-np.pi),np.pi/track.rate)
                self.assertEqual(direction[j],sign)
                along = -sign*track.axis[j]>0
                self.assertEqual(pick,1-j if along else j)
                phase = track.phase+t*track.rate
                self.assertAlmostEqual(np.cos(phase-(1.43 if along else -.04)),1.)

    def test_contest_both_routes_receive_the_command_that_was_sent(self):
        from autonomous.hull_plan import compete_crossings
        history = [[],[]]
        def route(index):
            for tick in range(5,20):
                cost = .5 if tick%2==index else 1.
                sent = yield np.full((22,5),index),dict(cost=cost)
                if sent is not None:
                    history[index].append(sent[0])
        result = list(compete_crossings(route(0),route(1)))
        self.assertEqual(len(result),15)
        self.assertEqual(history[0],[i%2 for i in range(5,17)])
        self.assertEqual(history[0],history[1])
        self.assertEqual(result[-1][0][0,0],1)

    def test_recovery_preserves_initial_state_and_first_five_commands(self):
        from unittest.mock import patch
        from autonomous.hull_plan import recover_crossing
        original = np.arange(50.).reshape(10,5)
        def probe(state,eta,**options):
            np.testing.assert_array_equal(state[0],[1.,2.])
            np.testing.assert_array_equal(options['prefix'],original[:5])
            yield original,{}
        with patch('autonomous.hull_plan.proposals',side_effect=probe) as search:
            for cost in (1.49,1.5):
                state = [np.array([1.,2.])]
                plans = iter([(original,dict(cost=cost))]*6)
                result = recover_crossing(plans,state,2.5,track=None,backend=None,cross=False)
                next(result)
                state[0][:] = 0.
                last = list(result)[-1][1]
                self.assertEqual(last.get('restart',False),cost>=1.5)
            search.assert_called_once()

    def test_risk_probe_only_reads_first_five_plans(self):
        from autonomous.crossing_risk import features
        plan = dict(cost=1.,angle=23.,seconds=2.5,params=[0.]*10,advance_s=.6,shape_vote=2,
                    axis=[.8,.6],depth_m=3.,center_error=.004)
        trace = [{}]*78+[dict(hull_plan=plan)]+[dict(hull_revision=plan)]*4
        before = features(trace)
        self.assertEqual(before.shape,(5,17))
        np.testing.assert_array_equal(before,features(trace+[dict(hull_revision={})]))

    def test_compare_turns_preserves_commands_across_multiple_switches(self):
        from unittest.mock import patch
        from autonomous.hull_plan import compare_turns
        state = [np.ones(3)]
        first = [(np.zeros((15,5)),dict(cost=1.,delay_s=0.))]*7
        sent = []
        def propose(snapshot,**kw):
            np.testing.assert_array_equal(snapshot[0],np.ones(3))
            np.testing.assert_array_equal(kw['prefix'],sent)
            k = kw['turns']
            seq = np.full((15,5),k)
            seq[:len(sent)] = sent
            for cost in ([.85,.75] if k==2 else [.65,.55,.45]):
                yield seq,dict(cost=cost,delay_s=k*.6)
        with patch('autonomous.hull_plan.reconsider_cube',return_value=iter(first)), \
             patch('autonomous.hull_plan.proposals',propose):
            for seq,_ in compare_turns(state,track=None,backend=None,position_margin=.012):
                state[0][:] = 2.
                sent.append(seq[len(sent)])
        self.assertEqual([row[0] for row in sent],[0]*5+[2,3,3,3])

    def test_periodic_singletons_allow_only_one_weak_neighbor(self):
        from autonomous.facet_memory import FaceTrack
        memory = FaceTrack()
        for ticks,ok in [([7,17],False),([7,17,27],True),([7,17,27,28],False),
                         ([7,17,27,28,37],True),([7,18,27],False),([7,27,47],False)]:
            memory.history.clear()
            memory.history.extend((t,-1.,0.,0.) for t in ticks)
            memory.tick = ticks[-1]
            self.assertEqual(memory.expect_neighbor(),ok)
            memory.tick += 1
            self.assertFalse(memory.expect_neighbor())

    def test_sparse_spin_uses_single_sightings_and_pair_direction(self):
        from autonomous.facet_memory import FaceTrack
        for sign in (-1,1):
            memory = FaceTrack()
            memory.tick = 94
            memory.rate = 3.
            axis = np.array([.8,.6])*sign
            for tick in (5,6,20,35,50,51,57,65,66):
                angle = .42*(tick-5)% (2*math.pi)
                if tick==57:
                    angle = -.1
                memory.history.append((tick,-math.cos(angle),*(axis*math.sin(angle))))
            direction,phase,speed = memory.sparse_spin()
            np.testing.assert_allclose(direction,axis,atol=1.e-6)
            self.assertAlmostEqual(speed,8.4,delta=.03)
            self.assertLess(abs(np.angle(np.exp(1j*(phase-.42*89)))),.12)
            memory.tick += 60
            self.assertIsNone(memory.sparse_spin())

    def test_sparse_spin_leaves_slow_and_established_tracks_alone(self):
        from autonomous.facet_memory import FaceTrack
        memory = FaceTrack()
        memory.tick = 61
        for tick in range(61):
            angle = (tick-30)*.02
            memory.history.append((tick,-math.cos(angle),math.sin(angle),0.))
        self.assertIsNone(memory.sparse_spin())
        memory.rate = 8.
        self.assertIsNone(memory.sparse_spin())

    def test_early_braking_requires_a_better_predicted_hit(self):
        from unittest.mock import patch
        from autonomous.hull_plan import retry_cube
        for angle,cost,chosen in [(25.,1.1,True),(30.,.6,False),(24.,1.4,False)]:
            seq = np.arange(40).reshape(8,5)
            def search(snapshot,**opts):
                if opts.get('returning'):
                    np.testing.assert_array_equal(opts['prefix'],seq[:1])
                    yield seq,dict(angle=angle,cost=cost,late=True)
                else:
                    for _ in range(2):
                        yield seq,dict(angle=30.,cost=1.3,late=False)
            with patch('autonomous.hull_plan.proposals',search):
                options = retry_cube([np.ones(3)],track=None,backend=None,refine=True,probe=True)
                next(options)
                self.assertEqual(next(options)[1]['late'],chosen)

    def test_combined_position_checks_follow_world_axes(self):
        from autonomous.hull_plan import proposals
        state = np.eye(3),np.array([1.,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        axis = np.array([.6,.8])
        def predict(t):
            return np.tile([2.,0.,0.],(len(t),1)),cube_rotation(axis,t*9.)
        track = SimpleNamespace(axis=axis,phase=0.,rate=9.,predict=predict)
        offsets = []
        def contact(path,pose,center,orientation):
            offsets.append(center[0]-[2.,0.,0.])
            return np.zeros(len(path),int),np.zeros(len(path)),None
        engine = SimpleNamespace(rollout=rollout,contact=contact)
        args = (state,None,0.,axis,0.,9.,1.)
        next(proposals(*args,backend=engine,track=track,rolling=True,position_margin=.012))
        self.assertEqual(len(offsets),15)
        expected = [[dx,y,z] for dx in (-.012,.012) for s in (-.012,.012)
                    for y,z in ((s,0.),(0.,s))]
        np.testing.assert_allclose(offsets[7:],expected)
        offsets.clear()
        next(proposals(*args,backend=engine,track=track,rolling=True,near_margin=.016))
        self.assertEqual(len(offsets),10)
        np.testing.assert_allclose(offsets[7:],[[-.016,0.,0.]]*3)

    def test_refined_retry_preserves_all_six_commands(self):
        from unittest.mock import patch
        from autonomous.hull_plan import retry_cube
        for improved in (True,False):
            def search(snapshot,**options):
                if options.get('returning'):
                    self.assertFalse(improved)
                    np.testing.assert_array_equal(options['prefix'],np.arange(30).reshape(6,5))
                    yield None,{'path':'later'}
                    return
                for j in range(7):
                    before = np.arange(35).reshape(7,5)
                    before[j+1:] = -1
                    angle = 20. if improved and j>=5 else 42.
                    yield before,dict(path='direct',cost=1.2,angle=angle)
            with patch('autonomous.hull_plan.proposals',search):
                steps = list(retry_cube([np.ones(3)],track=None,backend=None,tangent=True,refine=True))
            self.assertEqual([r['path'] for _,r in steps],['direct']*6+['direct' if improved else 'later'])

    def test_retry_reuses_commitment_state_and_first_command(self):
        from unittest.mock import patch
        from autonomous.hull_plan import retry_cube
        for angle,cost,delay in [(26.,1.2,True),(25.,1.2,False),(26.,.8,False)]:
            state = [np.ones(3)]
            seq = np.arange(15).reshape(3,5)
            def fake(snapshot,**kwargs):
                if kwargs.get('returning'):
                    self.assertFalse(kwargs.get('tangent',False))
                    self.assertEqual(kwargs['turns'],1)
                    np.testing.assert_array_equal(snapshot[0],np.ones(3))
                    np.testing.assert_array_equal(kwargs['prefix'],seq[:1])
                    yield seq,{'delayed':True}
                else:
                    self.assertTrue(kwargs['tangent'])
                    yield seq,dict(angle=angle,cost=cost)
                    yield seq,{'delayed':False}
            with patch('autonomous.hull_plan.proposals',fake):
                search = retry_cube(state,track=None,backend=None,tangent=True)
                next(search)
                state[0][:] = 2.
                self.assertEqual(next(search)[1]['delayed'],delay)

    def test_blackout_audit_checks_both_eyes_and_recovery(self):
        from autonomous.surface_report import check_blackout
        images = np.ones((7,2,4,4),np.uint8)
        images[1:4] = 0
        visible = np.array([1,0,0,0,1,1],bool)
        check_blackout(images,visible,1,3)
        with self.assertRaises(ValueError):
            check_blackout(images,visible,1,6)
        for tick in (2,4):
            changed = images.copy()
            changed[tick,1] ^= 1
            with self.assertRaises(ValueError):
                check_blackout(changed,visible,1,3)

    def test_legacy_cube_library_is_not_surface_ready(self):
        from unittest.mock import patch
        from autonomous.hull_native import surface_ready
        with patch('ctypes.CDLL',return_value=SimpleNamespace(hull_path=True,hull_touch=True)):
            self.assertFalse(surface_ready(SimpleNamespace(is_file=lambda:True)))

    def test_ring_tube_contact_angle(self):
        from autonomous.hull_native import surface_ready
        from autonomous.cube_outline import ring_rotation
        if not surface_ready():
            self.skipTest('Requires the multi-shape CPU kernel')
        p = np.array([[[-.2,.3315,0.]]])
        for phase,expected in [(0.,0.),(math.pi/2,90.),(-math.pi,180.)]:
            tick,a,_ = Native(shape=5).contact(p,np.eye(3)[None,None],np.zeros((1,3)),
                                              ring_rotation(np.array([phase])))
            self.assertEqual(tick[0],0)
            self.assertAlmostEqual(a[0],expected)

    def test_release_stale_early_turn(self):
        from autonomous.sync_drive import stale_arrival
        self.assertTrue(stale_arrival(34.8,6.2,1.3,5.16))
        self.assertFalse(stale_arrival(7.5,6.2,1.3,5.16))
        self.assertFalse(stale_arrival(34.8,6.2,14.,5.16))
        self.assertFalse(stale_arrival(6.,1.,1.3,1.1))

    @unittest.skipUnless(DLL.is_file(),'Build the CPU kernel with build-hull.cmd')
    def test_solid_profiles_distinguish_early_contact(self):
        def first(shape,p):
            return Native(shape=shape).contact(np.array(p,dtype=float)[None],
                      np.tile(np.eye(3),(1,len(p),1,1)),np.zeros((len(p),3)),
                      np.tile(np.eye(3),(len(p),1,1)))[0][0]
        path = [[-.55,.32,.39],[-.55,.32,0],[-.55,0,0]]
        self.assertEqual(first(2,path),0)
        self.assertEqual(first(4,path),1)
        self.assertEqual(first(3,path),2)
        # Neither vertex of a vertical edge reaches the curved side.
        self.assertEqual(first(4,[[0,.460,0]]),0)
        self.assertEqual(first(4,[[0,.462,0]]),-1)
        from autonomous.cube_outline import TIPS
        self.assertEqual(first(1,[TIPS[0]+[-.135,0.,0.]]),0)
        self.assertEqual(first(1,[[-.59,0.,0.],[-.56,0.,0.]]),1)
        # The nose passes through the empty middle but clips the tube off-axis.
        self.assertEqual(first(5,[[-.2,0.,0.],[0.,0.,0.],[-.2,.3315,0.]]),2)

    def test_protect_predicted_hit(self):
        from autonomous.pose_feedback import protect_hit
        self.assertTrue(protect_hit(24.3,24.5))
        self.assertTrue(protect_hit(24.3,24.05))
        self.assertFalse(protect_hit(24.3,24.0))
        self.assertFalse(protect_hit(46.,25.))

    def test_correction_respects_prefix_and_risk(self):
        from autonomous.pose_feedback import adjust
        state = np.eye(3),np.zeros(3),np.zeros(3),np.zeros(5),np.zeros(3)
        cmd = np.zeros((12,5))
        def contact(path,pose,c,r,edges):
            a = np.full(len(path),40.)
            a[1] = 24.
            return None,a,None
        engine = SimpleNamespace(rollout=lambda *a:(a[4],None),contact=contact)
        tr = SimpleNamespace(predict=lambda t:(np.zeros((len(t),3)),None))
        result,info = adjust(engine,state,cmd,6,tr,tr,np.zeros(3),guarded=True)
        self.assertEqual(info['candidate'],1)
        np.testing.assert_array_equal(result[:6],cmd[:6])
        self.assertTrue(np.any(result[6:]!=cmd[6:]))
        self.assertFalse(cmd.any())

    def test_recheck_keeps_commands_without_fit(self):
        from autonomous.pose_feedback import Recheck
        state = np.eye(3),np.zeros(3),np.zeros(3),np.zeros(5),np.zeros(3)
        cmd = np.zeros((30,5))
        engine = SimpleNamespace(rollout=rollout)
        tr = SimpleNamespace(phase=0.,axis=np.array([1.,0.]),rate=4*np.pi,depth=2.)
        tracker = SimpleNamespace(observe=lambda *a:None,estimate=lambda *a:None)
        recheck = Recheck(engine,state,cmd,tr,1.25)
        self.assertEqual(recheck.at,5)
        self.assertIsNone(recheck.observe(tracker,cmd,4,None,None,None))
        seq,info = recheck.observe(tracker,cmd,5,None,None,None)
        self.assertIs(seq,cmd)
        self.assertEqual(info['candidate'],-1)

    def test_pose_student_export(self):
        import torch
        from autonomous.pose_student import Ranker,inputs,predict,offset
        from autonomous.cube_outline import Track
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        track = Track(1.82,np.array([.8,.6]),np.pi,4*np.pi,1.,np.zeros((3,2)),0.,0.)
        net = Ranker().net
        self.assertEqual(len(set(net['families'])),40)
        self.assertEqual(len(set(net['validation'])),8)
        self.assertTrue(set(net['validation'])<=set(net['families']))
        for name,n in [('linear',1),('dense',1),('multi',4)]:
            x = torch.tensor(((inputs(state,track,1.25)-net['mx'])/net['sx']).clip(-4,4),dtype=torch.float32)
            for j in range(1 if name=='linear' else 3):
                x = torch.nn.functional.linear(x if j==0 else torch.tanh(x),
                    torch.from_numpy(net[name+'w'+str(j)]),torch.from_numpy(net[name+'b'+str(j)]))
            cost,params = predict(net,state,track,1.25,name)
            np.testing.assert_allclose(cost,x[:,0],atol=2.e-6)
            expected = x[:,1:].numpy().reshape(8,n,10)*net['sy']+net['my']+offset(1.25,track)[:,None]
            np.testing.assert_allclose(params,expected,atol=4.e-6)

    def test_pose_stop_rule(self):
        from unittest.mock import patch
        from autonomous.pose_student import Ranker
        track = SimpleNamespace(axis=np.array([1.,0.]),rate=4*np.pi)
        def check(b,state,tr,eta,k,poses):
            return (.7 if k==9 else 1.,24. if k==9 else 31.,None,np.zeros(9),2.)
        with patch('autonomous.pose_student.predict',return_value=(np.arange(8),None)), \
             patch('autonomous.pose_study.pool'),patch('autonomous.pose_study.shoot',side_effect=check):
            _,info = Ranker().choose(None,None,track,1.2)
            self.assertEqual((info['turns'],info['checks']),(9,10))

    @unittest.skipUnless(DLL.is_file(),'Requires native hull kernels')
    def test_pose_solver_returns_scored_motor_sequence(self):
        from autonomous.pose_study import pool,shoot
        from autonomous.cube_outline import Track
        backend = Native()
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        track = Track(1.82,np.array([.8,.6]),np.pi,4*np.pi,1.,np.zeros((3,2)),0.,0.)
        cost,angle,cmd,params,seconds = shoot(backend,state,track,1.25,0,pool(backend,track.axis),count=4)
        self.assertEqual(params.shape,(9,))
        self.assertTrue(np.isfinite(cost) and (abs(cmd)<=1).all())
        path,pose = backend.rollout(*state[:4],cmd[None],state[-1])
        tick,error,_ = backend.contact(path,pose,*track.predict(np.arange(path.shape[1])/120.),edges=True)
        self.assertGreaterEqual(tick[0],0)
        self.assertAlmostEqual(angle,error[0])
        self.assertAlmostEqual(seconds,(tick[0]+1)/120.)

    @unittest.skipUnless(DLL.is_file(),'Build the optional CPU kernel with build-hull.cmd')
    def test_native_matches_numpy_under_rotating_contacts(self):
        native = Native()
        rng = np.random.default_rng(8901)
        cmd = rng.uniform(-1.,1.,(128,30,5))
        cmd[:,:,0] = .85
        state = np.eye(3),np.array([.83,-.1,.06]),np.array([.02,.05,.1]),np.zeros(5)
        args = (*state,cmd,np.array([4.6,.2,-.7]))
        path,pose = rollout(*args)
        fast,rot = native.rollout(*args)
        np.testing.assert_allclose(fast,path,rtol=0.,atol=1.e-10)
        np.testing.assert_allclose(rot,pose,rtol=0.,atol=1.e-10)
        cube = cube_rotation([.6,.8],np.arange(180)/17.)
        target = np.tile([1.9,.2,-.12],(180,1))
        a,b,_ = first_contact(path,pose,target,cube)
        self.assertTrue((a>=0).any())
        i,e,_ = native.contact(fast,rot,target,cube)
        np.testing.assert_array_equal(i,a)
        np.testing.assert_allclose(e,b,rtol=0.,atol=1.e-8)

    def test_forecast_depth_and_pitch_yaw_order(self):
        from autonomous.hull_rollout import forecast
        offsets = np.stack([np.arange(7),np.arange(7)*2.])
        target,_ = forecast(offsets,1.,np.eye(3),[1.,0.],0.,7.,np.array([0.,.25,.5]))
        np.testing.assert_allclose(target,[[1.535,0.,0.],[1.535,1.,.5],[1.535,2.,1.]])

    def test_refinement_keeps_best_candidate(self):
        from autonomous.hull_plan import plan
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        args = state,np.zeros((2,7)),1.3,np.array([.8,.6]),-7.5,6.,1.25
        _,before = plan(*args,count=16)
        _,after = plan(*args,count=16,rounds=2)
        self.assertLessEqual(after['cost'],before['cost'])

    def test_spike_margin_preserves_original_scenarios(self):
        from autonomous.hull_plan import proposals
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        axis = np.array([1.,0.])
        target = lambda t: np.column_stack((1.85+0*t,0*t,0*t))
        track = SimpleNamespace(axis=axis,phase=0.,rate=6.,
            predict=lambda t:(target(t),cube_rotation(axis,6.*t)))
        def scenarios(spread):
            seen = []
            def contact(path,poses,center,rotation):
                seen.append((round(center[0,0]-1.85,4),round(center[0,1],4),
                             round(np.arctan2(rotation[0,0,1],rotation[0,0,0]),4)))
                return np.zeros(len(path),int),np.zeros(len(path)),None
            backend = SimpleNamespace(rollout=rollout,contact=contact)
            next(proposals(state,None,None,axis,0.,6.,1.25,count=8,rolling=True,
                           backend=backend,track=track,spike_spread=spread))
            return seen
        base,margin = scenarios(0.),scenarios(.065)
        self.assertEqual(len(base),7)
        self.assertEqual(base,margin[:7])
        self.assertEqual(set(margin[7:]),{(d,0.,a) for d in (-.009,.009) for a in (-.065,.065)})

    def test_tangential_search(self):
        from autonomous.hull_plan import plan, commands
        from autonomous.hull_native import Native, DLL
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        axis = np.array([.8,.6])
        args = state,np.zeros((2,7)),1.3,axis,-11.25,9.,1.25
        base,_ = plan(*args,count=16)
        fallback,_ = plan(*args,count=16,tangent=True)
        np.testing.assert_array_equal(base,fallback)
        def predict(t):
            return np.column_stack((1.85+0*t,.15*t,-.09*t)),cube_rotation(axis,9*t-11.25)
        track = SimpleNamespace(axis=axis,phase=-11.25,rate=9.,predict=predict)
        options = dict(count=32,tangent=True,track=track,rounds=5)
        seq,info = plan(*args,**options)
        np.testing.assert_array_equal(seq,commands(np.array([info['params']]),len(seq))[0])
        self.assertTrue(np.all(np.abs(seq)<=1.))
        if DLL.is_file():
            fast,other = plan(*args,backend=Native(),**options)
            np.testing.assert_allclose(fast,seq,atol=1.e-7)
            self.assertAlmostEqual(other['angle'],info['angle'],places=6)

    def test_rolling_search_preserves_sent_commands(self):
        from autonomous.hull_plan import proposals
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        args = state,np.zeros((2,7)),1.3,np.array([.8,.6]),-7.5,6.,1.25
        search = proposals(*args,count=16,rounds=3,rolling=True)
        prior,score = next(search)
        for j,(seq,info) in enumerate(search,1):
            np.testing.assert_array_equal(seq[:j],prior[:j])
            self.assertLessEqual(info['cost'],score['cost']+1.e-9)
            prior,score = seq,info
        self.assertEqual(j,18)

    def test_short_glimpses_at_fast_rotation(self):
        from autonomous.facet_memory import FaceTrack
        for period in (.4,.5,.6,.7,1.1,6.8):
            for sign in (-1,1):
                memory = FaceTrack()
                memory.fast = True
                memory.burst = period==.4
                for i in range(100):
                    p = sign*math.tau*i*.05/period
                    normal = np.array([-math.cos(p),.6*math.sin(p),.8*math.sin(p)])
                    memory.advance(normal if math.cos(p)>.62 else None)
                self.assertAlmostEqual(memory.rate,math.tau/period,places=5)
                np.testing.assert_allclose(memory.axis,sign*np.array([.6,.8]),atol=1.e-6)

    def test_burst_requires_three_consistent_passes(self):
        from autonomous.facet_memory import FaceTrack
        for step in (.15,math.pi/4):
            memory = FaceTrack()
            memory.fast = memory.burst = True
            for i in range(18):
                p = step*(i%8-.5)
                memory.advance(np.array([-math.cos(p),math.sin(p),0.]) if i%8<2 else None)
                if i<17 or step<.2:
                    self.assertFalse((memory.rate or 0.)>=13.5)
            if step>.2:
                self.assertAlmostEqual(memory.rate,math.tau/.4,places=5)

    def test_fast_singletons_cannot_determine_direction(self):
        from autonomous.facet_memory import FaceTrack
        memory = FaceTrack()
        memory.fast = memory.burst = True
        for i in range(80):
            memory.advance(np.array([-1.,0.,0.]) if i%8==0 else None)
        self.assertIsNone(memory.rate)

    def test_fast_tracker_factory(self):
        from autonomous.facet_control import DEFAULT_READER, experiment
        from autonomous.interception import Interceptor, WORLD
        if not (WORLD.exists() and DEFAULT_READER.exists()):
            self.skipTest('Requires the recorded visual and timing checkpoints')
        pilot = Interceptor()
        from autonomous.hull_native import surface_ready
        if surface_ready():
            retry = ('surface_turn','surface_memory','surface_fit','surface_dense','surface_clearance',
                     'surface_patient','surface_axes','surface_sparse','surface_rapid','surface_finish','surface_reconsider',
                     'surface_windows','surface_pairs','surface_early','surface_flank','surface_stride','surface_cadence',
                     'surface_restart','surface_cross','surface_diagonal','surface_duel','surface_peak','surface_range',
                     'surface_polish','surface_burst','surface_slant','surface_entry','surface_inverse')
            for name in ('solid_contact','surface_plan','surface_sync','spike_margin','surface_quick',*retry):
                create = experiment(pilot.visual,pilot.clock,pilot.lead,DEFAULT_READER,name)
                timing = create()['timing']
                self.assertTrue(timing.glimpse)
                self.assertEqual(timing.refresh_arrival,name not in ('solid_contact','surface_plan'))
                self.assertEqual(timing.spike_spread,.065 if name in ('spike_margin','surface_quick',*retry) else 0.)
                limit = 9.5 if name in ('surface_quick',*retry) else 8.5
                self.assertEqual(timing.surface_max_rate,13.5 if name in retry[11:] else 11.5 if name in retry[8:] else limit)
                self.assertEqual(timing.retry_cube,name in retry)
                self.assertEqual(timing.blind_outline,name in retry[1:])
                self.assertEqual(timing.hull_plan.outline.blind_model is not None,name in retry[2:])
                self.assertEqual(timing.hull_plan.outline.dense,name in retry[3:])
                self.assertEqual(timing.blind_clearance,name in retry[4:])
                self.assertEqual(timing.refine_retry,name in retry[5:])
                self.assertEqual(timing.axes_margin,name in retry[6:])
                self.assertEqual(timing.sparse_spin,name in retry[7:])
                self.assertEqual(timing.rapid_surfaces,name in retry[8:])
                self.assertEqual(timing.finish_cube,name in retry[9:])
                self.assertEqual(timing.reconsider_cube,name in retry[10:])
                self.assertEqual(timing.compare_turns,name in retry[11:])
                self.assertEqual(timing.pair_glimpses,name in retry[12:])
                self.assertEqual(timing.early_crossing,name in retry[13:])
                self.assertEqual(timing.flank,name in retry[14:])
                self.assertEqual(timing.stride,name in retry[15:])
                self.assertEqual(timing.cadence,name in retry[16:])
                self.assertEqual(timing.restart,name in ('surface_restart','surface_cross','surface_duel'))
                self.assertEqual(timing.cross,name in ('surface_cross','surface_duel'))
                self.assertEqual(timing.diagonal,name in ('surface_diagonal',*retry[-7:]))
                self.assertEqual(timing.peak,name in retry[-7:])
                self.assertEqual(timing.hull_plan.outline.range_model is not None,name in retry[-6:])
                self.assertEqual(timing.refine_route,name in retry[-5:])
                self.assertEqual(timing.burst,name in retry[-4:])
                self.assertEqual(timing.slant,name in retry[-3:])
                self.assertEqual(timing.entry_choice,name in retry[-2:])
                self.assertEqual(timing.inverse_entry,name=='surface_inverse')
                self.assertEqual(timing.duel,name=='surface_duel')
                self.assertEqual(timing.hull_plan.rings,name!='solid_contact')
                self.assertTrue(timing.hull_plan.rolling and timing.hull_plan.solid)
                self.assertEqual(timing.hull_plan.rounds,2)
        for arm in ('hull_calibrated','hull_fast','hull_fast2','hull_windows','hull_history','hull_pose','hull_ranked','hull_update','hull_guarded'):
            create = experiment(pilot.visual,pilot.clock,pilot.lead,DEFAULT_READER,arm)
            timing = create()['timing']
            self.assertEqual(timing.slow_arm,'horizon')
            self.assertEqual(timing.fast_tracker,arm!='hull_calibrated')
            self.assertEqual(timing.hull_plan.rounds,2 if arm in ('hull_fast2','hull_windows','hull_history') else 3)
            self.assertEqual(timing.hull_plan.policy is not None,arm in ('hull_windows','hull_history'))
            self.assertEqual(timing.hull_plan.outline.extended,arm in ('hull_history','hull_pose','hull_ranked','hull_update','hull_guarded'))
            self.assertEqual(timing.hull_plan.pose_study,arm in ('hull_pose','hull_ranked','hull_update','hull_guarded'))
            self.assertEqual(timing.hull_plan.ranker is not None,arm in ('hull_ranked','hull_update','hull_guarded'))
            self.assertEqual(timing.hull_plan.feedback,arm in ('hull_update','hull_guarded'))
            self.assertEqual(timing.hull_plan.guarded,arm=='hull_guarded')
            self.assertTrue(timing.hull_plan.rolling)

    def test_edge_without_vertex_inside_cube(self):
        from autonomous.hull_rollout import clipped_contact
        pose = cube_rotation([1.,0.],np.array([np.pi/4]))[None]
        path = np.array([[[-.44,-.44,0.]]])
        target = np.zeros((1,3))
        rotation = np.eye(3)[None]
        hit = first_contact(path,pose,target,rotation)
        tick,angle,local = clipped_contact(path,pose,target,rotation,*hit)
        self.assertEqual(tick[0],0)
        self.assertLess(abs(local[0,0]),.14)
        self.assertLess(abs(local[0,1]),.036)
        self.assertTrue(44.<angle[0]<46.)
        point = path[0,0]+pose[0,0]@local[0]
        np.testing.assert_allclose(point,[-.425,-.425,0.],atol=1.e-9)

    def test_select_return_from_transverse_velocity(self):
        from autonomous.hull_plan import return_delay
        from autonomous.cube_outline import Track
        track = Track(2.,np.array([1.,0.]),0.,math.tau/.6,1.,
                      np.array([[0.,0.],[.6,0.],[0.,0.]]),0.,0.)
        self.assertAlmostEqual(return_delay(track,.6),1.2)
        self.assertEqual(return_delay(track,1.8),0.)
        track.rate = 8.
        self.assertEqual(return_delay(track,.6),0.)
        self.assertEqual(return_delay(None,.6),0.)

    @unittest.skipUnless(DLL.is_file(),'Build the optional CPU kernel with build-hull.cmd')
    def test_edge_kernel_against_clipped_segments(self):
        from autonomous.hull_rollout import clipped_contact
        rng = np.random.default_rng(803)
        n = 2048
        path = rng.uniform(-.62,-.32,(n,1,3))
        pose = cube_rotation([.8,.6],rng.uniform(-math.pi,math.pi,n))[:,None]
        args = path,pose,np.zeros((1,3)),np.eye(3)[None]
        original = first_contact(*args)
        old = original[1].copy()
        t,a,_ = clipped_contact(*args,*original)
        self.assertGreater(np.sum(abs(a-old)>.1),10)
        ticks,angles,_ = Native().contact(*args,edges=True)
        np.testing.assert_array_equal(ticks,t)
        np.testing.assert_allclose(angles,a,atol=1.e-8)

    def test_wait_for_recognition(self):
        planner = Approach()
        self.assertIsNone(planner.request(SimpleNamespace(correction=None),None,None,.5))
        self.assertGreater(planner.fin,0.)
        self.assertEqual(planner.cursor,0)

    def test_terminal_pose_sampling(self):
        from autonomous.window_geometry import sample
        center,rot,direction,error = sample(np.random.default_rng(13),np.array([.6,.8]),64)
        np.testing.assert_allclose(np.linalg.det(rot),1.)
        np.testing.assert_allclose(np.linalg.norm(direction,axis=1),1.)
        vertex = HULL*np.where(rot[:,0,:]>=0,1.,-1.)
        point = center+(rot@vertex[...,None])[...,0]
        np.testing.assert_allclose(point[:,0],-.4249)
        self.assertTrue((abs(point[:,1:])<.425).all())
        np.testing.assert_allclose(np.cos(np.radians(error)),.4249/np.linalg.norm(point,axis=1))

    def test_window_policy(self):
        from autonomous.window_policy import WindowPolicy, features
        from autonomous.cube_outline import Track
        track = Track(1.8,np.array([1.,0.]),0.,math.tau/.6,1.,
                      np.array([[0.,0.],[.6,0.],[0.,0.]]),0.,0.)
        state = np.eye(3),np.array([.8,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        x = features(state,track,1.25)
        np.testing.assert_allclose(x[:,0],.6*np.arange(6))
        for name in ('linear','mlp','context'):
            model = WindowPolicy(model=name)
            pred = model.predict(x)
            self.assertEqual(pred.shape,(6,))
            self.assertEqual(model.choose(state,track,1.25),pred.argmin())
            np.testing.assert_allclose(model.predict(np.stack([x,x]))[1],pred)
        self.assertIsNone(model.choose(state,None,1.25))
        track.rate = 9.
        self.assertIsNone(model.choose(state,track,1.25))

    @unittest.skipUnless(DLL.is_file(),'Requires batched native rollout')
    def test_competing_paths_obey_actual_commands(self):
        from autonomous.hull_plan import compete
        from autonomous.cube_outline import Track
        from autonomous.window_policy import WindowPolicy
        axis = np.array([.8,.6])
        state = np.eye(3),np.array([.8,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        track = Track(1.85,axis,-13.,10.4,1.,np.array([[0.,0.],[.6,0.],[0.,0.]]),0.,0.)
        sent = []
        for i,(cmd,info) in enumerate(compete(state,np.zeros((2,7)),1.3,axis,-13.,10.4,1.25,
                                              track=track,backend=Native(),policy=WindowPolicy())):
            if i:
                np.testing.assert_array_equal(cmd[:i],sent)
            else:
                self.assertGreaterEqual(info['cost'],.8)
            sent.append(cmd[i])
        self.assertEqual(len(sent),19)

    def test_cross_axis_rejects_false_face_overlap(self):
        # Independent separating axis check using projected vertices.
        rng = np.random.default_rng(180)
        n = 400
        corners = np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)])
        a = cube_rotation([.6,.8],rng.uniform(-math.pi,math.pi,n))
        b = cube_rotation([-.8,.6],rng.uniform(-math.pi,math.pi,n))
        p = rng.uniform(-.7,.7,(n,3))
        hit,_,_ = first_contact(p[:,None],a[:,None],np.zeros(3),b[:,None])
        edge_cases = 0
        for i in range(n):
            left = (corners*HULL)@a[i].T+p[i]
            right = (corners*.425)@b[i].T
            edge = np.cross(a[i].T[:,None],b[i].T[None,:]).reshape(-1,3)
            directions = np.vstack((a[i].T,b[i].T,edge)).T
            l,r = left@directions,right@directions
            separate = (l.min(0)>r.max(0))|(r.min(0)>l.max(0))
            edge_cases += int(not separate[:6].any() and separate.any())
            self.assertEqual(hit[i]==0,not separate.any())
        self.assertGreater(edge_cases,0)

    def test_first_overlap_stops_search(self):
        path = np.array([[[-.7,0,0],[-.56,0,0],[0.,0,0]]])
        first,angle,corner = first_contact(path,np.tile(np.eye(3),(1,3,1,1)),np.zeros(3),np.eye(3))
        self.assertEqual(first[0],1)
        self.assertLess(angle[0],180/7)
        self.assertAlmostEqual(corner[0,0],.14)

    def test_motor_coast_and_fractional_release(self):
        self.assertAlmostEqual(motor_state(np.zeros(15),[1.,1.])[-1],1.-math.exp(-.1/.09))
        u = commands(np.array([[2.5,0.,0.,0.,0.,0.],[0.,.3,-.2,.25,.1,.2]]),30)
        np.testing.assert_allclose(u[0,:4,0],[-1.,-1.,0.,1.])
        path,poses = rollout(np.eye(3),np.zeros(3),np.zeros(3),np.zeros(5),u,np.zeros(3))
        self.assertEqual(path.shape,(2,180,3))
        self.assertGreater(path[1,-1,0],path[0,-1,0])
        np.testing.assert_allclose(poses[1,-1].T@poses[1,-1],np.eye(3),atol=1.e-6)

    def test_paint_moves_in_observed_direction(self):
        q = cube_rotation([.6,-.8],np.pi/2)
        np.testing.assert_allclose(q@[-1.,0.,0.],[0.,.6,-.8],atol=1.e-12)
