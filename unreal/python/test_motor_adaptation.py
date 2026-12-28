import unittest
import numpy as np
import torch

from body import Body
from eval_motor import Channel
from motor_adaptation import MotorAdaptation


class MotorTest(unittest.TestCase):
    def test_delay_and_saturation(self):
        channel = Channel(1.5,2)
        action = np.array([.5,-.3,1.,-.3])
        for _ in range(2):
            np.testing.assert_allclose(channel.apply(action),[.5,-.3,0,0])
        np.testing.assert_allclose(channel.apply(action),[.5,-.3,1.,-.45])
        np.testing.assert_allclose(action,[.5,-.3,1.,-.3])

    def test_calibration(self):
        for delay in range(5):
            for gain in (.61,1.,1.27,1.68):
                link = Channel(gain,delay)
                adapter = MotorAdaptation()
                m = np.zeros(2)
                for t in range(22):
                    adapter.observe(m)
                    u = adapter.send(np.array([1.,0.,.44*np.cos(t),.32*np.sin(t)]))
                    m = .57375*m+.42625*link.apply(u)[2:]
                self.assertTrue(adapter.ready)
                self.assertEqual(adapter.delay,delay)
                self.assertLessEqual(abs(adapter.gain-gain),.010001)  # one gain bin
                self.assertTrue((abs(u)<=1).all())

    def test_no_excitation(self):
        adapter = MotorAdaptation()
        for _ in range(10):
            adapter.observe(np.zeros(2))
            adapter.send(np.zeros(4))
        self.assertFalse(adapter.ready)
        self.assertEqual((adapter.gain,adapter.delay),(1.,0))

    def test_projection_leaves_actual_state_intact(self):
        adapter = MotorAdaptation()
        adapter.delay = 2
        for _ in range(2):
            adapter.send(np.array([.1,0.,.3,.2],dtype=np.float32))
        state = torch.zeros(1,3)
        target = torch.zeros(1,4)
        route = torch.tensor([[0.,0.],[0.,0.],[.3,-.2]])
        w,m,future,*_ = adapter.predict(Body(),state,target,target,state,state,state,route)
        self.assertEqual(float(state.norm()+target.norm()),0.)
        torch.testing.assert_close(future[0,2:],route[2])
        self.assertTrue((w[0,1:]>0).all())
        self.assertTrue((m[0,2:]>0).all())
