import math
from types import SimpleNamespace
import unittest
import numpy as np

from autonomous.hull_plan import Approach,commands
from autonomous.hull_native import DLL,Native
from autonomous.hull_rollout import cube_rotation,first_contact,rollout,motor_state,HULL


class TestHullPlan(unittest.TestCase):
    @unittest.skipUnless(DLL.is_file(),'Build the optional CPU kernel with build-hull.cmd')
    def test_native_matches_numpy_under_rotating_contacts(self):
        native = Native()
        rng = np.random.default_rng(8901)
        cmd = rng.uniform(-1.,1.,(128,30,5))
        cmd[:,:,0] = .85
        state = np.eye(3),np.array([.83,-.1,.06]),np.array([.02,.05,.1]),np.zeros(5)
        args = (*state,cmd,np.array([4.6,.2,-.7]))
        path,pose = rollout(*args)
        fast,rot = native.rollout(*args)
        np.testing.assert_allclose(fast,path,rtol=0.,atol=1.e-10)
        np.testing.assert_allclose(rot,pose,rtol=0.,atol=1.e-10)
        cube = cube_rotation([.6,.8],np.arange(180)/17.)
        target = np.tile([1.9,.2,-.12],(180,1))
        a,b,_ = first_contact(path,pose,target,cube)
        self.assertTrue((a>=0).any())
        i,e,_ = native.contact(fast,rot,target,cube)
        np.testing.assert_array_equal(i,a)
        np.testing.assert_allclose(e,b,rtol=0.,atol=1.e-8)

    def test_forecast_depth_and_pitch_yaw_order(self):
        from autonomous.hull_rollout import forecast
        offsets = np.stack([np.arange(7),np.arange(7)*2.])
        target,_ = forecast(offsets,1.,np.eye(3),[1.,0.],0.,7.,np.array([0.,.25,.5]))
        np.testing.assert_allclose(target,[[1.535,0.,0.],[1.535,1.,.5],[1.535,2.,1.]])

    def test_refinement_keeps_best_candidate(self):
        from autonomous.hull_plan import plan
        state = np.eye(3),np.array([.85,0.,0.]),np.zeros(3),np.zeros(5),np.zeros(3)
        args = state,np.zeros((2,7)),1.3,np.array([.8,.6]),-7.5,6.,1.25
        _,before = plan(*args,count=16)
        _,after = plan(*args,count=16,rounds=2)
        self.assertLessEqual(after['cost'],before['cost'])

    def test_wait_for_recognition(self):
        planner = Approach()
        self.assertIsNone(planner.request(SimpleNamespace(correction=None),None,None,.5))
        self.assertGreater(planner.fin,0.)
        self.assertEqual(planner.cursor,0)

    def test_cross_axis_rejects_false_face_overlap(self):
        # Independent separating axis check using projected vertices.
        rng = np.random.default_rng(180)
        n = 400
        corners = np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)])
        a = cube_rotation([.6,.8],rng.uniform(-math.pi,math.pi,n))
        b = cube_rotation([-.8,.6],rng.uniform(-math.pi,math.pi,n))
        p = rng.uniform(-.7,.7,(n,3))
        hit,_,_ = first_contact(p[:,None],a[:,None],np.zeros(3),b[:,None])
        edge_cases = 0
        for i in range(n):
            left = (corners*HULL)@a[i].T+p[i]
            right = (corners*.425)@b[i].T
            edge = np.cross(a[i].T[:,None],b[i].T[None,:]).reshape(-1,3)
            directions = np.vstack((a[i].T,b[i].T,edge)).T
            l,r = left@directions,right@directions
            separate = (l.min(0)>r.max(0))|(r.min(0)>l.max(0))
            edge_cases += int(not separate[:6].any() and separate.any())
            self.assertEqual(hit[i]==0,not separate.any())
        self.assertGreater(edge_cases,0)

    def test_first_overlap_stops_search(self):
        path = np.array([[[-.7,0,0],[-.56,0,0],[0.,0,0]]])
        first,angle,corner = first_contact(path,np.tile(np.eye(3),(1,3,1,1)),np.zeros(3),np.eye(3))
        self.assertEqual(first[0],1)
        self.assertLess(angle[0],180/7)
        self.assertAlmostEqual(corner[0,0],.14)

    def test_motor_coast_and_fractional_release(self):
        self.assertAlmostEqual(motor_state(np.zeros(15),[1.,1.])[-1],1.-math.exp(-.1/.09))
        u = commands(np.array([[2.5,0.,0.,0.,0.,0.],[0.,.3,-.2,.25,.1,.2]]),30)
        np.testing.assert_allclose(u[0,:4,0],[-1.,-1.,0.,1.])
        path,poses = rollout(np.eye(3),np.zeros(3),np.zeros(3),np.zeros(5),u,np.zeros(3))
        self.assertEqual(path.shape,(2,180,3))
        self.assertGreater(path[1,-1,0],path[0,-1,0])
        np.testing.assert_allclose(poses[1,-1].T@poses[1,-1],np.eye(3),atol=1.e-6)

    def test_paint_moves_in_observed_direction(self):
        q = cube_rotation([.6,-.8],np.pi/2)
        np.testing.assert_allclose(q@[-1.,0.,0.],[0.,.6,-.8],atol=1.e-12)
