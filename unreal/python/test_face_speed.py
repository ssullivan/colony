import math
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import torch

from autonomous.face_speed import FaceSpeed,load_speed,protrusion,rollout,support
from autonomous.paint import RADIUS
from autonomous.policy import DT


class TestFaceSpeed(unittest.TestCase):
    def test_radial_shift_accounts_for_translation_and_spin(self):
        import numpy as np
        from autonomous.lead_control import radial_shift
        axis = np.array([.6,-.8])
        offsets = torch.zeros(2,7)
        base = radial_shift(offsets,axis,1.,6.5)
        np.testing.assert_allclose(base,.2*axis[::-1])
        np.testing.assert_allclose(radial_shift(offsets,-axis,1.,6.5),-base)
        np.testing.assert_allclose(radial_shift(offsets,axis,1.35,6.5),base/2)
        np.testing.assert_allclose(radial_shift(offsets,axis,1.6,6.5),0.)
        self.assertGreater(np.linalg.norm(radial_shift(offsets,axis,1.,5.5)),.2)
        offsets[:,3] = torch.tensor(axis[::-1].copy())
        np.testing.assert_allclose(radial_shift(offsets,axis,1.,6.5),.12*axis[::-1])
        np.testing.assert_allclose(radial_shift(-offsets,axis,1.,6.5),.30*axis[::-1])

    def test_first_touch_ignores_later_paint_and_backpropagates(self):
        from autonomous.first_touch import contact_cost,rollout as first_rollout
        radius = torch.full((2,3),RADIUS-.08)
        theta = torch.tensor([[math.pi/2,0.,0.],[0.,math.pi/2,math.pi/2]])
        costs = contact_cost(radius,torch.zeros_like(theta),theta,1.,0.)
        self.assertGreater(float(costs[0]),1.)
        self.assertLess(float(costs[1]),.01)
        net = FaceSpeed()
        first_rollout(net,64).backward()
        for p in net.parameters():
            self.assertTrue(p.grad.isfinite().all())
            self.assertGreater(float(p.grad.abs().sum()),0.)

    def test_first_touch_checkpoint_requires_explicit_objective(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/'speed.pt'
            torch.save(dict(dt=DT,radius=RADIUS,weights=FaceSpeed().state_dict(),
                            swept=True,first_touch=True),path)
            with self.assertRaisesRegex(ValueError,'first-touch'):
                load_speed(path,swept=True)
            load_speed(path,swept=True,first_touch=True)

    def test_fast_cube_uses_visual_rate_and_keeps_committed_turn(self):
        from autonomous.facet_control import FacetPace
        pace = FacetPace.__new__(FacetPace)
        pace.fast_cube = True
        pace.initial_shape = 2
        self.assertFalse(pace.use_speed_model(4.))
        pace.speed_model = FaceSpeed()
        self.assertFalse(pace.use_speed_model(math.pi))
        self.assertTrue(pace.use_speed_model(math.pi+.01))
        pace.committed = 7.
        self.assertTrue(pace.use_speed_model(math.pi-.01))
        for shape in (0,1,3,4):
            pace.initial_shape = shape
            self.assertFalse(pace.use_speed_model(4.))

    def test_face_and_vertex(self):
        angle = torch.tensor([0.,math.atan(math.sqrt(2))])
        side = torch.tensor(1/math.sqrt(2))
        expected = torch.tensor([0.,RADIUS*(math.sqrt(3)-1.)])
        for fn in (protrusion,support):
            torch.testing.assert_close(fn(angle,side),expected)
            torch.testing.assert_close(fn(-angle,side),expected)
        theta = torch.linspace(0.,math.pi,100)
        self.assertTrue((support(theta,side)+1.e-6>=protrusion(theta,side)).all())

    def test_bounded_feedback_and_gradients(self):
        with torch.random.fork_rng():
            torch.manual_seed(8)
            net = FaceSpeed()
            y = net(*torch.rand(5,100).unbind())
            self.assertTrue(((y>=-.081)&(y<=1.601)).all())
            for swept in (False,True):
                net.zero_grad()
                rollout(net,32,swept).backward()
                for p in net.parameters():
                    self.assertTrue(p.grad.isfinite().all())
                    self.assertGreater(float(p.grad.abs().sum()),0.)

    def test_rapid_model_is_differentiable_and_cannot_replace_swept_silently(self):
        net = FaceSpeed()
        loss = rollout(net,64,swept=True,rapid=True)
        loss.backward()
        self.assertTrue(torch.isfinite(loss))
        self.assertTrue(all(p.grad.isfinite().all() for p in net.parameters()))
        with TemporaryDirectory() as folder:
            path = Path(folder)/'speed.pt'
            torch.save(dict(dt=DT,radius=RADIUS,weights=net.state_dict(),swept=True,rapid=True),path)
            with self.assertRaisesRegex(ValueError,'rate range'):
                load_speed(path,swept=True)
            load_speed(path,swept=True,rapid=True)

    def test_entry_gate_uses_measured_rate_and_closing_speed(self):
        from autonomous.face_speed import EntrySpeed
        original,rapid = FaceSpeed(),FaceSpeed()
        original.sha256,rapid.sha256 = 'a'*64,'b'*64
        blend = EntrySpeed(original,rapid)
        self.assertNotEqual(blend.sha256,EntrySpeed(rapid,original).sha256)
        self.assertEqual(blend.weight(5.,.7),0.)
        self.assertEqual(blend.weight(5.7,1.),0.)
        self.assertEqual(blend.weight(5.7,.7),1.)
        self.assertAlmostEqual(blend.weight(5.7,.87),.5)
        x = torch.tensor([1.2,1.1,.87,5.7,.82])
        torch.testing.assert_close(blend(*x,weight=.5),(original(*x)+rapid(*x))/2)

    def test_speed_cap_is_symmetric_and_preserves_lower_weights(self):
        from autonomous.face_speed import EntrySpeed
        x = torch.zeros(2,7)
        x[:,3] = 2.
        self.assertAlmostEqual(EntrySpeed.limit(1.,x),.12)
        self.assertEqual(EntrySpeed.limit(0.,x),0.)
        x[:,2] = torch.tensor([.21,-.28])
        self.assertAlmostEqual(EntrySpeed.limit(1.,x),.48,places=5)
        self.assertAlmostEqual(EntrySpeed.limit(.31,-x.flip(0)),.31)
        self.assertEqual(EntrySpeed.limit(1.,2*x),1.)

    def test_alignment_matches_vertical_lateral_forecast_order(self):
        from autonomous.lead_control import aligned_sweep
        import numpy as np
        x = torch.zeros(2,7)
        x[:,3] = torch.tensor([.35,-.1])
        self.assertTrue(aligned_sweep(x,np.array([0.,1.])))
        self.assertFalse(aligned_sweep(x,np.array([1.,0.])))
        self.assertTrue(aligned_sweep(-x,np.array([0.,-1.])))
        self.assertFalse(aligned_sweep(x*0,np.array([1.,0.])))

    def test_wrong_scale(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/'bad.pt'
            torch.save(dict(dt=DT,radius=RADIUS*2),path)
            with self.assertRaises(ValueError):
                load_speed(path)

    def test_speed_checkpoint_matches_experiment(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/'speed.pt'
            net = FaceSpeed()
            torch.save(dict(dt=DT,radius=RADIUS,weights=net.state_dict(),swept=True),path)
            with self.assertRaisesRegex(ValueError,'clearance'):
                load_speed(path,swept=False)
            restored = load_speed(path,swept=True)
            self.assertFalse(restored.training)
            self.assertEqual(len(restored.sha256),64)
            features = torch.rand(5,8).unbind()
            torch.testing.assert_close(net(*features),restored(*features))
            torch.save(dict(dt=DT,radius=RADIUS,weights=net.state_dict()),path)
            load_speed(path,swept=False)
            with self.assertRaisesRegex(ValueError,'clearance'):
                load_speed(path,swept=True)
