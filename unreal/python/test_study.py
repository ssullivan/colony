import unittest
import torch
from skill_brain import ARMS, Selector
from study import decide


class StudyTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(7)
        self.data = [torch.rand(2,2,8,2,32,32),torch.rand(2,2,8,15),
                     *[torch.rand(2,2,3) for _ in range(4)],
                     torch.tensor([[[6]*3,[10]*3],[[9]*3,[10]*3]]),
                     torch.rand(2,2,33),torch.rand(2,2,3,33)]

    def test_training_and_causality(self):
        for arm in ARMS:
            with self.subTest(arm=arm):
                m = Selector(arm)
                loss,choice = decide(m,self.data,fit=True)
                loss.backward()
                self.assertTrue(torch.isfinite(loss))
                for p in m.parameters():
                    if p.grad is not None:
                        self.assertTrue(torch.isfinite(p.grad).all())
                d = [x.clone() for x in self.data]
                for x in d[2:]:
                    x.fill_(0)
                self.assertTrue(torch.equal(choice,decide(m,d)[1]))
                # Corrupt all images and body measurements after climb selection.
                for x in d[:2]:
                    x[:,:,3:] = 100
                self.assertTrue(torch.equal(choice//3,decide(m,d)[1]//3))
                d[0].zero_()
                self.assertTrue(torch.equal(decide(m,d,"blind")[1],decide(m,d)[1]))

    def test_predictions_change_decisions(self):
        for name in ("F","G","I3"):
            m = Selector(name)
            inputs = [x[:,0,:3] for x in self.data[:2]]
            q,pred = m(*inputs)
            self.assertEqual(pred.shape,(2,5,34))
            self.assertFalse(torch.allclose(q,m(*inputs,ablate=True)[0]))
            q.sum().backward()
            self.assertGreater(m.predict.weight.grad.abs().sum().item(),0)

    def test_shared_weights(self):
        m,n = Selector("H1"),Selector("H3")
        n.load_state_dict(m.state_dict())
        inputs = [x[:,0,:3] for x in self.data[:2]]
        self.assertFalse(torch.allclose(m(*inputs)[0],n(*inputs)[0]))


if __name__ == "__main__":
    unittest.main()
