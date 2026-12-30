import os
from pathlib import Path
import unittest
from unittest.mock import patch

import numpy as np
import torch

import control_fast as fast
from body import Body
from drive_response import responses
from passage import rollout
from refinement import subdivide
from reliability import Reliability,context,features
from spatial import Grid


@unittest.skipUnless((Path(__file__).resolve().parents[1]/'Local/control_kernels.dll').exists(),
                     'Run build-control.cmd to enable native parity tests')
class TestMapKernels(unittest.TestCase):
    def test_read_features_and_rollover(self):
        rng = np.random.default_rng(484)
        reliability = Reliability()
        for size,radius in [(.05,1.),(.15,4.),(.5,12.)]:
            grids = [Grid(size,radius),Grid(size,radius)]
            grids[0].fast = False
            grids[1].fast = True
            for t in [0,3,6,45,90,180,298,300,301,304,900]:
                pos = np.array([.015*t,-.021*t,.009*t])
                rays = pos+rng.standard_normal((42,3))*radius*.6
                for g in grids:
                    g.fuse(pos,rays,t)
                a,b = [g.read(pos,t,.2*radius) for g in grids]
                self.assertEqual(grids[0].active,grids[1].active)
                for l,r in zip(a,b):
                    np.testing.assert_array_equal(l,r)
                coords,w,age = a
                if len(w):
                    x = np.column_stack((features(coords,w,age,size,pos),context(coords,w,size)))
                    y = fast.features(coords,w,age,size,pos)
                    np.testing.assert_array_equal(x,y)
                    np.testing.assert_array_equal(reliability.predict(x),reliability.predict(y))

    def test_octants(self):
        rng = np.random.default_rng(661)
        parents = rng.random((6,3))
        sizes = rng.choice([.15,.5],6)
        origin = np.zeros(3)
        history = [(origin,np.empty((0,3))),(origin,np.eye(3)),(origin,parents)]
        history.extend((rng.random(3),rng.random((35,3))) for _ in range(6))
        with patch.dict(os.environ,COLONY_FAST=''):
            reference = subdivide(parents,sizes,history)
        with patch.dict(os.environ,COLONY_FAST='map'):
            result = subdivide(parents,sizes,history)
        for l,r in zip(reference,result):
            np.testing.assert_array_equal(l,r)


class TestScheduling(unittest.TestCase):
    def test_fresh_reef_pairs(self):
        from trial_interceptor import experiments
        plan = list(experiments(1723000000))
        self.assertEqual(len(plan),12)
        seeds = set()
        for moving,timed in zip(plan[::2],plan[1::2]):
            self.assertEqual(moving[:3],timed[:3])
            self.assertEqual(moving[2],2)
            self.assertIn(timed[3],('pulse','medium','mediumslow'))
            seeds.update([moving[1],moving[1]+75653])
        self.assertEqual(len(seeds),12)
        self.assertEqual(len(list(experiments())),16)

    def test_gaze_resolution(self):
        a = (-.04079108312726021,5.398915214538574)
        b = (-.040791161358356476,5.398914976119995)
        self.assertEqual(fast.stable_gaze(a),fast.stable_gaze(b))
        for aim in (a,b,(0.,0.),(-32.,22.),(32.,-22.),(.01,-.01)):
            result = fast.stable_gaze(aim)
            self.assertEqual(result,fast.stable_gaze(result))
            self.assertLessEqual(max(abs(x-y) for x,y in zip(aim,result)),1/8192)
        self.assertNotEqual(fast.stable_gaze(a),fast.stable_gaze((a[0]+.001,a[1])))

    def test_pixel_probe(self):
        from probe_gaze import perturb
        frames = np.full((50,2,8,8),255,np.uint8)
        frames[::2] = 0
        changed = perturb(frames,11)
        delta = abs(changed.astype(int)-frames)
        np.testing.assert_array_equal(delta.sum(axis=(1,2,3)),np.ones(50))
        np.testing.assert_array_equal(changed,perturb(frames,11))

    def test_defaults_and_overrides(self):
        with patch.dict(os.environ):
            os.environ.pop("COLONY_FAST",None)
            with patch.object(fast,"DEFAULT",fast.OPTIMIZED):
                self.assertEqual(fast.settings(),fast.OPTIMIZED)
                os.environ["COLONY_FAST"] = "reference"
                self.assertFalse(fast.enabled("map"))
                self.assertFalse(fast.enabled("drive"))
                os.environ["COLONY_FAST"] = "reuse"
                self.assertTrue(fast.enabled("reuse"))
                self.assertFalse(fast.enabled("map"))
                del os.environ["COLONY_FAST"]
            with patch.object(fast,"DEFAULT","reference"):
                self.assertEqual(fast.settings(),"reference")

    def test_stale(self):
        with self.assertRaises(RuntimeError):
            fast.join((2,5),fast.submit((1,5),lambda:23))

    def test_failure_propagates(self):
        with self.assertRaises(ZeroDivisionError):
            fast.join(7,fast.submit(7,lambda:1/0))

    @torch.inference_mode()
    def test_drive(self):
        from types import SimpleNamespace
        torch.manual_seed(13)
        pilot = SimpleNamespace(net=Body().eval(),velocity=torch.randn(3),
                                rw=torch.randn(1,3),rm=torch.randn(1,3))
        for n in (12,24):
            commands = torch.randn(36,n,3)
            sway = (.2,-.12,.7,5)
            expected = rollout(commands,pilot,.62,sway)
            job = fast.submit(n,responses,pilot,.62,commands[:,:,2])
            got = rollout(commands,pilot,.62,sway,fast.join(n,job)[0])
            for l,r in zip(expected,got):
                torch.testing.assert_close(l,r,rtol=0,atol=0)
