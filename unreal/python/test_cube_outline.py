import unittest
import numpy as np

from autonomous.cube_outline import Outline, outline, project
from projection import Vision


class TestOutline(unittest.TestCase):
    def test_range_model_reserves_related_seeds_and_limits_corrections(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from autonomous.range_model import RangeModel,train
        seeds = np.array([2,3,4,2+(61<<22)])
        with TemporaryDirectory() as root:
            path = Path(root)/'model.npz'
            train(path,seeds,np.ones((4,100)),np.array([100.,12.,14.,100.]),np.array([9.,7.,6.,12.]))
            model = RangeModel(path)
            self.assertEqual(model.families,{3,4})
            self.assertEqual(model.bias,13.)
            self.assertEqual(model(np.ones(100)),.008)

    def test_range_features_ignore_a_shared_world_translation(self):
        from autonomous.range_model import features
        t = np.arange(78)*.05
        yz = np.zeros((78,2))
        params = (4.,.2,.3,12.)
        def make(offset):
            frames = [(s,np.array([s,0.,0.])+offset,np.eye(3),np.zeros(2),np.zeros((2,32))) for s in t]
            return features(frames,params,yz,.1,np.zeros((78,2,32)),110.,.04)
        self.assertEqual(make(0.).shape,(100,))
        np.testing.assert_allclose(make(0.),make(2.),atol=1.e-10)

    def test_cadence_refits_nearby_modes_and_leaves_unfamiliar_motion_free(self):
        from autonomous.cube_outline import cadence_fit
        t = np.arange(-77,1)*.05
        for period in (5.2,6.,6.8,7.6):
            rate = 2*np.pi/period
            y = np.stack([.55*np.sin(rate*t),.3*np.cos(rate*t)],axis=1)
            freq,co,residual = cadence_fit(t,y,(rate+.012,np.array([[0.,0.],[.55,0.],[0.,.3]]),0.))
            self.assertAlmostEqual(freq,rate)
            np.testing.assert_allclose(co,[[0.,0.],[.55,0.],[0.,.3]],atol=1.e-10)
            self.assertLess(residual,1.e-10)
        other = (1.12,np.ones((3,2)),.002)
        self.assertIs(cadence_fit(t,y,other),other)

    def test_strong_motion_evidence_overrides_nearby_period(self):
        from autonomous.cube_outline import cadence_fit,harmonic
        t = np.arange(-77,1)*.05
        for period in (6.05,6.1):
            for phase in np.arange(32)*np.pi/16:
                y = .65*np.sin(2*np.pi*t/period+phase)
                center = np.stack([y,np.zeros_like(y)],axis=1)
                estimate = harmonic(t,center,refine=True)
                self.assertIs(cadence_fit(t,center,estimate),estimate)

    def test_stereo_heads_and_reserved_families(self):
        from autonomous.surface_calibration import SurfaceCalibration,WEIGHTS,features
        model = SurfaceCalibration()
        with np.load(WEIGHTS) as data:
            self.assertFalse(set(data['families']) & set(data['selection']))
            self.assertEqual(model.families,set(data['families']) | set(data['selection']))
        edges = np.random.default_rng(9).uniform(2.,48.,(4,2,32))
        x = features(edges)
        for w,b in model.layers[:-1]:
            x = np.tanh(x@w+b)
        w,b = model.layers[-1]
        expected = (x@w+b).clip(-1.,2.)
        for shape in range(1,6):
            np.testing.assert_allclose(model(edges,shape),expected[...,shape-1],atol=1.e-10)
        with self.assertRaises(ValueError):
            model(edges,0)

    def test_blackout_until_touch_excludes_unused_image(self):
        from autonomous.surface_report import check_blackout
        eyes = np.zeros((7,2,3,3),dtype=np.uint8)
        eyes[:2] = eyes[-1] = 1
        check_blackout(eyes,[True]*2+[False]*4,2,4)
        eyes[-2,1,0,1] = 1
        with self.assertRaises(ValueError):
            check_blackout(eyes,[True]*2+[False]*4,2,4)

    def test_blind_advance_matches_original_world_forecast(self):
        from autonomous.cube_outline import Track
        for ring in (True,False):
            track = Track(4.,np.array([.6,.8]),1.9,-8.98,1.21,
                          np.array([[.32,-.21],[.7,.12],[.1,.34]]),.3,.003,ring)
            times = np.linspace(0.,1.7,33)
            center,pose = track.predict(times+2.15)
            travel = np.array([1.76,-.5,.16])
            track.advance(2.15,travel)
            now,rotation = track.predict(times)
            np.testing.assert_allclose(now+travel,center,atol=1.e-12)
            np.testing.assert_allclose(rotation,pose,atol=1.e-12)

    def test_missing_outline_requires_imu_and_recent_history(self):
        from unittest.mock import patch
        tracker = Outline()
        tracker.frames.extend((i*.05,np.zeros(3)) for i in range(0,76,3))
        cam = Vision('warped','matched',1024,.25,3.)
        args = (2.,[1.,0.],.4,7.,cam)
        with patch('autonomous.cube_outline.fit',return_value=None) as fit:
            tracker.tick=105
            tracker.estimate(*args)
            fit.assert_not_called()
            tracker.estimate(*args,blind_origin=np.array([1.,0.,0.]))
            self.assertAlmostEqual(fit.call_args.args[1],3.)
            self.assertAlmostEqual(fit.call_args.args[3],.4-7.*1.5)
            tracker.tick=136
            tracker.estimate(*args,blind_origin=np.zeros(3))
            fit.assert_called_once()

    def test_tip_support_matches_dense_projection(self):
        from autonomous.cube_outline import RAYS
        from autonomous.hull_native import support
        uv = np.random.default_rng(2).normal(size=(29,2,76,2))[:,::-1]
        np.testing.assert_allclose(support(uv,RAYS),(uv@RAYS).max(2),atol=1.e-12)

    def test_torus_silhouette(self):
        from autonomous.cube_outline import project_torus,ring_rotation
        a,b = np.meshgrid(np.arange(512)*np.pi/256,np.arange(128)*np.pi/64)
        radius = .3315+.0935*np.cos(b)
        mesh = np.stack([.0935*np.sin(b),radius*np.cos(a),radius*np.sin(a)],-1).reshape(-1,3)
        args = (np.array([[1.6,.1,-.3]]),ring_rotation(np.array([.37])),[1.,0.],
                np.array([0.]),138.,.045)
        np.testing.assert_allclose(project_torus(*args),project(*args,vertices=mesh),atol=.005)
        np.testing.assert_allclose(project_torus(*args),project_torus(*args[:3],np.array([2.]),*args[4:]))

    def test_project_cylinder_matches_dense_rims(self):
        from autonomous.cube_outline import project_cylinder
        from autonomous.hull_rollout import cube_rotation
        angle = np.arange(4096)*(2*np.pi/4096)
        rims = np.vstack([np.column_stack([np.full_like(angle,x),np.cos(angle),np.sin(angle)])
                          for x in (-1,1)])*.425
        args = (np.array([[2.,-.4,.3],[1.6,.5,-.5],[2.4,.2,.4]]),
                cube_rotation([.8,.6],np.array([.42,-.35,.04])),[.6,-.8],
                np.array([0.,1.23,3.4]),138.,.045)
        np.testing.assert_allclose(project_cylinder(*args),project(*args,vertices=rims),atol=.0001)

    def test_project_solid_profiles(self):
        from autonomous.cube_outline import project_spiky,project_octahedron,TIPS
        self.assertEqual(TIPS.shape,(76,3))
        np.testing.assert_allclose(np.linalg.norm(TIPS,axis=1),.51)
        args = (np.array([[2.12,0.,.02]]),np.eye(3)[None],[1.,0.],np.array([0.]),100.,0.)
        okt = project_octahedron(*args)
        self.assertAlmostEqual(okt[0,0,0],21.25)
        self.assertTrue(np.all(project_spiky(*args)>=100*.425/np.sqrt(4-.425**2)-1.e-7))

    def test_motion_refinement(self):
        from autonomous.cube_outline import harmonic
        time = np.linspace(-6.9,0.,47)
        center = np.column_stack([.6*np.sin(.8331*time),.2*np.cos(.8331*time)])
        center[8] += .1
        coarse = harmonic(time,center)[0]
        fine = harmonic(time,center,refine=True)[0]
        self.assertLess(abs(fine-.8331),abs(coarse-.8331))
        self.assertAlmostEqual(fine,.8331,delta=(1.45-.62)/89/20)

    def test_history_gate(self):
        from unittest.mock import patch
        cam = Vision('warped','matched',1024,.25,3.)
        tracker = Outline(extended=True)
        tracker.tick = 138
        tracker.frames.extend((i*.05,) for i in range(0,139,3))
        with patch('autonomous.cube_outline.fit',return_value=None) as fit:
            for rate,n in [(11.5,29),(11.51,47)]:
                tracker.estimate(2.,[1.,0.],0.,rate,cam)
                self.assertEqual(len(fit.call_args.args[0]),n)

    def test_calibration_matches_torch(self):
        import torch
        from autonomous.edge_calibration import WEIGHTS, Calibration, features
        edges = np.random.default_rng(54).normal(30.,4.,(3,2,32))
        with np.load(WEIGHTS) as data:
            for depth in range(3):
                model = Calibration(depth=depth)
                self.assertEqual(len(model.families),40)
                x = torch.tensor(features(edges),dtype=torch.float32)
                for j in range(depth+1):
                    key = lambda k: torch.from_numpy(data[f'w{depth}_{2*j+k}'])
                    x = torch.nn.functional.linear(x,key(0),key(1))
                    if j<depth:
                        x = torch.tanh(x)
                expected = x[...,0].clamp(-.5,1.5).numpy()
                np.testing.assert_allclose(model(edges),expected,atol=2.e-6)

    def test_missing_edges(self):
        eyes = np.zeros((2,256,256),np.uint8)
        eyes[0,80:180,80:180] = 200
        self.assertIsNone(outline(eyes))
        eyes[1] = eyes[0]
        self.assertEqual(outline(eyes).shape,(2,32))

    def test_moving_cube(self):
        tracker = Outline()
        cam = Vision('warped','matched',1024,.25,3.)
        ticks = np.arange(0,85,3)
        t = (ticks-ticks[-1])*.05
        axis = np.array([.8,.6])
        center = np.column_stack([2.-t,.4*np.sin(t),.3*np.cos(t)])
        origin = np.column_stack([t,t*0,t*0])
        rotations = np.tile(np.eye(3),(len(t),1,1))
        edges = project(center,rotations,axis,.5+8*t,128/np.tan(np.radians(cam.fov/2)),cam.baseline_cm/200)
        edges[3,0,0] += 12
        tracker.frames.extend(zip(ticks*.05,origin,rotations,center[:,1:]+.01,edges))
        tracker.tick = ticks[-1]
        estimate = lambda: tracker.estimate(2.04,axis,.53,8.02,cam)
        track = estimate()
        self.assertIs(type(track.rate),float)
        self.assertAlmostEqual(track.rate,8.,places=3)
        self.assertAlmostEqual(track.depth,2.,places=3)
        point,_ = track.predict(np.array([1.]))
        np.testing.assert_allclose(point[0],[2.,.4*np.sin(1.),.3*np.cos(1.)],atol=.015)
        tracker.tick += 1
        self.assertIsNone(estimate())
