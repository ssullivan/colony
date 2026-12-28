import unittest
import numpy as np
from actuator_map import ActuatorMap


class AllocationTests(unittest.TestCase):
    def test_layouts(self):
        layouts = [np.eye(4)[[3,0,2,1]]*[-1,1,-1,1],
                   np.array([[1,0,0,1],[1,0,0,-1],[0,1,1,0],[0,-1,1,0]]),
                   np.vstack((np.eye(4),[1,0,0,1],[1,0,0,-1]))]
        rng = np.random.default_rng(42)
        for layout in layouts:
            pulse = .25*np.eye(len(layout))
            probes = np.vstack((pulse,-pulse))
            measured = probes@layout + [.01,0.,-.02,.01]
            calibration = ActuatorMap(probes,measured)
            for command in rng.uniform(-1,1,(100,4)):
                output = calibration.allocate(command)
                self.assertLessEqual(abs(output).max(),1.)
                np.testing.assert_allclose(output@layout,command,atol=1e-7)
                np.testing.assert_allclose(calibration.feedback(output),command,atol=1e-7)

    def test_underactuated_and_saturation(self):
        probes = np.vstack((np.eye(4),-np.eye(4)))
        with self.assertRaises(ValueError):
            ActuatorMap(probes,probes*[1,1,0,1])
        weak = ActuatorMap(probes,.5*probes)
        np.testing.assert_allclose(weak.allocate([-1.,0.,.5,-.2]),[-1.,0.,.5,-.2],atol=1e-7)
