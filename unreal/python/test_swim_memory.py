import unittest
from types import SimpleNamespace

import torch

from autonomous.swim_memory import (Control, SwimMemory, check_recovery, objective,
                                    partition, recovery_weights, sequence)


class MemoryTests(unittest.TestCase):
    def test_relative_frame_is_translation_invariant_and_causal(self):
        from autonomous.relative_motion import append_pose,relative
        x = sequence(self.e)
        raw = append_pose(x)
        shifted = raw.clone()
        shifted[:,5:12] += 3.
        shifted[:,12:19] -= 4.
        shifted[:,81] += 3.
        shifted[:,82] -= 4.
        torch.testing.assert_close(relative(raw),relative(shifted))
        torch.testing.assert_close(relative(raw)[:4],relative(append_pose(x[:4])))
        for row,batch in zip(raw,relative(raw)):
            torch.testing.assert_close(relative(row),batch)

    def test_relative_interpolation_and_servo(self):
        from autonomous.relative_motion import relative
        from autonomous.paint import NOSE
        x = torch.zeros(1,3,87)
        x[...,4] = 1.-NOSE
        x[...,60] = torch.tensor([.25,3.,10.])
        x[...,13] = .2
        x[...,18] = -.1
        z = relative(x)
        expected = 4*torch.tensor([.1,-.1,-.1]).atan()
        torch.testing.assert_close(z[0,:,-1],expected)
        self.assertFalse(z[0,:,-2].any())
        model = SwimMemory(True,'servo')
        with torch.no_grad():
            model.actor.weight.zero_()
            model.actor.bias.zero_()
            torch.testing.assert_close(model(z)[0][0,:,1],expected)

    def test_relative_live_matches_recorded_imu(self):
        from autonomous.relative_motion import append_pose,relative
        from autonomous.policy import DT
        from course_hold import InertialTrack
        import numpy as np
        e = self.e
        model = SwimMemory(True,'relative')
        control = Control(model)
        track = InertialTrack()
        origin = np.zeros(3)
        actions = []
        for i in range(6):
            track.update(e['sensors'][i].numpy())
            origin += track.velocity*DT
            correction = SimpleNamespace(trace=e['outer'][:i+1],diagnostics=e['general'][:i+1])
            pursuit = SimpleNamespace(track=track,origin=origin,
                                      ring_track=SimpleNamespace(log=e['orbit'][:i+1].tolist()))
            a,_ = control.step(e['sight'][i],e['timing'][i],e['motion'][i],e['sensors'][i],
                               SimpleNamespace(correction=correction),pursuit)
            actions.append(a)
        predictions = model(relative(append_pose(sequence(e)))[None])[0][0,:,:3]
        torch.testing.assert_close(torch.stack(actions),predictions)

    def test_collection_schedule_and_unassisted_actor(self):
        mixed = Control(None,True)
        pure = Control(None)
        for i in range(85):
            use = i%41<12
            self.assertEqual(mixed.choose(1,2),(1 if use else 2,use))
            self.assertEqual(pure.choose(1,2),(1,True))
        self.assertEqual(Control(None,True).choose(1,2),(1,True))

    def test_disagreement_and_handoff_validation(self):
        a = torch.tensor([[0.,0.,1.5],[0.,0.,0.],[.2,.1,0.]])
        e = dict(ack=torch.arange(3),learner=a,mentor=torch.zeros_like(a),
                 use_learner=torch.tensor([True,True,False]),proposed=a.clone())
        with self.assertRaises(ValueError):
            recovery_weights(e)
        e['proposed'][2] = 0.
        torch.testing.assert_close(recovery_weights(e),torch.tensor([3.5,1.,1.9]))

    def test_report_ignores_forced_commands_and_strict_boundaries(self):
        from autonomous.recovery_report import disagreements
        teacher = torch.zeros(4,3)
        teacher[2,2] = .5
        learner = torch.zeros_like(teacher)
        learner[:,2] = torch.tensor([1.1,1.,1.2,1.6])
        result = disagreements(learner,teacher,torch.tensor([0,0,0,1]))
        self.assertEqual((result['valid'],result['slow'],result['premature']),(3,2,1))

    def test_recovery_excludes_previous_families_and_test_speeds(self):
        r = dict(seed=5,period=7.6,arm='memory_collect',parent='hash',recovery=torch.ones(1))
        original = [dict(seed=3)]
        check_recovery(original,[r],'hash')
        for bad in (dict(seed=3+(61<<22)),dict(period=6.8),dict(parent='other'),
                    dict(arm='memory_split')):
            with self.assertRaises(ValueError):
                check_recovery(original,[dict(r,**bad)],'hash')

    def test_recovery_commands_keep_full_weight_on_misses(self):
        y = torch.zeros(1,2,19)
        valid = torch.tensor([[True,False]])
        for weight,expected in ((None,.25),(torch.ones(1,2),1.)):
            a = torch.ones(1,2,4,requires_grad=True)
            objective(a,torch.zeros(1,2,13),y,valid,weight).backward()
            self.assertEqual(float(a.grad[0,0,0]),expected)
            self.assertFalse(a.grad[0,1].any())

    def setUp(self):
        torch.manual_seed(27)
        self.e = dict(x=torch.empty(6,1),sight=torch.randn(6,4),timing=torch.randn(6,35),
                      motion=torch.randn(6,2,7),sensors=torch.randn(6,15),
                      orbit=torch.randn(6,3),outer=[dict(rate=i,side=2) for i in range(6)],
                      general=[(0,0,[1.,0.,0.])]*6)

    def test_causal(self):
        x = sequence(self.e)
        self.e['outer'][0].update(holding=True,hit=True)
        self.e['timing'][4:] = 99
        self.e['proposed'] = torch.randn(6,3)
        model = SwimMemory()
        a,_,h = model(x[None])
        b,_,_ = model(sequence(self.e)[None])
        torch.testing.assert_close(a[:,:4],b[:,:4])
        for i in (0,2):
            # Only change paint forecast for the isolation check.
            changed = x.clone()
            changed[:,23:67] += 1
            torch.testing.assert_close(h[i],model(changed[None])[2][i])

    def test_live_matches_batch(self):
        e = self.e
        for split in (False,True):
            model = SwimMemory(split)
            control = Control(model)
            actions = []
            for i in range(6):
                correction = SimpleNamespace(trace=e['outer'][:i+1],diagnostics=e['general'][:i+1])
                track = SimpleNamespace(log=e['orbit'][:i+1].tolist())
                a,_ = control.step(e['sight'][i],e['timing'][i],e['motion'][i],e['sensors'][i],
                                   SimpleNamespace(correction=correction),SimpleNamespace(ring_track=track))
                actions.append(a)
            torch.testing.assert_close(torch.stack(actions),model(sequence(e)[None])[0][0,:,:3])

    def test_masks(self):
        a,p,_ = SwimMemory()(sequence(self.e)[None])
        y = torch.zeros(1,6,19)
        valid = torch.tensor([[False]+[True]*5])
        loss = objective(a,p,y,valid)
        y = y.clone()
        y[:,0] = 1
        y[:,:,7:12] = y[:,:,13:18] = 4
        torch.testing.assert_close(loss,objective(a,p,y,valid))
        loss.backward()

    def test_related_seeds(self):
        rows = [dict(seed=1,period=1.1),dict(seed=1+(61<<22),period=5),dict(seed=2,period=5)]
        self.assertEqual(partition(rows),(rows[2:],rows[:1]))

    def test_torus_prefix(self):
        e = self.e
        e['early_outer'] = e.pop('outer')[:3]
        e['early_general'] = e.pop('general')[:3]
        x = sequence(e)
        torch.testing.assert_close(x[:,55],torch.tensor([0.,1.,2.,0.,0.,0.]))
        torch.testing.assert_close(x[:,64],torch.tensor([1.,1.,1.,0.,0.,0.]))

    def test_speed_mixture(self):
        net = SwimMemory()
        with torch.no_grad():
            net.actor.weight.zero_()
            net.actor.bias.copy_(torch.tensor([0.,0.,1.5,-.5,0.]))
            for logit,speed in ((0.,.5),(50.,-.5),(-50.,1.5)):
                net.actor.bias[4] = logit
                self.assertAlmostEqual(net(sequence(self.e)[None])[0][0,0,2].item(),speed)

    def test_timeout_has_no_contact_labels(self):
        a,p,_ = SwimMemory()(sequence(self.e)[None])
        y = torch.zeros(1,6,19)
        valid = torch.ones(1,6,dtype=torch.bool)
        y[:,:,6] = -1.
        loss = objective(a,p,y,valid)
        y[:,:,5:7] = -4.
        torch.testing.assert_close(loss,objective(a,p,y,valid))
