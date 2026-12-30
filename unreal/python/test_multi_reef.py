import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import torch

from directional_reefs import verify_multi
from score_tracker import verify_motion, timed_outcome, first_touches
from directional_policy import ExitAim, choose
from motion_bank import MotionBank
from replay_motion import body_rotation


class MultiReefTests(unittest.TestCase):
    def test_recover_rotation(self):
        from binocular import Rig
        R = Rig().camera((20.,-12.),0).numpy()
        body = np.array([3.,1.,-.2])
        view = dict(right=R[:,1],camera=body+R@np.array([.12,-.03,.02]),body=body)
        np.testing.assert_allclose(body_rotation(view),R,atol=1.e-6)

    def test_bank(self):
        bank = MotionBank()
        for t in np.arange(20)*.05:
            bank.update(t,[t,0.])
        self.assertAlmostEqual(sum(bank.weights),1.)
        self.assertGreater(bank.predict(.3)[0],1.1)
        with self.assertRaises(ValueError):
            bank.update(.5,[1.,0.])
        bank.update(2.,[0.,1.])
        np.testing.assert_allclose(bank.predict(.3),[0.,1.])
        np.testing.assert_allclose(bank.weights,np.full(4,.25))

    def test_first_contact_only(self):
        rows = [dict(ack=2),dict(ack=4)]
        hits = first_touches('CORAL_SCORE 2 0 0 0\nMULTI_TOUCH 31.25\nMULTI_TOUCH 20\nCORAL_SCORE 4 0 0 0\nMULTI_TOUCH 20')
        self.assertEqual(timed_outcome('pulse',rows,hits)['timed'],0)
        self.assertEqual(timed_outcome('medium',rows,hits)['timed'],1)
        self.assertEqual(timed_outcome('pulse',rows[1:],hits)['timed'],1)
        self.assertEqual(timed_outcome('pulse',rows,{2:20.011})['near_time'],1)
        self.assertEqual(timed_outcome('medium',rows,{})['touched'],0)

    def test_stationary_control(self):
        positions = np.tile([700.,-80.,505.],(215,1))
        fixed = np.full(215,31.25)
        radius = fixed+11.25*np.sin(2*np.pi*np.arange(1,216)/48.)
        verify_motion('fixed',positions,fixed)
        verify_motion('pulse',positions,radius)
        with self.assertRaises(AssertionError):
            verify_motion('pulse',positions,fixed)
        positions[42,1] += 1.
        with self.assertRaises(AssertionError):
            verify_motion('pulse',positions,radius)

    def test_speed_profiles(self):
        t = np.arange(215)*.05
        for mode,ramp in [('loop',0.),('accelerate',1.),('decelerate',-1.)]:
            a = (2*np.pi/7.5)*(t+.75*ramp*t*(t/10.75-1.))
            xyz = np.column_stack((700.+0*t,95.*np.sin(a),450.+95.*np.cos(a)))
            verify_motion(mode,xyz)
            with self.assertRaises(AssertionError):
                verify_motion('accelerate' if ramp<=0 else 'decelerate',xyz)

    def test_corners(self):
        rectangle = np.array([[700,0,545],[700,120,545],[700,120,355],[700,-120,355]])
        verify_motion('rectangle',rectangle)
        with self.assertRaises(AssertionError):
            verify_motion('rectangle',rectangle+np.array([0,0,10]))
        with self.assertRaises(ValueError):
            verify_motion('wander',np.zeros((15,3)))
        t = np.arange(215)*.05+.01
        y = 120.-96.*np.abs((t+1.25)%5.-2.5)
        z = 545.-38.*np.abs((t+5.)%10.-5.)
        verify_motion('zigzag',np.column_stack((700.+0*t,y,z)))

    def test_clearance(self):
        with tempfile.TemporaryDirectory() as root:
            folder = Path(root)
            log = folder/'worker-1.log'
            records = ('MULTI_LAYOUT 7 48 335 62 193\nREEF_ROUTES 7 4 48 0\n'
                       'MULTI_LAYOUT 8 11 471 65 0\nREEF_ROUTES 8 0 11 0\n')
            log.write_text(records)
            self.assertEqual(verify_multi(folder,[7,8])[7],(48,3.35,.62,193))
            for bad in ('11 1','10 0',''):
                log.write_text(records.replace('11 0',bad))
                with self.assertRaises(ValueError):
                    verify_multi(folder,[7,8])

    def test_range(self):
        for depth,expected in [(np.nan,3.6),(3.,3.4),(5.,5.),(1.,2.5)]:
            aim = ExitAim()
            with patch('directional_policy.front_depth',return_value=depth):
                aim.calibrate(None,.4)
            self.assertAlmostEqual(aim.range,expected)

    def test_lead_resets_after_loss(self):
        rig = SimpleNamespace(camera=lambda *_:torch.eye(3),focal=140.)
        odom = SimpleNamespace(recognition=None,observed=(127.5,127.5),x=np.array([4.,0.,0.]),
                               R=np.eye(3),rig=rig,pose=None,tick=1)
        aim = ExitAim()
        aim.multi = True
        aim.update(odom)
        odom.tick = 2
        odom.observed = (138.,127.5)
        aim.update(odom)
        self.assertAlmostEqual(aim.velocity[0],.2)
        odom.tick = 15
        aim.update(odom)
        np.testing.assert_array_equal(aim.velocity,[0.,0.])

    def test_independent_passage_scores(self):
        net = torch.nn.Identity()
        net.classes = 8
        logits = torch.tensor([[1.,2.,-3.,-4.,-2.,-3.,-5.,-1.]])
        with patch('directional_policy.views',return_value=logits):
            self.assertAlmostEqual(sum(choose(net,[])[1]),1.,places=6)
            net.multi = True
            choice,scores = choose(net,[])
            self.assertEqual(choice,1)
            self.assertEqual(sum(x>.5 for x in scores),2)
