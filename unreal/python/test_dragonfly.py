import unittest
from types import SimpleNamespace

import numpy as np

from binocular import Rig
from dragonfly import attention, projected_paths, look_ahead
from intercept_motion import Movement
from interceptor import Interceptor
from rim_detector import disparity


class DragonflyTests(unittest.TestCase):
    def setUp(self):
        self.odom = SimpleNamespace(rig=Rig(),R=np.eye(3),x=np.zeros(3),mount=np.array([.12,-.03,.02]),
                                    pose=(0.,0.),gyro=np.zeros(3),v=np.zeros(3))
        self.track = Movement()
        for i in range(6):
            self.track.update(i*.05,[4.12,0.,.02],[.04]*3)

    def test_compensation_and_decay(self):
        o = self.odom
        field = projected_paths(self.track,o,.3)
        a,b = field[0][:,0]
        self.assertAlmostEqual(a[0]-b[0],o.rig.focal*.06/4.)
        self.assertGreater(attention(field,a,b),attention(field,a+50,b+50))
        o.x[1] = .5
        shifted = projected_paths(self.track,o,.3)
        self.assertLess(shifted[0][0,0,0],a[0])
        o.pose = (10.,0.)
        self.assertLess(projected_paths(self.track,o,.3)[0][0,0,0],shifted[0][0,0,0])
        self.assertGreater(projected_paths(self.track,o,.7)[1].min(),field[1].min())
        self.assertIsNone(projected_paths(self.track,o,1.))
        self.assertEqual(attention(None,a,b),1.)

    def test_gaze_guard(self):
        self.odom.gyro[2] = 1.
        aim = look_ahead(self.odom,self.track,.3,[0.,0.],.9)
        self.assertTrue(-2.<=aim[0]<0.)
        self.assertEqual(look_ahead(self.odom,self.track,.65,[0.,0.],.9),[0.,0.])

    def test_no_invented_evidence(self):
        f = Interceptor((None,'pursuit',None,None,[],'shape'))
        f.track = self.track
        peaks = np.array([[[128.,128.,10.,.17,.8]],[[126.,128.,10.,.17,.8]]])
        f.measure(self.odom,None,.30,peaks)
        self.assertEqual(f.track.last,.25)
        self.assertEqual(f.confidence,0.)

    def test_escape_extension(self):
        from score_tracker import verify_motion
        t = np.arange(1,264)*.05
        for path,slope in [('decelerate',-1),('accelerate',1)]:
            ramp = np.minimum(t,10.75)
            phase = t+.75*slope*(ramp*(ramp/10.75-1.)+t-ramp)
            angle = 2*np.pi*phase/7.5
            xyz = np.column_stack([np.full_like(t,700.),95*np.sin(angle),450.+95*np.cos(angle)])
            verify_motion(path,xyz)
            xyz[-1] = xyz[-2]
            with self.assertRaises(AssertionError):
                verify_motion(path,xyz)

    def test_ring_ignores_background(self):
        noise = np.random.default_rng(7).integers(0,256,(256,256),dtype=np.uint8)
        y,x = np.ogrid[:256,:256]
        radius = np.hypot(x-128,y-128)
        hole = np.where(radius<13,noise,100).astype(np.uint8)
        a,b = [128.,128.,30.],[121.,128.,30.]
        self.assertIsNone(disparity(np.stack([hole,np.roll(hole,-2,1)]),a,b,annular=True))
        rim = np.where((radius>20)&(radius<30),noise,100).astype(np.uint8)
        pair = np.stack([np.where(radius<13,hole,rim),np.roll(rim,-7,1)])
        self.assertAlmostEqual(disparity(pair,a,b,annular=True)[0],7.,delta=.2)
