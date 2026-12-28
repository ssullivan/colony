import unittest
from unittest.mock import patch
import torch
from world import contact_hazard,allow_pursuit,guarded_plan,plan,World


class GuardTests(unittest.TestCase):
    def test_hazard(self):
        # After undoing the loss weighting, logits log(12) give odds of 1.
        logits = torch.full((2,6),12.).log()
        torch.testing.assert_close(contact_hazard(logits),torch.tensor([64.,64.]).log())
        self.assertTrue((contact_hazard(logits-1)<contact_hazard(logits)).all())

    def test_veto(self):
        old = torch.tensor([[.02,.1]]).expand(5,2)
        proposed = torch.tensor([[.01,.08],[.03,.09],[.01,.2],[float("nan"),.08],[.02,.1]])
        self.assertEqual(allow_pursuit(old,proposed).tolist(),[True,False,False,False,True])
        self.assertFalse(allow_pursuit(old*5,old*4).any())

    def test_separate_fish(self):
        base = torch.zeros(3,24,2)
        proposed = base.clone()
        proposed[:2,:,0] = .2
        action = torch.zeros(3,2)
        idx = torch.zeros(3,dtype=torch.long)
        scores = torch.zeros(3,9)
        old = torch.tensor([[.02,.10]]).expand(3,2)
        new = torch.tensor([[.01,.08],[.03,.09],[.01,.09]])
        with patch("world.plan",side_effect=[(action,idx,scores,old),(action+1,idx+1,scores+1,new)]):
            a,i,s,r,allowed,*_ = guarded_plan(None,None,None,base,proposed,None,10,None)
        self.assertEqual(allowed.tolist(),[True,False,False])
        self.assertEqual(i.tolist(),[1,0,0])
        self.assertEqual(a[:,0].tolist(),[1,0,0])
        self.assertEqual(s[:,4].tolist(),[1,0,0])
        torch.testing.assert_close(r[1:],base[1:])

    def test_no_proposal_preserves_policy(self):
        net = World()
        eyes = torch.zeros(1,4,32,32)
        sensors = torch.zeros(1,15)
        route = torch.zeros(1,12,2)
        prev = torch.zeros(1,2)
        old = plan(net,eyes,sensors,route,prev,100,prev)
        new = guarded_plan(net,eyes,sensors,route,route,prev,100,prev)
        for a,b in zip(old,new[:3]):
            torch.testing.assert_close(a,b)
        self.assertFalse(new[4].any())
