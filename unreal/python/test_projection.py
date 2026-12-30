import json
from pathlib import Path
import os
import unittest
import numpy as np
import torch

import matched_retina
from projection import (Vision, resolve, rectify, camera_ray_to_retinal_pixel,
                        retinal_pixel_to_camera_ray, retinal_uv_to_rectilinear_uv,
                        rectilinear_uv_to_retinal_uv)
from retina import Retina, SAMPLES
from world import World

cfg = Vision("warped","uniform",1024,.25,3.)


class ProjectionTest(unittest.TestCase):
    def test_identity(self):
        uv = np.random.default_rng(1).random((1200,2))
        for a,p in [(1.,3.),(.25,1.)]:
            c = Vision("warped","uniform",256,a,p)
            np.testing.assert_allclose(retinal_uv_to_rectilinear_uv(uv,c),uv)
            np.testing.assert_allclose(rectilinear_uv_to_retinal_uv(uv,c),uv,atol=1e-10)

    def test_boundary_and_center(self):
        line = np.linspace(0,1,513)
        edge = np.stack([line,line*0],1)
        for points in (edge,1-edge,edge[:,::-1],1-edge[:,::-1],[[.5,.5]]):
            np.testing.assert_allclose(retinal_uv_to_rectilinear_uv(points,cfg),points)

    def test_monotone(self):
        r = np.linspace(0,1,1001)
        v = np.stack([.5+r*.5,.5-r*.2],1)
        s = retinal_uv_to_rectilinear_uv(v,cfg)[:,0]*2-1
        self.assertTrue((np.diff(s)>0).all())
        np.testing.assert_allclose(s[[0,100,250,500,750,1000]],
                                   [0,.02575,.07421875,.21875,.50390625,1])

    def test_rays_stereo(self):
        for z in [.4,1.,2.,8.]:
            points = np.array([[z,z*.66,-.5*z],[z,0,.3*z],[z,-.72*z,.72*z]])
            pair = []
            for y in [-.03,.03]:
                ray = points-[0,y,0]
                pix = camera_ray_to_retinal_pixel(ray,cfg)
                r = retinal_pixel_to_camera_ray(pix,cfg)
                np.testing.assert_allclose(r,ray/z,atol=1e-9)
                pair.append(r[:,1])
            np.testing.assert_allclose(.06/(pair[0]-pair[1]),z,atol=1e-7)

    def test_rectification(self):
        y,x=np.mgrid[:256,:256]
        uv = (np.stack([x,y],-1)+.5)/256
        eyes = np.round(retinal_uv_to_rectilinear_uv(uv,cfg)*255).astype(np.uint8).transpose(2,0,1)
        out = rectify(eyes,cfg)
        self.assertEqual(out.shape,(2,256,256))
        self.assertEqual(out.dtype,np.uint8)
        self.assertEqual(out.nbytes,131072)
        np.testing.assert_array_equal(out,rectify(eyes,cfg))
        np.testing.assert_allclose(out,np.stack([x,y]),atol=2)

    def test_geometry_cache(self):
        from school import Fish
        fish = Fish.__new__(Fish)
        fish.vision = cfg
        fish.last_native = None
        a = np.arange(131072,dtype=np.uint8).reshape(2,256,256)
        before = a.copy()
        rect = fish.geometry(dict(eyes=a))["eyes"]
        self.assertIs(fish.geometry(dict(eyes=a))["eyes"],rect)
        self.assertIsNot(fish.geometry(dict(eyes=a.copy()))["eyes"],rect)
        np.testing.assert_array_equal(a,before)

    def test_transfer(self):
        self.assertEqual(resolve({}),Vision())
        ck = {"world":{"retina.combine.0.weight":None}}
        self.assertEqual(resolve(ck).encoder,"foveated")
        with self.assertRaisesRegex(ValueError,"allow-vision-transfer"):
            resolve(ck,"warped")
        self.assertEqual(resolve(ck,"warped",allow_vision_transfer=True),cfg)
        m = resolve({},"warped","matched")
        self.assertEqual(resolve({"vision":vars(m)},"warped"),m)
        for invalid in [dict(source=300),dict(scale=0),dict(exponent=.5)]:
            with self.assertRaises(ValueError):
                Vision(**{**vars(cfg),**invalid})

    def test_matched_temporal(self):
        x = torch.randint(256,(2,4,256,256),dtype=torch.uint8)
        packed = matched_retina.pack(x)
        self.assertEqual(packed.shape,(2,4,SAMPLES))
        torch.testing.assert_close(matched_retina.coarse(packed),
            torch.nn.functional.avg_pool2d(x.float(),8)/255)
        model = World()
        model.retina = Retina()
        model.matched = True
        model.encode(packed,torch.zeros(2,15)).sum().backward()
        self.assertGreater(float(model.retina.combine[-1].weight.grad.abs().sum()),0)

    @unittest.skipUnless(os.getenv("COLONY_EYE_TEST"),"requires Unreal optical captures")
    def test_render(self):
        from score_retina import reference, load
        root = Path(os.environ["COLONY_EYE_TEST"])
        for size in [512,1024,2048]:
            c,data,stats = load(root/str(size))
            eyes = data['eyes']
            self.assertEqual(eyes.nbytes,131072)
            raw = np.stack([np.fromfile(root/str(size)/f'eye-{i}.bgra',np.uint8).reshape(size,size,4)
                            for i in range(2)])
            error = abs(reference(raw,c,stats['srgb'])-eyes)
            self.assertLess(error.mean(),.5)
            self.assertLessEqual(error.max(),3)
            self.assertLess(abs(data['last'].astype(float)-data['previous']).mean(),2)
