import tempfile
import unittest
from pathlib import Path

import torch

from autonomous.imitation import batch, windows
from autonomous.pixel_policy import PixelStudent, retina
from autonomous.policy import WIDTH, HISTORY_WIDTH, INPUTS, load_student
from autonomous.train_pixel import sequence, off_center
from autonomous.policy_probe import freeze


class TestPixelPolicy(unittest.TestCase):
    def test_guide_uses_measured_speed_and_rejects_gaps(self):
        from autonomous.export_policy_guide import motion
        import numpy as np
        xyz = np.array([[0,0,0,100,0,0],[3,4,0,103,4,0]])
        result = motion(xyz, np.array([5.,5.05]))
        self.assertEqual(result,dict(speed=[None,1.],distance=[1.,1.]))
        with self.assertRaises(ValueError):
            motion(xyz, np.array([5.,5.1]))

    def test_shift_changes_both_eyes_and_preserves_disparity(self):
        frames = torch.zeros(1,1,2,32,32)
        frames[0,0,0,16,15] = frames[0,0,1,16,17] = 1.
        moved,delta = off_center(frames,torch.zeros(1,1,4),torch.tensor([[[2.,-3.]]]))
        self.assertEqual(moved[0,0,0,14,12],1.)
        self.assertEqual(moved[0,0,1,14,14],1.)
        self.assertTrue(delta[0,0,0]>0 and delta[0,0,1]<0)

    def test_probe_keeps_each_swims_first_view_and_real_body_inputs(self):
        data = torch.randn(3,4,WIDTH)
        blind = freeze(data)
        torch.testing.assert_close(blind[:,-1,:64],data[:,0,:64])
        torch.testing.assert_close(blind[...,64:],data[...,64:])

    def test_restart_memory_matches_fresh_episode(self):
        net = PixelStudent(16).eval()
        x = torch.randn(1,6,WIDTH)
        expected = net(x)[0]
        _,_,_,state = net(x[:,:3])
        torch.testing.assert_close(net(x[:,3:],state)[0],expected[:,3:])
        torch.testing.assert_close(net(x,None)[0],expected)

    def test_image_order_and_no_next_exposure(self):
        eyes = torch.zeros((2,2,256,256),dtype=torch.uint8)
        eyes[0,1] = 255
        eyes[1,0] = 128
        reduced = retina(eyes)
        self.assertEqual(reduced.shape,(2,2,32,32))
        self.assertEqual(reduced[:,:,0,0].tolist(),[[0,255],[128,0]])
        net = PixelStudent(16).eval()
        torch.testing.assert_close(net.encode_eyes(eyes[0]),net.vision(reduced)[0],atol=1e-5,rtol=1e-5)

    def test_commands_are_causal_and_ignore_teacher_request(self):
        net = PixelStudent(16).eval()
        x = torch.randn(2,5,WIDTH)
        before = net(x)[0]
        x[:,:,-HISTORY_WIDTH:-HISTORY_WIDTH+4] = 99.
        x[:,3:] = 0.
        torch.testing.assert_close(net(x)[0][:,:3],before[:,:3])

    def test_pixel_checkpoint_dispatch(self):
        with tempfile.TemporaryDirectory() as folder:
            model = PixelStudent(16)
            path = Path(folder)/'stereo.pt'
            torch.save(dict(schema=1,inputs=INPUTS,world='w',vision={},encoder='stereo32',
                            architecture=dict(hidden=16),weights=model.state_dict()),path)
            loaded = load_student(path,'w',{})
            self.assertIsInstance(loaded,PixelStudent)
            self.assertFalse(loaded.training)

    def test_masked_sequences_keep_original_returns_and_do_not_cross_episodes(self):
        data = batch([dict(x=torch.full((n,WIDTH),float(n)),target=torch.zeros(n,4),
                          reward=torch.tensor([0.]*(n-1)+[1.]),imitate=torch.ones(n,dtype=torch.bool))
                      for n in [3,10]])
        for result in (sequence(data,width=6),windows(data,data['imitate'].nonzero(),width=6)):
            self.assertTrue((result['returns'][result['valid']]==1).all())
            self.assertFalse(result['imitate'][~result['valid']].any())
            for row,valid in zip(result['x'],result['valid']):
                self.assertEqual(row[valid,0].unique().numel(),1)
        self.assertEqual(float(data['x'][0,0,-HISTORY_WIDTH]),3.)
