"""Test the full trainer without starting or controlling any Unreal process."""
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
from types import SimpleNamespace
import numpy as np
import torch
import school
from body import Body


class FakeEnv:
    eye_pose = (0.,0.)
    def __init__(self,*args,**kwargs):
        self.mem = bytearray(131328)
        self.mem[:8] = b"COL1\x02\0\0\0"
        self.mem[80:84] = b"SCH2"
        self.last = None

    def reset(self,seed):
        self.t = 0
        self.last = dict(episode=1,distance=7.,hits=0)
        self.obs = dict(eyes=np.full((2,256,256),seed%255,np.uint8),
                        sensors=np.array([15,19,0,0,9.81]+[0.]*10,np.float32))
        return self.obs,self.last

    def step(self,action):
        assert np.isfinite(action).all() and len(self.panel)==88
        self.t += 1
        self.last = dict(self.last,distance=7.-.04*self.t)
        return self.obs,0.,self.t==37,False,self.last

    def exchange(self,action):
        pass

    def close(self):
        pass


class ParallelTest(unittest.TestCase):
    def test_fit_and_resume(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            torch.save(dict(model=Body().state_dict()),root/"body.pt")
            from skill_brain import Selector
            torch.save(Selector("F").state_dict(),root/"F.pt")
            config = SimpleNamespace(body=root/"body.pt",nav=root/"F.pt",seed=22,
                                     fish=2,frames=50,resume=None,attach=True)
            with patch.object(school,"ROOT",root),patch.object(school,"Colony",FakeEnv),patch.object(school,"mmap",SimpleNamespace(mmap=lambda *args,**kwargs:bytearray(131328))):
                school.run(config)
                config.resume = next(root.glob("runs/*/latest.pt"))
                counter = torch.load(config.resume,weights_only=True)["counters"]
                self.assertEqual(counter[0],100)
                self.assertGreater(counter[1],0)
                self.assertEqual(counter[2:4],(2,2))
                config.foveated = True
                school.run(config)
                config.resume = max(root.glob("runs/*/latest.pt"),key=lambda p:p.parent.name)
                state = torch.load(config.resume,weights_only=True)
                self.assertTrue(state["motor_adaptation"])
                self.assertTrue(state["joint_drive"])
                self.assertIn("control_optimizer",state)
                self.assertIn("retina.combine.0.weight",state["world"])
                self.assertNotIn("retina.combine.0.weight",state["control"])
                from gaze import Gaze
                config.mixed = True
                config.pursuit = "level"
                config.anticipate = True
                config.schedule_gaze = True
                config.gaze = root/"gaze.pt"
                torch.save(Gaze().state_dict(),config.gaze)
                config.foveated = False
                school.run(config)
                config.resume = max(root.glob("runs/*/latest.pt"),key=lambda p:p.parent.name)
                state = torch.load(config.resume,weights_only=True)
                self.assertIn("eye_encoder.weight",state["world"])
                self.assertIsNotNone(state["gaze"])
                self.assertIsNotNone(state['scheduler'])
                self.assertEqual(state["mix_index"],4)
                config.mixed = False
                self.assertEqual(state["horizon"],24)
                self.assertIn("lead.inject.weight",state["world"])
                self.assertEqual(state["pursuit"],"level")
                config.pursuit = None
                config.anticipate = False
                config.schedule_gaze = False
                config.gaze = None
                school.run(config)
                latest = max(root.glob("runs/*/latest.pt"),key=lambda p:p.parent.name)
                self.assertEqual(torch.load(latest,weights_only=True)["pursuit"],"level")
                self.assertEqual(len(list(root.glob("runs/*/latest.pt"))),4)


if __name__=="__main__":
    unittest.main()
