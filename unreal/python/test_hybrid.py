"""Hybrid stereo confidence, rejection, checkpoint and scoring contracts."""
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import torch

from boundary import BoundaryNet,stereo_ok
from hybrid import FEATURES,Selector,candidates,evidence,validate
from hybrid_replay import measure,summarize
from interceptor import configure,Interceptor
from propulsion_report import acquisition
from rim_detector import RimNet
from surface_aim import SurfaceAim,silhouette
from train_hybrid import fit


def calibration():
    n = len(FEATURES)
    return dict(version=1,features=list(FEATURES),threshold=.55,center=[0.]*n,
                scale=[1.]*n,coef=[0.,6.]+[0.]*(n-2),bias=-3.,
                parent='p',boundary='b',vision={'fov':85},seeds=[123])


def fixture():
    disks = np.array([[127.,127.,25.],[123.,127.,25.]])
    y,x = np.ogrid[:256,:256]
    pair = np.stack([np.where((x-u)**2+(y-v)**2<r*r,220,47)
                     for u,v,r in disks]).astype('uint8')
    return pair,disks


class Hybrid(unittest.TestCase):
    def test_choice_is_per_pair_and_uses_evidence(self):
        select = Selector(calibration())
        def proposal(w):
            return np.zeros((2,3)),np.array([0.,w]+[0.]*(len(FEATURES)-2))
        for a,b,expected in ((.9,.7,'learned'),(.8,.95,'geometric'),(.3,.4,'coarse')):
            options = dict(learned=proposal(a),geometric=proposal(b))
            meta = {}
            out = select.select(options,meta)
            self.assertEqual(meta['boundary_method'],expected)
            self.assertEqual(set(meta['boundary_scores']),set(options))
            if expected=='coarse':
                self.assertIsNone(out)
            else:
                self.assertIs(out[0],options[expected][0])
                self.assertAlmostEqual(out[1],max(meta['boundary_scores'].values()))
        meta = {}
        self.assertIsNone(select.select({},meta))
        self.assertEqual(meta['boundary_method'],'coarse')

    def test_geometric_only_and_original_return(self):
        pair,disks = fixture()
        fitted,quality = silhouette(pair[0],*disks[0],evidence=True)
        self.assertEqual(fitted,silhouette(pair[0],*disks[0]))
        self.assertGreater(quality,.6)
        with patch('hybrid.refine',return_value=None):
            options = candidates(None,pair,disks)
            self.assertEqual(set(options),{'geometric'})
            np.testing.assert_allclose(options['geometric'][0],disks,atol=1.)
            self.assertFalse(candidates(None,np.zeros_like(pair),disks))
            pair[1] = 0
            self.assertFalse(candidates(None,pair,disks))

    def test_stereo_consistency(self):
        pair,disks = fixture()
        self.assertTrue(stereo_ok(disks))
        for wrong in ([123.,127.,7.],[123.,161.,25.],[135.,127.,25.],[np.nan,127.,25.]):
            self.assertFalse(stereo_ok(np.array([disks[0],wrong])))
        disks[1,2] = np.inf
        self.assertFalse(candidates(None,pair,disks))

    def test_bilateral_edge_contrast(self):
        pair,disks = fixture()
        sharp = evidence(pair,disks,disks,.85,'geometric')
        pair[1] = 55
        flat = evidence(pair,disks,disks,.85,'geometric')
        self.assertEqual(sharp.shape,(len(FEATURES),))
        self.assertGreater(sharp[2],.8)
        self.assertEqual(flat[2],0.)

    def test_fit_and_calibration_validation(self):
        rows = [(i,'learned',np.array([0.,i%2]+[0.]*(len(FEATURES)-2)),i%2) for i in range(50)]
        data = fit(rows)
        model = Selector(data)
        self.assertGreater(model.confidence(rows[1][2]),model.confidence(rows[0][2]))
        with self.assertRaises(ValueError):
            fit(rows[::2])
        with self.assertRaises(ValueError):
            Selector(dict(data,scale=[0.]*len(FEATURES)))
        with self.assertRaises(ValueError):
            Selector(dict(data,features=list(reversed(FEATURES))))

    def test_checkpoint_and_acquisition(self):
        data = calibration()
        state = dict(model=RimNet().state_dict(),drive=None,boundary_hash='b',
                     boundary=dict(model=BoundaryNet().state_dict(),meta=dict(version=1,vision=data['vision'])))
        v = Interceptor(configure(state,'pursuit',None))
        self.assertIsNone(v.selector)
        self.assertTrue(v.full_sampling())
        validate(data,'p',state)
        h = Interceptor(configure(dict(state,hybrid=data),'pursuit',None))
        self.assertIsInstance(h.selector,Selector)
        self.assertTrue(h.full_sampling())
        self.assertFalse(h.boundary.training)
        for key in ('parent','vision','boundary','seeds'):
            with self.assertRaises(ValueError):
                validate(dict(data,**{key:None}),'p',state)

    def test_rejection_cannot_create_patch_fix(self):
        p = dict(observation=[1.,0.,0.],boundary_method='coarse')
        obj = SurfaceAim()
        obj.observe(SimpleNamespace(meta=p),SimpleNamespace(tick=6),fixture()[0])
        self.assertNotIn('patch_normal',p)
        self.assertEqual(len(obj.samples),0)

    def test_offline_comparison_counts_fallback(self):
        _,disks = fixture()
        good = measure(disks,disks)
        bad = measure(disks+[0.,0.,4.],disks)
        row = dict(method='coarse',coarse=bad,hybrid=bad,learned=bad,geometric=good,
                   scores={'geometric':.4})
        result = summarize([row])
        self.assertEqual(result['choices'],{'coarse':1})
        self.assertEqual(result['hybrid']['correct'],0)
        self.assertAlmostEqual(result['brier'],.36)
        self.assertEqual(result['confidence']['below_55']['actual'],1.)
        self.assertEqual(result['rejected_good'],1)
        self.assertEqual(result['no_fit'],0)

    def test_last_sighting_at_impact(self):
        from propulsion_report import patch_history
        rows = [dict(ack=i,prediction={}) for i in range(3)]
        rows[0]['prediction']['patch_normal'] = [1.,0.,0.]
        rows[1]['prediction']['patch_omega'] = [0.,0.,5*np.pi]
        result = patch_history(rows,{2:np.array([0.,1.,0.])})
        self.assertFalse(result['guided_at_touch'])
        self.assertEqual(result['last_fix_s'],.1)
        self.assertEqual(result['last_guidance_s'],.05)
        self.assertAlmostEqual(result['forecast_error_deg'],0.,places=4)

    def test_reporting_validates_logged_choice(self):
        row = dict(ack=2,position=[0.,0.,0.],prediction=dict(observation=[1.,0.,0.],
                   boundary_method='coarse'))
        labels = {2:np.array([0.,0.,0.,100.,0.,0.])}
        result = acquisition([row],labels,{},False)
        self.assertEqual(result['methods'],{'coarse':1})
        row['prediction']['boundary_method'] = 'learned'
        with self.assertRaises(ValueError):
            acquisition([row],labels,{},False)


if __name__=='__main__':
    unittest.main()
