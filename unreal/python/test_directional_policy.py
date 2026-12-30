from types import SimpleNamespace
import tempfile
from pathlib import Path
import unittest

import numpy as np
import torch

from directional_policy import AXES, ExitAim, RouteNet, choose, reference, views
from directional_reefs import verify


class RouteTests(unittest.TestCase):
    def test_all_directions(self):
        odom = SimpleNamespace(x=np.zeros(3),R=np.eye(3),gyro=np.zeros(3))
        for i,(right,up) in enumerate(AXES):
            route = reference(i,odom,24,ExitAim())
            self.assertEqual(tuple(route.shape),(24,2))
            np.testing.assert_array_equal(np.sign(route[0].numpy()),np.sign([up,right]))
            self.assertLessEqual(float(route[:,0].abs().max()),1.55)
            self.assertLessEqual(float(route[:,1].abs().max()),1.87)

    def test_diagonal_and_axial_alignment(self):
        batch = torch.zeros(8,2,256,256,dtype=torch.uint8)
        for i,(y,x) in enumerate([(10,32),(54,32),(32,10),(32,54),
                                  (12,12),(12,52),(52,12),(52,52)]):
            batch[i,:,4*y-8:4*y+8,4*x-8:4*x+8] = 255
        crops = views(batch,8)
        self.assertEqual(crops.shape,(8,8,1,29,46))
        self.assertEqual(crops[:,:,:,8:13,21:25].mean((2,3,4)).argmax(1).tolist(),list(range(8)))

    def test_same_input_same_decision(self):
        net = RouteNet(8).eval()
        eyes = np.zeros((2,256,256),np.uint8)
        choice,confidence = choose(net,eyes)
        self.assertEqual(len(confidence),8)
        self.assertEqual((choice,confidence),choose(net,eyes))
        self.assertAlmostEqual(sum(confidence),1.,places=5)

    def test_clearance_audit_rejects_wrong_corridor(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp)/'worker-8.log'
            log.write_text('REEF_ROUTES 15 7 128 0')
            verify(Path(tmp),[15],8)
            log.write_text('REEF_ROUTES 15 7 129 0')
            with self.assertRaises(ValueError):
                verify(Path(tmp),[15],8)

    def test_exit_holds_vision_estimate(self):
        aim = ExitAim()
        o = SimpleNamespace(recognition=None,observed=None,x=np.array([4.,0.,0.]),
                            R=np.eye(3),gyro=np.zeros(3))
        aim.offset[0] = -.5
        self.assertLess(float(reference(7,o,24,aim)[0,1]),0.)
        self.assertEqual(ExitAim().offset[0],0.)
