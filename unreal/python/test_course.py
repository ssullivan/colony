import math
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

import numpy as np
import torch

from body import Body
from course_hold import (A,B,DT,DECAY,MAX_FIN,CourseHold,CourseNet,
                         body_hash,load_course,remaining_yaw)
from course_probe import measure
from pilot import Pilot
from refinement import Sidestep
from report_track_memory import audit_course
from train_course import rollout


def sensors():
    s = np.zeros(15)
    s[4] = 9.81
    s[8:11] = (22e-6,0.,-43e-6)
    return s


class CourseTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(35)
        torch.set_num_threads(1)

    def test_symmetry_and_quiet(self):
        for width in (1,4):
            net = CourseNet(width)
            x = torch.randn(5,80)
            torch.testing.assert_close(net(*x),-net(*(-x)))
            self.assertLessEqual(float(net(*x).abs().max().detach()),MAX_FIN+1.e-6)
            hold = CourseHold(net)
            self.assertEqual(hold.step(sensors(),0.),0.)

    def test_release_carry(self):
        w,m = -.6,-.25
        want = remaining_yaw(w,m)
        total = 0.
        for i in range(80):
            new = A*w+B*m
            total += .5*DT*(w+new)
            w,m = new,DECAY*m
        self.assertAlmostEqual(total,want,places=9)

    def test_sensor_velocity_rebases_on_a_new_line(self):
        hold = CourseHold(CourseNet())
        s = sensors()
        s[3] = .8
        hold.step(s,0.)
        s[3] = 0.
        hold.step(s,0.)
        self.assertAlmostEqual(hold.offset,.002)
        self.assertEqual(hold.step(s,-.6),0.)
        self.assertEqual(hold.offset,0.)
        self.assertIsNone(hold.last_side)
        hold.step(s,0.)
        self.assertEqual(hold.offset,0.)
        self.assertAlmostEqual(hold.stats['side_mps'],.04)

    def test_priority_and_coast(self):
        stepper = Sidestep()
        hold = CourseHold(CourseNet())
        env = SimpleNamespace(sway=0.)
        s = sensors()
        s[3] = 1.
        stepper.stats = dict(demand=-.7)
        stepper.demand = -.7
        stepper.send(env,False,hold,s,0.)
        self.assertEqual(env.sway,-.7)
        self.assertEqual(hold.stats['mode'],'inspect')
        stepper.send(env,True,hold,s,0.)
        self.assertEqual(env.sway,0.)
        stepper.stats = None
        stepper.demand = 0.
        stepper.send(env,False,hold,s,0.)
        self.assertNotEqual(env.sway,0.)
        self.assertEqual(hold.stats['mode'],'hold')

    def test_checkpoint_and_glide(self):
        with tempfile.TemporaryDirectory() as name:
            path = Path(name)
            b,c = path/'body',path/'course'
            torch.save(dict(model=Body(4).state_dict(),width=4),b)
            torch.save(dict(version=1,width=4,body=body_hash(b),
                            model=CourseNet(4).state_dict()),c)
            net = load_course(c,b)
            self.assertFalse(net.training)
            pilot = Pilot(b)
            for yaw in (.2,-.5,0.):
                cmd = pilot.command(sensors(),[1.,0.,0.,yaw],glide=True)
                self.assertEqual(cmd[0],0.)
            self.assertEqual(len(pilot.adapter.history),3)
            with self.assertRaises(ValueError):
                load_course(c,c)

    def test_training_isolated(self):
        net = CourseNet()
        body = Body().requires_grad_(False)
        loss,metrics = rollout(net,body,24,20)
        loss.backward()
        self.assertTrue(torch.isfinite(metrics).all())
        self.assertTrue(all(p.grad is None for p in body.parameters()))
        self.assertTrue(all(torch.isfinite(p.grad).all() and p.grad.abs().sum()>0
                            for p in net.parameters()))

    def test_angle_fixed_before_scoring(self):
        line = np.zeros((101,3))
        line[20:,1] = np.arange(81)*.05
        line[20:,0] = np.arange(81)*.002
        course = dict(yaw=math.pi/2,release=20,glide=False,speed=1.)
        metrics = measure(course,line)
        self.assertAlmostEqual(metrics['final_cm'],16.)
        self.assertAlmostEqual(metrics['speed_mae'],0.)
        self.assertAlmostEqual(metrics['forward_m'],4.)

    def test_check_arms(self):
        row = dict(escape=False,command=[0.,0.],course=dict(mode='hold',fin=.3))
        audit_course([row],'course')
        with self.assertRaises(ValueError):
            audit_course([row],'retarget')
        with self.assertRaises(ValueError):
            audit_course([dict(row,escape=True)],'course')


if __name__=='__main__':
    unittest.main()
