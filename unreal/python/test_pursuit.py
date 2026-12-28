import unittest
import torch
from pursuit import Pursuit
from steering_audit import summarize


class PursuitTests(unittest.TestCase):
    def setUp(self):
        self.route = torch.zeros(24,2)
        self.state = torch.tensor([.3,-.2,0.,0.,.8,0.,.2])
        self.servo = Pursuit()

    def turn(self,t=120,escaping=False):
        return self.servo.guide(self.route,t,0,self.state,escaping)

    def test_lock_and_escape(self):
        for _ in range(3):
            self.assertIs(self.turn(t=70),self.route)
        self.assertIs(self.turn(),self.route)
        self.assertIs(self.turn(),self.route)
        request = self.turn()[0]
        self.assertLess(request[0],0)
        self.assertGreater(request[1],0)
        self.servo.commit(True)
        self.assertEqual(self.servo.integral.norm(),0)
        self.assertIs(self.turn(),self.route)
        self.assertIs(self.turn(escaping=True),self.route)

    def test_consistency_and_misses(self):
        for _ in range(2):
            self.turn()
        self.state[0] *= -1
        self.assertIs(self.turn(),self.route)
        self.state[5] = .04
        for _ in range(4):
            self.assertIs(self.turn(),self.route)
        self.state[5] = 0
        self.state[4] = .1
        for _ in range(4):
            self.assertIs(self.turn(),self.route)

    def test_level_preserves_base_pitch(self):
        self.servo = Pursuit(level=True)
        self.route[:,0] = -.25
        for _ in range(8):
            aimed = self.turn()
            self.servo.commit(False)
        torch.testing.assert_close(aimed[:,0],self.route[:,0])
        self.assertGreater(aimed[0,1],0)
        self.assertEqual(self.servo.integral[0],0)

    def test_budget(self):
        limit = torch.tensor([.22,.30])
        for _ in range(60):
            route = self.turn()
            angles = self.servo.integral+.05*route.cumsum(0)
            self.assertTrue((angles.abs()<=limit+1e-5).all())
            self.servo.commit(False)
        torch.testing.assert_close(self.servo.integral.abs(),limit)

    def test_extended_budget_needs_stability(self):
        self.servo = Pursuit(extended=True)
        for _ in range(7):
            self.turn()
            self.servo.commit(False)
        torch.testing.assert_close(self.servo.limits,torch.tensor([.22,.30]))
        self.state[4] = .6
        self.turn()
        torch.testing.assert_close(self.servo.limits,torch.tensor([.22,.30]))
        self.state[4] = .95
        self.turn()
        torch.testing.assert_close(self.servo.limits,torch.tensor([.38,.58]))
        for _ in range(70):
            self.turn()
            self.servo.commit(False)
        torch.testing.assert_close(self.servo.integral.abs(),self.servo.limits)

    def test_diagnostic_excludes_post_pass(self):
        row = dict(t=120,turn=84,distance=2.,track=self.state.tolist(),
                   drift=[-.035,0.],escape=False)
        stats = summarize([dict(row,t=30),dict(row,distance=1.),row])
        self.assertEqual(stats["early"],1)
        self.assertEqual(stats["late_at_limit"],1)
        self.assertEqual(stats["late"],1)
