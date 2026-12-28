import unittest
import torch
from gaze import Gaze,local_peak,restore_gaze
from focus import center_labels,objective
from compare_swims import compare


class FocusTests(unittest.TestCase):
    def test_location_and_absence(self):
        changed = torch.zeros(2,32,32,dtype=torch.bool)
        changed[0,6:12,23:26] = True
        changed[1,1,1] = True
        labels = center_labels(changed)
        self.assertTrue(labels[0,8,24])
        self.assertFalse(labels[1].any())
        logits = torch.zeros(2,32,32,requires_grad=True)
        objective(logits,labels).backward()
        self.assertLess(logits.grad[0,8,24],0)
        self.assertGreater(logits.grad[1,8,24],0)

    def test_peak_and_legacy_restore(self):
        logits = torch.full((2,32,32),-8.)
        logits[0,8:13,6:11] = 7
        logits[0,21:24,22:25] = 10
        out = local_peak(logits)
        self.assertEqual(out[0,10,8],7)
        self.assertLess(out[0,22,23],0)
        self.assertLess(out[1].max(),0)
        net = Gaze()
        views = torch.rand(2,2,32,32)
        legacy = restore_gaze(dict(gaze=net.state_dict()))
        expected = legacy(views)
        net.enable_peak()
        restored = restore_gaze(dict(gaze=net.state_dict()))
        torch.testing.assert_close(restored(views),local_peak(expected))
        self.assertNotIn("peak",legacy.state_dict())

    def test_swim_pairing(self):
        row = dict(task=[4,1,0],clean=False,arrival=False,hits=1,closest=1.1)
        a = {5:row}
        b = {5:dict(row,clean=True,arrival=True,hits=0,closest=.5)}
        self.assertEqual(compare(a,b,1)["clean"]["better"],1)
        self.assertEqual(compare(a,b,1)["hits"]["better"],1)
        with self.assertRaises(ValueError):
            compare(a,b,2)
        with self.assertRaises(ValueError):
            compare(a,{5:dict(row,task=[4,3,0])},1)
