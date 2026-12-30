import math
from types import SimpleNamespace
import unittest

import numpy as np
import torch

from autonomous.detail_audit import forecast
from autonomous.facet_control import FacetPace
from autonomous.paint_detail import PaintDetail,choose_reading
from autonomous.policy import DT
from projection import Vision,rectification


class TestPaintDetail(unittest.TestCase):
    def test_wait_for_shape_vote(self):
        pace = FacetPace.__new__(FacetPace)
        pace.faceted = None
        pace.vector = np.array([1.,0.,0.])
        pace.detail = PaintDetail(True)
        pace.center = (127.5,127.5,12.)
        pace.focal = 140.
        np.testing.assert_allclose(pace.cap_direction(None,np.eye(3)),[-1.,0.,0.])

    def test_gate_requires_history_and_rejects_disagreement(self):
        original = np.array([.96,.28,0.])
        center = np.array([1.,0.,0.])
        m = SimpleNamespace(rate=6.,phase=[math.cos(-6*DT),math.sin(-6*DT)],
                            axis=np.array([1.,0.]),last=20,history=[(0,)]*5)
        frame = np.diag([-1.,1.,1.])
        self.assertIs(choose_reading(original,center,frame,m),center)
        self.assertIs(choose_reading(center,original,frame,m),center)
        m.last = 4
        self.assertIs(choose_reading(original,center,frame,m),original)
        np.testing.assert_allclose(forecast(m,DT),[-1.,0.,0.],atol=1.e-7)
        np.testing.assert_allclose(forecast(m,DT+math.tau/6),[-1.,0.,0.],atol=1.e-7)

    def test_native_centroid_and_contrast_fallback(self):
        opts = SimpleNamespace(grid=rectification(Vision()),focal=140.,half_baseline_m=.03)
        box = (127.5,127.5,15.)
        y,x = np.mgrid[:256,:256]
        eyes = np.stack([np.where((x-u)**2+(y-127.5)**2<8**2,110,200)
                         for u in (131.,128.6)]).astype(np.uint8)
        m = SimpleNamespace(rate=None)
        reader = PaintDetail(True)
        original = np.array([1.,0.,0.])
        result = reader.read(eyes,opts,box,np.eye(3),original,m)
        np.testing.assert_allclose(result[1:],[.21,0.],atol=.025)
        self.assertAlmostEqual(np.linalg.norm(result),1.,places=6)
        m = SimpleNamespace(rate=6.,tick=10,phase=[1.,0.],axis=np.array([1.,0.]))
        reader.read(eyes,opts,box,np.eye(3),original,m)
        m.tick += 1
        fused = reader.read(eyes,opts,box,np.eye(3),original,m)
        self.assertEqual(len(reader.history),2)
        self.assertTrue(np.isfinite(fused).all())
        m.tick += 5
        np.testing.assert_allclose(reader.read(eyes,opts,box,np.eye(3),original,m),result)
        eyes.fill(125)
        self.assertIs(reader.read(eyes,opts,box,np.eye(3),original,m),original)
