import unittest
import numpy as np
import torch
from brain import Brain
from inspect_brain import Inspector, SIZE, HEADER


class InspectorTest(unittest.TestCase):
    @torch.no_grad()
    def test_live_packet(self):
        torch.set_num_threads(2)
        torch.manual_seed(11)
        brain = Brain()
        buf = bytearray(SIZE)
        inspect = Inspector(brain, buf)
        self.addCleanup(inspect.close)
        state = None
        for pair in (9, 10):
            eyes = torch.randint(256, (1, 2, 256, 256), dtype=torch.uint8)
            sensors = torch.randn(1, 15)
            ref, val, hidden = brain(eyes, sensors, state)
            dist, value, state = inspect.infer(brain, eyes, sensors, state, pair)
            for actual, expected in [(dist.mean, ref.mean), (value, val), (state, hidden)]:
                self.assertTrue(torch.equal(actual, expected))
            packet = bytes(buf)
            magic, received, *ids = HEADER.unpack_from(packet)
            self.assertEqual((magic, received), (b"BRN1", pair))
            x = eyes.float()/255
            for layer, idx in enumerate(ids):
                x = brain.visual[2*layer:2*layer+2](x)
                self.assertEqual(idx, int(x[0].flatten(1).std(1).argmax()))
                f = x[0,idx]
                img = ((f-f.min())/(f.max()-f.min())*255).round().byte().numpy()
                pos = HEADER.size+2048+4096*layer
                yy = np.arange(64)*len(img)//64
                np.testing.assert_array_equal(np.frombuffer(packet,np.uint8,4096,pos).reshape(64,64),
                                              img[np.ix_(yy,yy)])
            grids = np.frombuffer(packet, "<f4", 512, HEADER.size).reshape(4,128)
            v = brain.visual(eyes.float()/255)
            fused = brain.fusion(torch.cat([v,brain.auxiliary(sensors.asinh())],-1))
            for actual, expected in zip(grids,[v, fused, hidden, brain.decision(hidden)]):
                np.testing.assert_array_equal(actual, expected.numpy().reshape(-1))
            brain(torch.zeros_like(eyes), sensors, state)
            self.assertEqual(packet, bytes(buf))


if __name__ == "__main__":
    unittest.main()
