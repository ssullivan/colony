from types import SimpleNamespace
import unittest
import numpy as np
import torch
from spatial import Grid,Spatial


def scan(t=0,x=0.,points=((.75,0.,0.),)):
    return SimpleNamespace(tick=t,x=np.array([x,0.,0.]),R=np.eye(3),
        points=np.array(points).reshape(-1,3),recognition=None,mount=np.zeros(3))


class SpatialTests(unittest.TestCase):
    def test_repeated_views_free_evidence_and_decay(self):
        m = Spatial()
        m.step(scan())
        self.assertFalse(len(m.points))
        m.step(scan(3))
        self.assertEqual(len(m.points),1)
        m.step(scan(6,.2,()))
        self.assertAlmostEqual(float(m.points[0,0]),.575,places=4)
        self.assertLess(m.cells[0][1].min(),0.)
        m.step(scan(330,.2,()))
        self.assertEqual(len(m.points),0)
        self.assertIn(0,m.features)

    def test_rollover_and_free_ray(self):
        g = Grid(.05,1.)
        for t in range(2):
            g.fuse(np.zeros(3),np.array([[.5,0.,0.]]),t)
        for t in range(2,9):
            g.fuse(np.zeros(3),np.array([[1.8,0.,0.]]),t)
        self.assertLess(g.read(np.zeros(3),9,0.)[1].max(),0.)
        shift = np.array([g.size*g.n,0.,0.])
        g.fuse(shift,shift+np.array([[.5,0.,0.]]),10)
        self.assertAlmostEqual(g.read(shift,10,0.)[1].max(),1.)

    def test_loop_and_avoidance(self):
        m = Spatial()
        m.step(scan(0,0.,()))
        m.step(scan(1,.8,()),True)
        m.step(scan(2,0.,()))
        self.assertEqual(len(m.nodes),2)
        self.assertEqual(m.links[(0,1)][0],2)
        paths = torch.zeros(2,24,3)
        paths[0,:,0] = torch.linspace(0.,1.,24)
        self.assertEqual(int(m.score(paths,torch.tensor([.1,0.])).argmax()),1)
        self.assertTrue(m.changed)
        self.assertFalse(Spatial().nodes)

    def test_mask_and_multiple_scales(self):
        m = Spatial()
        for t in (0,3):
            o = scan(t,points=((.6,0.,0.),(2.,1.,0.),(6.,2.,0.)))
            o.recognition = SimpleNamespace(bearing=(0.,0.),radius=10.)
            o.rig = SimpleNamespace(focal=140.)
            m.step(o)
        self.assertEqual([int((w>1.35).sum()) for _,w,_ in m.cells],[0,1,1])

    def test_camera_record_and_replay(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from map_view import record,export
        import json,base64
        m = Spatial()
        m.step(scan())
        fish = SimpleNamespace(spatial=m,seed=19,contacts=0,
            escape=SimpleNamespace(phase=0),focus=SimpleNamespace(mode="path"))
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root/"frames").mkdir()
            for t in [0,3]:
                m.step(scan(t))
                record(root,t,fish,np.zeros((256,256),np.uint8))
            export(root,root/"map.html")
            script = (root/"map.html").read_text(encoding="utf8")
            data = script.split("const frames=[")[1].split("];")[0]
            images = [json.loads(s.rstrip(",")) for s in data.splitlines() if s]
            self.assertEqual(len(images),2)
            self.assertTrue(base64.b64decode(images[0]).startswith(b"\xff\xd8"))

    def test_rectified_camera_to_free_cells(self):
        from odometry import triangulate
        from binocular import Rig
        left = torch.rand((256,256),generator=torch.Generator().manual_seed(42))*255
        rig = Rig()
        images = torch.stack((left,left.roll(-4,1)))
        rays,z,_,_ = triangulate(images,rig,(0,0),torch.tensor([[128.,128.]]))
        self.assertAlmostEqual(float(z[0]),rig.focal*rig.baseline/4,places=4)
        camera = np.array([.12,-.03,.02])
        grid = Grid(.15,4.)
        p = camera+rays*z[:,None]
        grid.fuse(camera,p,0)
        xyz,w,_ = grid.read(camera,0,0.)
        self.assertTrue((w<0).any())
        self.assertEqual(sum(w>0),1)
        self.assertLess(np.max(xyz[w<0,0]),p[0,0]-.15)
        self.assertLess(np.linalg.norm(xyz[w>0][0]-p[0]),.15)
