import unittest
from types import SimpleNamespace
import numpy as np
import torch

from intercept_motion import Movement, Pulse
from interceptor import configure, schedule, Interceptor
from rim_detector import disparity, prepare, peaks, RimNet
from trial_interceptor import experiments
from score_tracker import timed_outcome,verify_motion


class InterceptionTests(unittest.TestCase):
    def test_velocity_and_rejection(self):
        track = Movement()
        for i in range(20):
            track.update(i*.05,[7.,i*.05,0.],[.08,.04,.04])
        self.assertAlmostEqual(track.velocity[1],1.,delta=.06)
        self.assertFalse(track.update(1.,[7.,-2.,1.],[.05]*3))
        self.assertAlmostEqual(track.last,.95)
        self.assertAlmostEqual(track.prob.sum(),1.)
        self.assertEqual(track.paths([.1,.3,.6,1.2]).shape,(4,4,3))
        self.assertGreater(track.describe(1.3)['variance'][0],track.describe(1.)['variance'][0])
        track.update(2.,[7.,-.3,.1],[.1]*3)
        self.assertTrue(np.allclose(track.velocity,0))

    def test_braking_and_turning(self):
        m = Movement()
        m.velocity = np.array([0.,1.,0.])
        m.accel,m.omega = 2.,1.
        straight,faster,slower,corner = m.paths([.5,1.])
        self.assertGreater(faster[-1,1],straight[-1,1])
        self.assertAlmostEqual(slower[-1,1],.25)
        self.assertGreater(corner[-1,2],0.)

    def test_unknown_phase_and_size(self):
        for period in (2.,2.4,3.2):
            pulse = Pulse()
            for t in np.arange(0.,4.1,.05):
                pulse.observe(t,.31+.11*np.sin((t+.35)*2*np.pi/period),.9)
            for size,target in [('minimum',-.99),('medium',0.)]:
                windows = pulse.windows(4.1,size)
                self.assertEqual(len(windows),2)
                for dt in windows:
                    self.assertAlmostEqual(np.sin((4.1+.35+dt)*2*np.pi/period),target,delta=.03)
            self.assertEqual(pulse.windows(6.,'minimum'),[])

    def test_no_pulse(self):
        p = Pulse()
        for i in range(80):
            p.observe(i*.05,.31,.9)
        self.assertEqual(p.windows(4.,'minimum'),[])

    def test_contact(self):
        rows = [dict(ack=2),dict(ack=4)]
        touches = {2:31.25,4:20.}
        self.assertFalse(timed_outcome('pulse',rows,touches,'minimum')['timed'])
        self.assertTrue(timed_outcome('pulse',rows,touches,'medium')['timed'])
        xyz = np.tile([700.,80.,395.],(100,1))
        t = .35+np.arange(1,101)*.05
        verify_motion('medium',xyz,31.25+11.25*np.sin(2*np.pi*t/2.4),.35)
        with self.assertRaises(ValueError):
            configure(None,'timed-touch',None)
        self.assertIsNone(configure(None,'pursuit',None))

    def test_disparity(self):
        left = np.random.default_rng(23).integers(0,256,(256,256),dtype=np.uint8)
        right = np.roll(left,-7,1)
        pair = np.stack((left,right))
        d,s = disparity(pair,[130.,125.,18.],[123.,125.,18.])
        self.assertAlmostEqual(d,7.,delta=.1)
        self.assertGreater(s,0.)
        self.assertEqual(peaks(RimNet().eval()(prepare(pair))).shape,(2,3,5))

    def test_timing_cost(self):
        cost = schedule(1.,1.3,[.75,2.],(.95,.044))
        self.assertEqual(cost.argmin(),0)
        delayed = schedule(1.,1.3,[1.45,3.],(.95,.044))
        self.assertNotEqual(delayed.argmin(),0)

    def test_split(self):
        cases = list(experiments())
        for group,n in [('new',30),('original',8)]:
            moving,timed = (set(),set())
            for label,start,count,mode,_ in cases:
                if label==group:
                    ids = timed if mode in ('pulse','medium','mediumslow') else moving
                    ids.update(start+i*75653 for i in range(count))
            self.assertEqual(len(moving),n)
            self.assertEqual(moving,timed)
