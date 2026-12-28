import unittest
import struct
import torch
from bridge import Colony, SIZE
from brain import Brain, update


class Tests(unittest.TestCase):
    def test_contract(self):
        buf = bytearray(SIZE)
        struct.pack_into("<4sId", buf, 0, b"COL1", 2, .05)
        struct.pack_into("<fIII", buf, 128, 7., 1, 2, 9)
        buf[256] = 10
        buf[256+65536] = 20
        env = Colony(buffer=buf, timeout=.02)
        env.panel = bytes(range(88))
        obs, info = env.reset(seed=42)
        self.assertEqual(buf[144:232], env.panel)
        self.assertEqual(obs["sensors"].tolist(), [0.] * 15)
        self.assertEqual(struct.unpack_from("<III", buf, 112), (0, 1, 42))
        self.assertEqual(info["distance"], 7.)
        self.assertEqual(set(obs), {"sensors", "eyes"})
        self.assertTrue(env.observation_space.contains(obs))
        self.assertEqual(list(obs["eyes"][:, 0, 0]), [10, 20])
        with self.assertRaises(ValueError):
            env.step([2., 0., 0., 0.])
        with self.assertRaises(TimeoutError):
            env.step([0.] * 4)

    def test_ppo(self):
        torch.set_num_threads(2)
        for kind in ("mlp", "gru"):
            model = Brain(kind)
            optimizer = torch.optim.Adam(model.parameters())
            inputs = torch.zeros(2, 2, 256, 256), torch.ones(2, 15)
            with torch.no_grad():
                dist, value, state = model(*inputs)
                self.assertEqual(state is None, kind == "mlp")
                action = dist.sample()
                logp = dist.log_prob(action).sum(-1)
            before = model.motor.weight.clone()
            update(model, optimizer, [(*inputs, action, logp, value, torch.ones(2))], None, 0.)
            self.assertFalse(torch.equal(model.motor.weight, before))


if __name__ == "__main__":
    unittest.main()
