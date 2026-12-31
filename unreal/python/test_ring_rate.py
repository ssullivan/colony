import math
from types import SimpleNamespace
import unittest
import torch

from autonomous.ring_rate import CircularFit, ContactTrack
from autonomous.ring_spin import SpinMemory
from autonomous.policy import DT


class TestRate(unittest.TestCase):
    def test_rapid_fit_survives_six_tenths_period_dropout(self):
        reader = SimpleNamespace(sha256='unit')
        rapid = CircularFit(reader,rapid=True)
        self.assertNotEqual(rapid.sha256,CircularFit(reader,extended=True).sha256)
        half = CircularFit(reader,half_second=True)
        self.assertNotEqual(rapid.sha256,half.sha256)
        for model,period in ((rapid,.6),(half,.5)):
            self.check_dropout(model,period)

    def check_dropout(self,rapid,period):
        for rate in (-math.tau/period,math.tau/period):
            memory = SpinMemory(rapid)
            for i in range(141):
                angle = 2.9+i*DT*rate
                direction = [math.cos(angle),math.sin(angle)]
                forecast = memory.step(direction if i<78 else None)
            self.assertAlmostEqual(float(memory.rate),rate,delta=.001)
            torch.testing.assert_close(forecast[0],torch.tensor(direction),atol=.005,rtol=0)

    @classmethod
    def setUpClass(cls):
        cls.model = CircularFit(SimpleNamespace(sha256='unit'))

    def test_wrap_occlusion_and_outlier(self):
        for rate in (-6.1, -.24, 0., .35, 4.8):
            memory = SpinMemory(self.model)
            self.assertIsNone(memory.step(None))
            for i in range(161):
                angle = 3. + i*DT*rate
                direction = [math.cos(angle), math.sin(angle)]
                if i == 62:
                    direction = [1., 0.]
                curve = memory.step(None if 25 <= i < 50 or i >= 85 else direction)
            with self.subTest(rate=rate):
                self.assertAlmostEqual(float(memory.rate), rate, delta=.012)
                torch.testing.assert_close(curve[0], torch.tensor(direction), atol=.06, rtol=0)

    def test_contact_lead_keeps_pitch_and_yaw_order(self):
        track = ContactTrack(self.model)
        track.spin.anchor = torch.tensor([1., 0.])
        track.spin.rate = torch.tensor(math.pi/2)
        orbit = torch.tensor([[0., 1.], [1., 0.]])
        aim = track.contact_offset(orbit, 1.4, 1.4)
        torch.testing.assert_close(aim, torch.tensor([[1., 1.], [0., 0.]]))
        track.spin.rate = torch.tensor(.3)
        self.assertIs(track.contact_offset(orbit, 1., 1.), orbit)

    def test_extended_fit_after_three_blind_turns(self):
        model = CircularFit(SimpleNamespace(sha256='unit'),extended=True)
        self.assertNotEqual(self.model.sha256,model.sha256)
        for rate in (-math.tau/.7,math.tau/.7):
            memory = SpinMemory(model)
            for i in range(123):
                angle = 2.9+i*DT*rate
                direction = [math.cos(angle),math.sin(angle)]
                forecast = memory.step(direction if i<=80 and i%14<6 else None)
            self.assertAlmostEqual(float(memory.rate),rate,delta=.001)
            torch.testing.assert_close(forecast[0],torch.tensor(direction),atol=.005,rtol=0)
