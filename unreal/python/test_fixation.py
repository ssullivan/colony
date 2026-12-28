import unittest
from types import SimpleNamespace as NS

import numpy as np

from binocular import Rig
from fixation import Fixation,project,feature
from refinement import Inspect


class FixationTests(unittest.TestCase):
    def setUp(self):
        self.q = Inspect()
        self.p = np.array([2.,.25,0.])
        self.q.candidates = [(0.,self.p,.15)]
        self.q.history.append((np.zeros(3),self.p[None]))
        self.o = NS(x=np.zeros(3),R=np.eye(3),mount=np.zeros(3),tick=24,
                    rig=Rig(),pose=(0,0),landmarks=7,pin=None,
                    left=np.random.default_rng(5).integers(0,256,(256,256),dtype=np.uint8))
        self.step = NS(start=-100,demand=0.)
        self.fix = Fixation()
        self.direct()

    def direct(self,protect=False,pursue=False):
        self.fix.direct(self.q,self.o,self.step,protect,pursue,{})

    def test_geometric_match(self):
        self.assertTrue(self.fix.ready)
        self.fix.stroke = self.o.tick
        first = project(self.o,self.p)[1][0]
        self.o.x[1] = .15
        second = project(self.o,self.p)[1][0]
        self.o.left = np.roll(self.o.left,int(round(second[0])-round(first[0])),axis=1)
        self.o.tick += 3
        self.direct()
        self.assertEqual(self.fix.stats['end'],'matched')
        self.assertEqual(self.q.views,1)
        self.assertEqual(self.q.confirmations,1)
        self.assertIsNone(self.o.pin)
        self.assertEqual(len(self.q.history),1)

    def test_inconsistent_patch_does_not_confirm_match(self):
        self.fix.stroke = self.o.tick
        self.o.x[1] = .15
        self.o.tick += 3
        self.direct()
        self.assertNotIn("end",self.fix.stats)
        self.o.tick += 15
        self.direct()
        self.assertEqual(self.fix.stats["end"],"timeout")
        self.assertEqual(self.q.views,1)
        self.assertIsNone(feature(np.zeros((256,256)),[128,128]))

    def test_rotation_and_tracking_loss(self):
        self.fix.stroke = self.o.tick
        self.o.R = self.o.rig.camera([8,0],0).numpy()
        self.o.landmarks = 0
        for i in range(3):
            self.o.tick += 3
            self.direct()
        self.assertEqual(self.q.views,0)
        self.assertEqual(self.fix.stats["end"],"tracking")

    def test_inhibit_until_aligned(self):
        self.o.tick += 1
        self.o.pose = (-25,0)
        self.direct()
        self.assertFalse(self.fix.ready)
        self.assertGreater(self.q.aim[0],0)
        self.direct(pursue=True)
        self.assertIsNone(self.o.pin)
        self.assertIsNone(self.q.aim)

    def test_protection(self):
        self.direct(protect=True)
        self.assertIsNone(self.fix.point)
        self.assertFalse(self.fix.ready)

    def test_stereo_overlap(self):
        self.assertIsNone(project(self.o,np.array([.4,-.33,0.])))
        self.o.R = -np.eye(3)
        self.direct()
        self.assertEqual(self.fix.stats["end"],"overlap")
