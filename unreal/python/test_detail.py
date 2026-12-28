import unittest
import torch
from fit_detail import mirror,measure
from gaze import Gaze,restore_gaze
from retina import pack,subtile,coarse
from object_memory import observe_object
from compare_appearance import verify


class FineTests(unittest.TestCase):
    def test_detail_sampling(self):
        eyes = torch.zeros(2,2,256,256,dtype=torch.uint8)
        eyes[:,0,128:132,128:132] = 255
        eyes[:,1,0:4,0:4] = 255
        detail = subtile(pack(eyes))
        self.assertEqual(tuple(detail.shape),(2,10,32,32))
        torch.testing.assert_close(detail[0,:4,16,16],torch.tensor([.75,-.25,-.25,-.25]))
        self.assertEqual(detail[:,5:].abs().max(),0)
        torch.testing.assert_close(detail[0],subtile(pack(eyes[0])))

    def test_weights_and_memory(self):
        gaze = Gaze()
        eyes = pack(torch.randint(256,(2,256,256)))
        view,fine = coarse(eyes),subtile(eyes)
        reference = gaze(view[None])
        gaze.enable_detail()
        torch.testing.assert_close(reference,gaze(view[None],fine[None]))
        gaze(view[None],fine[None]).mean().backward()
        self.assertGreater(gaze.fine.weight.grad.abs().max().item(),0)
        with torch.no_grad():
            gaze.fine.weight.fill_(.01)
        restored = restore_gaze(dict(gaze=gaze.state_dict()))
        self.assertFalse(torch.allclose(reference,restored(view[None],fine[None])))
        torch.testing.assert_close(restored(view[None],fine[None]),gaze(view[None],fine[None]))
        self.assertEqual(observe_object(restored,view,torch.zeros(2),fine)[3].numel(),72)

    def test_stereo_augmentation(self):
        images = torch.randint(256,(3,2,256,256))
        a = pack(images)
        flipped = pack(images.flip((1,-1)))
        x,d,_ = mirror(coarse(a),subtile(a),torch.zeros(3,32,32))
        torch.testing.assert_close(x,coarse(flipped))
        torch.testing.assert_close(d,subtile(flipped),atol=1e-6,rtol=1e-5)

    def test_measures_separate_targets(self):
        views = torch.zeros(4,2,32,32)
        labels = torch.zeros(4,32,32,dtype=torch.bool)
        labels[::2,6:12,9:14] = True
        views[0,0] = labels[0]
        views[3,0] = labels[0]
        scores = measure(lambda v,_: 20*v[:,0]-10,(views,None,labels,~labels.any((1,2))))
        self.assertEqual(scores.tolist(),[[1,1,1,1,0],[1,0,0,1,1]])

    def test_crossed_pair(self):
        a = dict(seed=22,task=[4,1,0])
        b = dict(seed=22,task=[4,1,61])
        self.assertEqual(verify(b,a),(a,b))
        for other in (a,dict(b,seed=21),dict(b,task=[4,2,61])):
            with self.assertRaises(ValueError):
                verify(a,other)
