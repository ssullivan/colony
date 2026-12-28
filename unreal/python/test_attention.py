import unittest
import torch
from attention import Attention,Scheduler,WINDOW


class AttentionTest(unittest.TestCase):
    def test_context_and_restore(self):
        a = Scheduler()
        x = torch.eye(10,dtype=torch.float64)
        for i in range(10):
            a.update(x[i],i%2,1.)
            a.update(x[i],1-i%2,-1.)
        b = Scheduler(a.state())
        for i in range(10):
            self.assertEqual(b.choose(x[i],False),i%2)
            self.assertEqual(a.choose(x[i],True),b.choose(x[i],True))

    def test_options(self):
        learner = Scheduler()
        f = Attention()
        blank = torch.zeros(2,32,32)
        zero = torch.zeros(2)
        proposal = torch.tensor([24.,0.])
        def step(pose,train):
            aim = f.decide(learner,blank,blank,pose,torch.zeros(15),proposal)
            f.outcome(learner,torch.tensor(aim),train=train)
            return aim
        self.assertEqual(step(zero,True),(0.,0.))
        for _ in range(WINDOW-1):
            step(zero,True)
        self.assertEqual(learner.counts.tolist(),[1,0])
        learner.rhs[1,0] = 2.
        for _ in range(WINDOW):
            self.assertEqual(step(zero,False),proposal.tolist())
        learner.rhs[1,0] = -2.
        self.assertEqual(step(proposal,False),(0.,0.))
        self.assertEqual(learner.counts.tolist(),[1,0])
        self.assertEqual(f.switches,2)

    def test_return_more_valuable_after_long_fixation(self):
        values = []
        for away in (0,20):
            f = Attention()
            f.away = away
            a = Scheduler()
            view = torch.zeros(2,32,32)
            pose = torch.tensor([26.,0.])
            f.decide(a,view,view,pose,torch.zeros(15),pose)
            f.outcome(a,torch.zeros(2),end=True,train=True)
            values.append(float(a.rhs[0,0]))
        self.assertGreater(values[1],values[0])
