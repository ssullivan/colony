import unittest
import numpy as np
import torch

from collect_dynamics import requests
from joint_intercept import JointIntercept,InterceptNet
from motor_dynamics import Dynamics,motor_state
from open_water import cross_planners
from passage import Passage,rollout
from physical_intercept import ContactPlanner,ContactNet
from report_cross import diagnose,closest_eta
from test_glide import pilot
from train_dynamics import nominal
from world import joint_rollout


class CrossTests(unittest.TestCase):
    def test_swaps(self):
        old,new = JointIntercept(InterceptNet()),ContactPlanner(ContactNet())
        motor = Dynamics()
        variants = cross_planners(old,new,motor)
        x = torch.randn(4,34)
        for a,planner in variants.items():
            self.assertIs(planner.dynamics,motor)
            expected = old if a in 'AC' else new
            torch.testing.assert_close(planner.net(x),expected.net(x))
            scorer = 'contact' if a in 'AB' else 'surface'
            reference = old if a in 'AB' else new
            for l,r in zip(getattr(planner.net,scorer).parameters(),getattr(reference.net,scorer).parameters()):
                torch.testing.assert_close(l,r)

    @torch.inference_mode()
    def test_nominal(self):
        p = pilot()
        cmd = torch.rand(4,50,5)
        cmd[:,:,3:] = 0
        state = motor_state(p,.2,None).expand(4,-1)
        expected = rollout(cmd[:,:,:3],p,.2)[0]
        torch.testing.assert_close(nominal(p.net,state,cmd),expected,atol=2e-6,rtol=1e-5)
        cmd[:,:,3] = 1
        passive = nominal(p.net,state,cmd)
        cmd[:,:,2] = -.9
        torch.testing.assert_close(nominal(p.net,state,cmd),passive)

    @torch.inference_mode()
    def test_causal(self):
        model = Dynamics()
        model.dv.weight.normal_()
        state = torch.randn(4,13)
        cmd = torch.rand(4,50,5)
        base = torch.rand(4,50,3)
        initial = model(state,cmd,base)
        cmd[:,15:] += 3
        base[:,15:] += 1
        torch.testing.assert_close(initial[:,:15],model(state,cmd,base)[:,:15])

    @torch.inference_mode()
    def test_joint(self):
        p = Passage(pilot())
        p.sway = (.2,.05,-.5,5)
        target = np.ones((50,3))
        previous = joint_rollout(p,target)
        p.dynamics = Dynamics()
        np.testing.assert_allclose(previous,joint_rollout(p,target))
        p.dynamics.dv.bias.fill_(.1)
        np.testing.assert_allclose(joint_rollout(p,target)[:,-1],previous[:,-1]+.25,atol=1e-6)

    def test_commands(self):
        self.assertEqual(list(requests(8)),list(requests(8)))
        data = [u for seed in range(10) for u in requests(seed)]
        self.assertTrue(any(u[0]<0 for u in data))
        self.assertTrue(any(u[4] and u[3] for u in data))

    def test_aim_crossing(self):
        self.assertEqual(closest_eta([0,0,0],[[1,0,0],[2,0,0]],np.array([1.5,.2,0.])),.375)
        self.assertEqual(closest_eta([0,0,0],[[0,0,0]],np.ones(3)),0.)

    def test_labels(self):
        truth = np.zeros((31,2,3))
        truth[:,1,0] = np.linspace(2,.7,31)
        rows = [dict(prediction={}) for _ in range(30)]
        self.assertEqual(diagnose(rows,truth,None,False)['reason'],'tracking')
        self.assertEqual(diagnose(rows,truth,20,False)['reason'],'touch')
