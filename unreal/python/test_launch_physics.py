"""Regression checks for the optional accelerated launch controller."""
from types import SimpleNamespace as NS
import unittest

import numpy as np
import torch

from body import Body
from contact_study import sweep
from delay_motion import RECOVERY
from envelope import Envelope
from interceptor import EarlyOutline,Interceptor
from launch_physics import DLL,bank,paths,sweep as fast_sweep
from rotating_contact import schedules
from surge import Surge
from window_panel import design


@unittest.skipUnless(DLL.exists(),'Run build-control.cmd for native launch tests')
class LaunchPhysics(unittest.TestCase):
    def setUp(self):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(142)
            self.e = Envelope(NS(net=Body().eval(),adapter=NS(gain=1.)),Surge().eval(),True)
        self.s = np.zeros(15)
        self.s[4] = 9.81
        self.e.observe(self.s)
        self.e.speed = .83
        self.e.current = -.06
        self.e.motor = -.31
        self.e.commands.extend([.2,-.4,.6,.25,-.85])

    def test_motor_response_and_queued_actions(self):
        e = self.e
        rng = np.random.default_rng(805)
        commands = rng.choice([np.nan,1.6,.8,-.9,0.,.2],size=(17,120))
        for lag in range(5):
            e._launch = None
            e.delay = lag
            e.fast_launch = False
            before = e.forecast(commands)
            e.fast_launch = True
            after = e.forecast(commands)
            np.testing.assert_allclose(after,before,rtol=0.,atol=2.e-13)

    def test_reuse_only_within_an_observation(self):
        e = self.e
        e.fast_launch = True
        old = bank(e)
        a = schedules(e,180,(2,11))
        b = schedules(e,180,(2,11))
        self.assertIs(a,b)
        self.assertEqual(old.hits,1)
        for h,lock in [(179,(2,11)),(180,None),(180,(4,11))]:
            self.assertIsNot(a,schedules(e,h,lock))
        e.sent(-.2,.3)
        self.assertIsNot(bank(e),old)
        previous = bank(e)
        e.observe(self.s)
        self.assertIsNot(bank(e),previous)

    def test_long_hold_recomputed_not_shifted(self):
        e = self.e
        for h in [32,70,180]:
            e._launch = None
            e.fast_launch = False
            original = schedules(e,h,(4,7))
            e.fast_launch = True
            for a,b in zip(original,schedules(e,h,(4,7))):
                np.testing.assert_allclose(a,b,rtol=0.,atol=1.e-12)
            motor = bank(e)
            curves = motor.alternatives([4,2,2],[7,11,53],RECOVERY)
            # The 70-step grid explicitly integrates 53. The 180-step grid shifts it.
            self.assertEqual(motor.reused,3 if h==70 else 2)
            for mode,delay,curve in zip([4,2,2],[7,11,53],curves):
                u = np.where(np.arange(delay+RECOVERY)<delay,np.nan if mode==4 else 0.,1.6)
                e.fast_launch = False
                np.testing.assert_allclose(e.forecast(u[None])[0],curve,atol=1.e-12,rtol=0.)

    def test_all_steering_lanes_and_uncertainty_samples(self):
        rng = np.random.default_rng(409)
        h,m = 180,19
        R,_ = np.linalg.qr(rng.normal(size=(3,3)))
        t = np.arange(1,h+1)*.05
        reach = rng.normal(size=(m,h))
        lag = rng.uniform(.15,.8,(m,5))
        bearing = rng.normal(size=(m,5,3))
        target = rng.normal(size=(h+1,3))
        drift = rng.normal(size=h)
        center = rng.normal(size=(h,3))
        blend = rng.random((m,1,h))
        spread = rng.random(h)
        tangent = rng.normal(size=(m,5,3))
        a = np.minimum(1.,lag[...,None]/t)[...,None]
        b = np.minimum(1.,t/(2.*lag[...,None]))[...,None]
        for extra in [(),(center,blend,spread,tangent)]:
            desired = bearing[:,:,None,:]
            if extra:
                desired = desired+(1.-blend[...,None])*(center-desired)
            ref = np.empty((m,5,h+1,6))
            ref[:,:,0,:3],ref[:,:,0,3:] = -target[0],R[:,0]
            ref[:,:,1:,:3] = (reach[:,None,:,None]*(desired+a*(R[:,0]-desired))
                              +drift[:,None]*R[:,1]-target[1:])
            ref[:,:,1:,3:] = R[:,0]+b*(desired-R[:,0])
            if extra:
                ref = np.broadcast_to(ref,(5,*ref.shape)).copy()
                for i,sign in enumerate([-1.,1.]):
                    ref[i+1,:,:,1:,:3] += sign*.06*reach[:,None,:,None]*R[:,0]
                    ref[i+3,:,:,1:,:3] += sign*spread[:,None]*tangent[:,:,None,:]
            actual = paths(R,reach,lag,bearing,target,t,drift,*extra)
            np.testing.assert_allclose(actual,ref,rtol=0.,atol=1.e-13)

    def test_swept_hull_reference_across_turns(self):
        rng = np.random.default_rng(4322)
        xyz = rng.uniform(-.85,.85,(328,5,3))
        f = rng.normal(size=xyz.shape)
        f /= np.linalg.norm(f,axis=-1,keepdims=True)
        poses = np.concatenate((xyz,f),axis=-1)
        for ring in (True,False):
            for radius in (.17,.425,.57):
                up = rng.normal(size=3)
                up /= np.linalg.norm(up)
                ref = sweep(poses,up,radius,ring)
                np.testing.assert_array_equal(fast_sweep(poses,up,radius,ring),ref)

    def test_torus_slab_and_hole(self):
        # Include the first contact despite clear endpoints and a complete
        # return crossing. Include a grazing path next to the hole.
        a = np.zeros((5,3,6))
        a[:,:,0] = [-1.,1.,-1.]
        a[:,:,3] = 1.
        a[:,:,1] = np.array([0.,.3315,.56*.425-.036,.425+.036,.48])[:,None]
        y = fast_sweep(a,[0,0,1],.425,True)
        np.testing.assert_array_equal(y,sweep(a,[0,0,1],.425,True))
        self.assertEqual(y[0,0],-1.)
        self.assertTrue(0<y[1,0]<1)
        self.assertEqual(y[-1,0],-1.)

    def test_early_outline_is_specific_to_image_and_stereo_pair(self):
        from unittest.mock import patch
        pair = np.array([[[130.,92.,16.,.9,0.]],[[118.,92.,16.,.8,0.]]],dtype='f')
        eyes = np.zeros((2,256,256),dtype='uint8')
        with patch('hybrid.candidates',return_value={}) as fit:
            outline = EarlyOutline(eyes,pair,None)
        fit.assert_called_once()
        left,right = pair[:,0].copy()
        self.assertTrue(outline.matches(eyes,left,right))
        self.assertFalse(outline.matches(eyes.copy(),left,right))
        right[0] = np.nextafter(right[0],np.float32(0.))
        self.assertFalse(outline.matches(eyes,left,right))
        self.assertFalse(outline.matches(eyes,right,left))

    def test_early_fit_does_not_change_pair_selection(self):
        from unittest.mock import patch
        eyes = np.zeros((2,256,256),dtype='uint8')
        rig = NS(camera=lambda *a:torch.eye(3),focal=136.,baseline=.06)
        odom = NS(x=np.zeros(3),R=np.eye(3),pose=(0.,0.),rig=rig)
        for y in [128.,72.]:
            # A stronger right-eye peak outside the epipolar band must lose.
            peaks = np.array([[[130.,128.,16.,.9,0.],[50.,50.,5.,.01,0.]],
                              [[125.,y,16.,.95,0.],[124.,128.,16.,.8,0.]]],dtype='f')
            selector = NS(select=lambda options,meta:None)
            config = (None,'pursuit',None,None,None,'stereo',None,object(),selector)
            normal,early = Interceptor(config),Interceptor(config)
            with patch('hybrid.candidates',return_value={}) as fit,patch('interceptor.disparity',return_value=None):
                normal.measure(odom,eyes,0.,peaks)
                fit.reset_mock()
                with patch.object(early,'detect',return_value=peaks):
                    result = early.detect_and_fit(eyes)
                early.measure(odom,eyes,0.,result)
            self.assertEqual(fit.call_count,1 if y==128. else 2)
            self.assertEqual(early.meta.pop('reused_outline',False),y==128.)
            self.assertEqual(normal.meta,early.meta)
            self.assertEqual(early.meta['coarse_boxes'][1][0],125. if y==128. else 124.)

    def test_native_buffer_guards(self):
        with self.assertRaises(ValueError):
            fast_sweep(np.ones((7,5)),[0,0,1],.4,True)
        with self.assertRaises(ValueError):
            paths(np.eye(3),np.zeros((4,30)),np.zeros((4,4)),None,None,None,None)
        self.e.fast_launch = True
        self.e.delay = 6
        with self.assertRaises(ValueError):
            bank(self.e)

    def test_counterbalanced_comparison(self):
        order,arms = design(dict(window_part='adv-fast'))
        self.assertEqual(set(arms),set('KY'))
        self.assertEqual(sum(s[0]=='K' for s in order),4)
        self.assertTrue(all(set(s)==set(arms) for s in order))
