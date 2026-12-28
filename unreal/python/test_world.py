import unittest
from collections import deque
import torch
from school import Fish
from world import World, HORIZON, SPEEDS, fit, plan, target


class PlannerTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(912)
        self.model = World()

    def test_independent_and_visual(self):
        eyes = torch.rand(2,2,32,32)
        aux = torch.rand(2,15)*self.model.scale
        base = torch.zeros(2,HORIZON,2)
        prev = torch.zeros(2,2)
        _,_,scores = plan(self.model,eyes,aux,base,prev,100,prev)
        eyes[1].zero_()
        _,_,other = plan(self.model,eyes,aux,base,prev,100,prev)
        torch.testing.assert_close(scores[0],other[0])
        self.assertFalse(torch.allclose(scores[1],other[1]))
        self.assertFalse(torch.allclose(scores[1]-scores[1,0],other[1]-other[1,0]))
        self.assertTrue(torch.equal(plan(self.model,eyes,aux,base,prev,0)[0],base[:,0]))

    def test_terminal_mask_and_learning(self):
        replay = deque()
        holder = Fish.__new__(Fish)
        holder.pending = deque()
        eyes = torch.rand(2,32,32)
        aux = torch.zeros(15)
        for t in range(3):
            holder.add(replay,(eyes,aux),torch.zeros(2),target(eyes,aux,.04,t==2,False),t==2)
        self.assertEqual(len(holder.pending),0)
        self.assertEqual([int(s[-1].sum()) for s in replay],[3,2,1])
        before = self.model.vision[0].weight.detach().clone()
        opt = torch.optim.Adam(self.model.parameters(),lr=.002)
        first = fit(self.model,opt,replay)
        for _ in range(10):
            last = fit(self.model,opt,replay)
        self.assertLess(last,first)
        self.assertFalse(torch.equal(before,self.model.vision[0].weight))

    def test_action_changes_future(self):
        paths = torch.zeros(2,HORIZON,2)
        paths[1,3,1] = .4
        out = self.model.imagine(torch.zeros(2,64),paths)
        torch.testing.assert_close(out[0,:3],out[1,:3])
        self.assertFalse(torch.allclose(out[0,3:],out[1,3:]))

    def test_joint_choices(self):
        # Contrive four different safe speeds at the same simultaneous turn.
        # There are no probes. Every other combination predicts a collision.
        from unittest.mock import patch
        def predict(h,commands):
            self.assertEqual(commands.shape,(4*36,24,3))
            desired = torch.tensor(SPEEDS).repeat_interleave(36)
            safe = (commands[:,0,2]==desired) & (commands[:,0,0]>.1) & (commands[:,0,1]>.1)
            p = torch.zeros(len(h),24,38)
            p[:,:,36] = torch.where(safe,-15.,15.)[:,None]
            p[:,:,37] = -15.
            return p
        prev = torch.zeros(4,2)
        with patch.object(self.model,"imagine",side_effect=predict):
            command,idx,scores,risk = plan(self.model,torch.zeros(4,2,32,32),torch.zeros(4,15),
                torch.zeros(4,24,2),prev,100,prev,with_risk=True,speed=torch.full((4,),1.6))
        torch.testing.assert_close(command[:,2],torch.tensor(SPEEDS))
        self.assertTrue((command[:,:2]>.1).all())
        self.assertTrue((risk<.001).all())
        self.assertEqual(scores.shape,(4,9))


if __name__=="__main__":
    unittest.main()
