import math
from types import SimpleNamespace
import unittest

import numpy as np
import torch
from body import Body,DT
from drive_response import prepared_response,FrameDrives
from glide import coast
from speed_estimate import SpeedEstimate,terminal,resistance
from strategic import Strategy


def calibrate(net,scales,flow=.04,command=1.):
    estimate = SpeedEstimate(net)
    motor = v = 0.
    s = np.zeros(15)
    s[4] = 9.81
    s[8:11] = [22.e-6,0.,-43.e-6]
    estimate.observe(s)
    trace = []
    for scale in scales:
        last = v
        for j in range(6):
            motor += (1.-math.exp(-DT/(6*.09)))*(command-motor)
            v += (DT/6)*(2.1*motor-scale*resistance(v-flow))/.9
        s[11] = motor
        s[2] = (v-last)/DT
        estimate.observe(s)
        trace.append(estimate.top)
    return estimate,trace


class CalibrationTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(42)
        torch.set_num_threads(1)
        self.body = Body()
        with torch.no_grad():
            self.body.swim[-1].weight.zero_()
            self.body.swim[-1].bias.fill_(1.1)

    def test_convergence_in_current(self):
        for flow in (-.04,.04):
            for scale in (.65,1.,1.55,2.):
                estimate,trace = calibrate(self.body,[scale]*80,flow)
                self.assertAlmostEqual(trace[-1],terminal(scale,flow),delta=.03)
                self.assertAlmostEqual(trace[39],terminal(scale,flow),delta=.06)
                self.assertLessEqual(estimate.limit,estimate.top)

    def test_change_and_no_excitation(self):
        est,v = calibrate(self.body,[.8]*80+[1.8]*80)
        self.assertAlmostEqual(v[79],terminal(.8,.04),delta=.03)
        self.assertAlmostEqual(v[119],terminal(1.8,.04),delta=.04)
        self.assertAlmostEqual(v[86],terminal(1.8,.04),delta=.05)
        _,reverse = calibrate(self.body,[1.8]*80+[.8]*80)
        self.assertAlmostEqual(reverse[86],terminal(.8,.04),delta=.05)
        est,v = calibrate(self.body,[2.]*80,command=0.)
        self.assertEqual(est.updated,0)
        self.assertEqual(est.stats()['age'],None)
        self.assertEqual(est.scale,1.)

    def test_terminal_is_not_always_reachable(self):
        with torch.no_grad():
            self.body.swim[-1].bias.fill_(.6)
        est,_ = calibrate(self.body,[1.]*80)
        self.assertLess(est.limit,est.top-.2)
        self.assertAlmostEqual(float(resistance(est.limit-est.current)*est.scale),2.1*.6,delta=.002)

    @torch.inference_mode()
    def test_arrival_and_both_forecasts(self):
        est,_ = calibrate(self.body,[1.8]*80)
        pilot = SimpleNamespace(net=self.body.eval(),velocity=torch.tensor([1.,0.,0.]))
        passage = SimpleNamespace(pilot=pilot,thrust=0.)
        job = FrameDrives(pilot,0.)
        passage.frame_drives = job
        commands = job.schedules[0]
        before = prepared_response(passage,commands,0)
        self.assertEqual(Strategy.travel_time(passage,4.,5.),(4.,1.))
        pilot.speed_estimate = est
        eta,ratio = Strategy.travel_time(passage,4.,5.)
        self.assertGreater(eta,4.5)
        self.assertLess(ratio,1.)
        self.assertLess(coast(1.,0.,10,est.scale,est.current)[-1],coast(1.,0.,10)[-1])
        after = prepared_response(passage,commands,0)
        self.assertLess(after[0,-1],before[0,-1])
        passage.frame_drives = FrameDrives(pilot,0.)
        torch.testing.assert_close(after,prepared_response(passage,commands,0))

    def test_reset_and_priority(self):
        from school import Fish
        import tempfile
        from pathlib import Path
        from course_hold import CourseNet
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'body.pt'
            torch.save({'model':self.body.state_dict()},path)
            fish = Fish(path)
            fish.learn_speed = True
            fish.course_net = CourseNet()
            fish.reset()
            water = fish.pilot.speed_estimate
            water.scale = 2.
            fish.course.offset = .08
            fish.reset()
            self.assertIsNot(fish.pilot.speed_estimate,water)
            self.assertEqual(fish.pilot.speed_estimate.scale,1.)
            self.assertEqual(fish.course.offset,0.)

    def test_skip_rotations_and_shocks(self):
        estimate = SpeedEstimate(self.body)
        s = np.zeros(15)
        s[4] = 9.81
        estimate.observe(s)
        s[2] = 10.
        estimate.observe(s)
        s[2],s[7],s[11] = 0.,1.,.6
        for i in range(10):
            estimate.observe(s)
        self.assertEqual(len(estimate.samples),0)

    def test_water_is_not_a_sensor(self):
        from speed_probe import water_panel
        from school import PANEL
        slow,fast = [PANEL.unpack(water_panel(1417594091,k)) for k in (175,65)]
        self.assertEqual(slow[:-1],fast[:-1])
        self.assertEqual((slow[-1],fast[-1]),(175,65))
