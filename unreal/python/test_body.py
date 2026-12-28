import tempfile
import unittest
from pathlib import Path
import numpy as np
import torch
from body import Body, evaluate, update
from pilot import Pilot


class BodyTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(12)
        self.net = Body()

    def test_independent_fish(self):
        data = [torch.randn(16,k) for k in (1,3,4,4,3,3,3)]
        batch = self.net(*data)
        singles = torch.cat([self.net(*(x[i:i+1] for x in data)) for i in range(16)])
        torch.testing.assert_close(batch,singles)
        self.assertTrue((batch.abs()<=1).all())

    def test_training(self):
        opt = torch.optim.Adam(self.net.parameters(),lr=.012)
        before = evaluate(self.net)
        for _ in range(20):
            update(self.net,opt,64)
        after = evaluate(self.net)
        self.assertTrue(all(a<b for a,b in zip(after,before)))
        for p in self.net.parameters():
            self.assertTrue(torch.isfinite(p.grad).all())

    def test_sensor_only_and_reset(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/"body.pt"
            torch.save({"model":self.net.state_dict()},path)
            pilot = Pilot(path)
            original = pilot.adapter
            s = np.zeros(15,dtype=np.float32)
            s[4] = 9.81
            target = [.6,0,0,.3]
            initial = pilot.command(s,target)
            s[5] = .6
            pilot.command(s,target)
            self.assertGreater(pilot.error.abs().sum(),0.)
            pilot.reset()
            self.assertIsNot(pilot.adapter,original)
            self.assertFalse(pilot.adapter.history)
            s[5] = 0.
            np.testing.assert_allclose(initial,pilot.command(s,target))
            self.assertEqual(pilot.velocity.norm(),0.)


if __name__=="__main__":
    unittest.main()
