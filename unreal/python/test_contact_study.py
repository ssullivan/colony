"""Geometry and isolation checks for the moving marked-target comparison."""
from collections import Counter
from types import SimpleNamespace as NS
import unittest
import numpy as np

from contact_study import FACTORS,ORDER,StudyAim,retime,surface_lanes,sweep,kernel
from propulsion_trial import rotation_order,rotation_controller
from moving_contact import MovingContactAim
from rotation_memory import HALF
from propulsion_report import surface


class ContactStudy(unittest.TestCase):
    def test_order(self):
        spec = dict(contact_study=True,rotation_timing={'weights':[0.]*5})
        self.assertEqual(rotation_order(spec),ORDER)
        for col in zip(*ORDER):
            self.assertEqual(set(Counter(col).values()),{2})
        self.assertEqual(set(Counter((a,b) for row in ORDER for a,b in zip(row,row[1:])).values()),{2})
        for a,flags in FACTORS.items():
            controller = rotation_controller(spec,a,335)
            self.assertEqual((controller.refine,controller.steer),flags)
            self.assertIs(controller.timing,spec['rotation_timing'])

    def test_time_warp_preserves_prefix(self):
        reach = .05*np.arange(1,11)[None].astype(float)
        delayed = retime(reach,np.array([3]),np.array([.25]),np.array([.40]))
        np.testing.assert_equal(reach[0,:3],delayed[0,:3])
        self.assertAlmostEqual(delayed[0,7],reach[0,4])
        self.assertTrue((np.diff(delayed)>0).all())

    def test_sector_edges_and_hole(self):
        for sign in (-1,1):
            for delta in (-1.e-4,1.e-4):
                phi = (HALF+delta)*sign
                value = [int(delta<0),9.35,33.15*np.cos(phi),33.15*np.sin(phi),0,1,0]
                self.assertEqual(surface(value,HALF,ring=True)['marked'],int(delta<0))
        with self.assertRaises(ValueError):
            surface([0,0,0,0,0,1,0],HALF,ring=True)

    def test_surface_directions(self):
        aims = np.array([[3.,0.,0.]])
        n = np.array([[-.8,.6,0.]])
        lanes = surface_lanes(aims,n,.4,False)
        self.assertAlmostEqual(lanes[0,0,1],.24)
        self.assertLess(lanes[0,1,1],.24)
        np.testing.assert_allclose(lanes[...,0],0)
        ring = surface_lanes(aims,np.array([[0.,0.,1.]]),.4,True)
        self.assertGreater(np.min(np.linalg.norm(ring,axis=-1)),.25)

    def setUp(self):
        if self._testMethodName.startswith('test_native'):
            try:
                kernel()
            except (OSError,RuntimeError):
                self.skipTest('build-control.cmd required')

    def test_native_between_samples_and_corner(self):
        path = np.array([[-1.,0.,0.,1,0,0],[1.,0.,0.,1,0,0]])
        paths = np.repeat(path[None],3,axis=0)
        paths[1,:,1:3] = [.425+.02,.055]
        paths[2,:,1] = .48
        hit = sweep(paths,[0,0,1],.425,False)
        self.assertAlmostEqual(hit[0,0],.2175,places=4)
        self.assertGreater(hit[1,0],0.)
        self.assertAlmostEqual(np.linalg.norm(hit[1,1:]),.425,places=3)
        self.assertEqual(hit[2,0],-1.)

    def test_native_first_touch_before_return(self):
        path = [[-.9,0.,0.,1,0,0],[.9,0.,0.,1,0,0],[-.9,0.,0.,1,0,0]]
        hit = sweep(path,[0,0,1],.425,False)
        self.assertLess(hit[0],1.)
        self.assertLess(hit[1],0.)
        turned = np.array(path)
        turned[:,3:] = [0.,1.,0.]
        self.assertGreater(sweep(turned,[0,0,1],.425,False)[0],hit[0])

    def test_callback_geometry_is_independent_of_overlap(self):
        from contact_review import proximity
        # A 1 mm gap at callback should be reported without inventing
        # penetration, changing the contact label or moving the surface.
        event = np.array([.05,700.,0.,0.,643.4,0.,0.,0.,0.,0.,1.])
        d = proximity(event,False,np.array([-.425,0.,0.]))
        self.assertAlmostEqual(d['hull_gap_mm'],1.)
        self.assertAlmostEqual(d['hull_point_error_mm'],1.)
        self.assertAlmostEqual(d['hull_angle_deg'],0.)

    def test_keep_first_pose_in_same_action_interval(self):
        from contact_review import pose_log
        frames,hits = pose_log('PATCH_FRAME 12 2.1 0 0 0 1\nCORAL_SCORE 12 0 1 2\n'
                               'PATCH_POSE 2.117 700 0 0 650 0 0 0 0 0 1\n'
                               'PATCH_POSE 2.134 701 0 0 651 0 0 0 0 0 1')
        self.assertEqual(frames[12][0],2.1)
        self.assertEqual(hits[12][1],700.)

    def test_front_to_back_forecast(self):
        from surface_aim import extrapolate
        mark = np.array([-1.,0.,0.])
        direction = extrapolate(mark,np.array([0.,0.,np.pi/3]),3.)
        np.testing.assert_allclose(direction,[1.,0.,0.],atol=1.e-8)
        self.assertEqual(surface([0,-42.5,0,0,*direction],HALF)['marked'],0)

    def test_native_torus_gap(self):
        path = np.array([[-.6,0.,0.,1,0,0],[.6,0.,0.,1,0,0]])
        self.assertEqual(sweep(path,[0,0,1],.425,True)[0],-1.)
        for angle in np.linspace(-np.pi,np.pi,13):
            path[:,1:3] = .3315*np.array([np.cos(angle),np.sin(angle)])
            hit = sweep(path,[0,0,1],.425,True)
            self.assertAlmostEqual(hit[0],(.6-.14-.0935)/1.2,places=4)
            np.testing.assert_allclose(hit[2:],path[0,1:3],atol=1.e-5)

    def test_native_controller_paths_and_pilot_parity(self):
        e = NS(speed=0.,delay=0,limit=1.,nominal=1.,yaw_limit=1.,side_current=0.,
               side=0.,current=0.,scale=1.,measures={'stop_m':.22},
               forecast=lambda u:np.nan_to_num(u)/1.6)
        odom = NS(tick=65,x=np.zeros(3),R=np.eye(3))
        timing = dict(weights=[.10,0,0,0,0])
        for a in FACTORS:
            candidate = StudyAim(a,335,timing)
            for tick in range(65):
                candidate.path.add(tick,[2.,.4*np.sin(.05*tick),.15])
            for ring in (False,True):
                candidate.ring = ring
                n,w = (np.array([0.,1.,0.]),np.array([1.,0.,0.])) if ring else (
                    np.array([-1.,0.,0.]),np.array([0.,0.,1.]))
                args = odom,e,candidate.path.at(65),.42,180,(n,w,.05,.03),None
                result = candidate.proposals(*args)
                self.assertTrue(np.isfinite(result[0]).any())
                self.assertTrue(np.isfinite(result[1]).all())
                if a=='L':
                    for x,y in zip(result,MovingContactAim.proposals(candidate,*args)):
                        np.testing.assert_array_equal(x,y)
                candidate.choose(odom,e,args[2],.42,180,args[5],{},1.)
