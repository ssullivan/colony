"""Boundary supervision, stereo rejection and acquisition handoff."""
from pathlib import Path
import tempfile
import unittest
import numpy as np
import torch
from torch import nn

from boundary import BoundaryNet,VERSION,SAMPLES,UNIT,fit_circle,refine,restore
from interceptor import Interceptor
from propulsion_report import acquisition
from train_boundary import examples


class AnalyticEdges(nn.Module):
    def __init__(self,radii):
        super().__init__()
        self.radii = radii

    def forward(self,images,boxes):
        result = torch.full((len(images),len(UNIT),len(SAMPLES)+1),-20.)
        for i,r in enumerate(self.radii):
            result[i,:,int(np.argmin(abs(SAMPLES-r)))] = 20.
        return result


def coarse():
    return np.array([[128.,123.,20.,.9,.15],[124.,123.,20.,.9,.15]],dtype='f')


class Boundaries(unittest.TestCase):
    def test_radial_labels_ignore_hole_and_clipping(self):
        model = BoundaryNet()
        data = (torch.zeros(6,1,256,256),torch.tensor([[128.,128.,24.,1.,1.]]*6))
        image,boxes,labels = examples(model,data,4,torch.Generator().manual_seed(44))
        self.assertEqual(labels.shape,(4,32,49))
        torch.testing.assert_close(labels.sum(-1),torch.ones(4,32))
        rho = model.rho[labels.argmax(2)]
        points = boxes[:,None,:2]+rho[:,:,None]*boxes[:,None,2:]*model.rays
        self.assertLess(float(((points-128.).norm(dim=2)-24.).abs().max()),.7)
        data[1][:,4] = 0
        _,_,negative = examples(model,data,4,torch.Generator().manual_seed(44))
        self.assertTrue(torch.all(negative[:,:,-1]==1))
        logits = model(image,boxes)
        loss = -(logits.log_softmax(-1)*labels).sum(-1).mean()
        loss.backward()
        self.assertTrue(all(torch.isfinite(p.grad).all() for p in model.parameters()))

    def test_partial_arc_and_null_rejection(self):
        scores = np.zeros((32,49))
        scores[:,-1] = 1.
        self.assertIsNone(fit_circle(scores,coarse()[0]))
        scores[:15,-1] = 0.
        scores[:15,22] = 1.
        self.assertIsNone(fit_circle(scores,coarse()[0]))
        scores[16:30,-1] = 0.
        scores[16:30,22] = 1.
        disk,conf = fit_circle(scores,coarse()[0])
        self.assertAlmostEqual(disk[2],20*SAMPLES[22],places=4)
        self.assertGreater(conf,.8)

    def test_stereo_support(self):
        pair = np.zeros((2,256,256),np.uint8)
        model = AnalyticEdges([1.,1.])
        disks,support = refine(model,pair,coarse())
        self.assertAlmostEqual(disks[0,0]-disks[1,0],4.,places=4)
        self.assertGreater(support,.9)
        self.assertIsNone(refine(AnalyticEdges([1.,.65]),pair,coarse()))
        boxes = coarse()
        boxes[0,1] += 12.
        self.assertIsNone(refine(model,pair,boxes))
        boxes[0,2] = np.nan
        self.assertIsNone(refine(model,pair,boxes))

    def test_lost_target_triggers_reacquisition(self):
        config = (None,'pursuit',None,None,None,'legacy')
        current = Interceptor(config)
        fish = Interceptor((*config,None,BoundaryNet()))
        self.assertFalse(current.full_sampling())
        self.assertTrue(fish.full_sampling())
        def step(diameter):
            fish.meta = {} if diameter is None else dict(observation=[1.,0.,0.],diameter_px=diameter)
            fish.sample_next()
            return fish.full_sampling()
        self.assertTrue(step(33.))
        self.assertFalse(step(38.))
        self.assertFalse(step(31.))
        self.assertTrue(step(25.))
        self.assertFalse(step(50.))
        self.assertFalse(step(None))
        self.assertFalse(step(None))
        self.assertTrue(step(None))
        self.assertFalse(step(None))
        self.assertTrue(step(None))

    def test_decoder_uses_full_observation_for_search(self):
        seen = []
        class Detector(nn.Module):
            def forward(self,x):
                seen.append(x.size(2))
                return torch.zeros(len(x),5,x.size(2)//4,x.size(2)//4)
        f = Interceptor((Detector(),'pursuit',None,None,None,'stereo',None,BoundaryNet()))
        pair = np.zeros((2,256,256),np.uint8)
        for acquiring in (True,False):
            f.acquiring = acquiring
            self.assertEqual(f.detect(pair).shape,(2,3,5))
        self.assertEqual(seen,[256,128])

    def test_old_configuration_and_frozen_model(self):
        with tempfile.TemporaryDirectory() as root:
            file = Path(root)/'boundary.pt'
            meta = dict(version=VERSION,source='base',vision=dict(fov=85))
            torch.save(dict(model=BoundaryNet().state_dict(),meta=meta),file)
            model,_ = restore(file,'base',meta['vision'])
            self.assertFalse(model.training)
            self.assertFalse(any(p.requires_grad for p in model.parameters()))
            with self.assertRaises(ValueError):
                restore(file,'other',meta['vision'])
            with self.assertRaises(ValueError):
                restore(file,'base',dict(fov=75))

    def test_checkpoint_round_trip_with_and_without_timing(self):
        from interceptor import configure
        from rim_detector import RimNet
        state = dict(model=RimNet().state_dict(),drive=None)
        self.assertEqual(len(configure(state,'pursuit',None)),6)
        net = BoundaryNet()
        state['boundary'] = dict(model=net.state_dict(),meta=dict(version=VERSION))
        for heads in (None,{'pulse':[torch.ones(4)]}):
            if heads:
                state['swim_timing'] = heads
            config = configure(state,'timed-touch','minimum')
            self.assertEqual(len(config),8)
            self.assertEqual(config[6] is None, heads is None)
            fish = Interceptor(config)
            self.assertTrue(fish.full_sampling())
            self.assertFalse(fish.boundary.training)
            for a,b in zip(net.parameters(),fish.boundary.parameters()):
                torch.testing.assert_close(a,b)

    def test_world_checks(self):
        from open_water import validate_boundary_world,digest
        with tempfile.TemporaryDirectory() as root:
            file = Path(root)/'body.pt'
            file.write_bytes(b'fish')
            ck = dict(rim_state=dict(boundary_hash='v'),body=str(file),vision={'fov':85.},
                      course_hash='c',surge_hash='s',passes=2,boundary_training_seeds=[4,5])
            spec = dict(boundary='v',course='c',surge='s',vision=ck['vision'],body=digest(file))
            validate_boundary_world(ck,spec,2)
            for key in ck:
                with self.subTest(key=key),self.assertRaises(ValueError):
                    validate_boundary_world(dict(ck,**{key:None}),spec,2)
            file.write_bytes(b'other')
            with self.assertRaises(ValueError):
                validate_boundary_world(ck,spec,2)

    def test_overlay_grid_and_clip(self):
        from projection import Vision,retinal_uv_to_rectilinear_uv
        from propulsion_view import eye_outline
        cfg = Vision(mode='warped')
        center = [117.,142.]
        points, = eye_outline([*center,24.],cfg)
        back = 256.*retinal_uv_to_rectilinear_uv((points+.5)/256.,cfg)-.5
        np.testing.assert_allclose(np.linalg.norm(back-center,axis=1),24.,atol=.001)
        segments = eye_outline([7.,154.,30.],cfg)
        self.assertTrue(segments)
        self.assertTrue(all(((s>=0)&(s<=255)).all() for s in segments))

    def test_replay_radius_and_rejection(self):
        from binocular import Rig
        from boundary_replay import projected_radius,summarize
        rig = Rig()
        pose = [0.,0.]
        geometry = np.array([0.,0.,0.,300.,0.,0.])
        values = projected_radius(geometry,[0,0.,0.],30.,pose,rig)
        expected = rig.focal*.30/(np.sqrt(3.**2-.02**2)-.12)
        np.testing.assert_allclose(values,expected,rtol=1e-5)
        self.assertIsNone(projected_radius(geometry,[512,0.,0.],30.,pose,rig))
        self.assertIsNone(projected_radius(geometry,[0,48.,0.],30.,pose,rig))
        rows = [dict(coarse=5.,geometric=None,learned=1.,combined=1.),
                dict(coarse=2.,geometric=3.,learned=None,combined=2.)]
        report = summarize(rows)
        self.assertEqual(report['geometric']['accepted'],1)
        self.assertEqual(report['combined']['within_3px'],2)
        self.assertEqual(report['learned']['median_px'],1.)
        self.assertEqual(report['geometric_combined']['within_3px'],1)
        self.assertEqual(report['geometric_combined']['median_px'],4.)

    def test_patch_report_counts_fixes_and_misses(self):
        from arrival_report import summarize
        row = dict(latency=[5.,9.],touched=1,success=0,obstacles=0,all_obstacles=0,
                   arrival_ticks=0,first_s=8.,patch_errors={'fit':[25.,40.],'fallback':[65.]})
        miss = dict(row,first_s=None,touched=0,patch_errors={'fit':[],'fallback':[]})
        stats = summarize([row,miss])
        self.assertEqual(stats['all_median_patch_deg'],40.)
        self.assertEqual(stats['all_within_patch'],1)
        self.assertEqual(stats['fit_patch_fixes'],2)
        self.assertEqual(stats['median_first_s'],8.)

    def test_acquisition_requires_three_accurate_exposures(self):
        rows,labels,radii = [],{},{}
        for i in range(7):
            p = dict(peaks=[],detector_px=256)
            if i!=1:
                p.update(observation=[1.1 if i!=3 else 3.,0.,0.],observed_radius=.32)
            rows.append(dict(ack=i,position=[0.,0.,0.],prediction=p))
            labels[i] = np.array([0.,0.,450.,100.,0.,450.])
            radii[i] = np.array([30.])
        result = acquisition(rows,labels,radii,True)
        self.assertAlmostEqual(result['lock_s'],.35)
        self.assertEqual(result['full'],7)
        self.assertEqual(result['observations'],6)
        self.assertAlmostEqual(result['radius_error_cm'],12.)
        self.assertIsNone(acquisition(rows[:6],labels,radii,True)['lock_s'])


if __name__=='__main__':
    unittest.main()
