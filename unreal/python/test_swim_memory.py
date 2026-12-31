import unittest
from types import SimpleNamespace

import torch

from autonomous.swim_memory import Control, SwimMemory, objective, partition, sequence


class MemoryTests(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(27)
        self.e = dict(x=torch.empty(6,1),sight=torch.randn(6,4),timing=torch.randn(6,35),
                      motion=torch.randn(6,2,7),sensors=torch.randn(6,15),
                      orbit=torch.randn(6,3),outer=[dict(rate=i,side=2) for i in range(6)],
                      general=[(0,0,[1.,0.,0.])]*6)

    def test_causal(self):
        x = sequence(self.e)
        self.e['outer'][0].update(holding=True,hit=True)
        self.e['timing'][4:] = 99
        self.e['proposed'] = torch.randn(6,3)
        model = SwimMemory()
        a,_,h = model(x[None])
        b,_,_ = model(sequence(self.e)[None])
        torch.testing.assert_close(a[:,:4],b[:,:4])
        for i in (0,2):
            # Only change paint forecast for the isolation check.
            changed = x.clone()
            changed[:,23:67] += 1
            torch.testing.assert_close(h[i],model(changed[None])[2][i])

    def test_live_matches_batch(self):
        e = self.e
        for split in (False,True):
            model = SwimMemory(split)
            control = Control(model)
            actions = []
            for i in range(6):
                correction = SimpleNamespace(trace=e['outer'][:i+1],diagnostics=e['general'][:i+1])
                track = SimpleNamespace(log=e['orbit'][:i+1].tolist())
                a,_ = control.step(e['sight'][i],e['timing'][i],e['motion'][i],e['sensors'][i],
                                   SimpleNamespace(correction=correction),SimpleNamespace(ring_track=track))
                actions.append(a)
            torch.testing.assert_close(torch.stack(actions),model(sequence(e)[None])[0][0,:,:3])

    def test_masks(self):
        a,p,_ = SwimMemory()(sequence(self.e)[None])
        y = torch.zeros(1,6,19)
        valid = torch.tensor([[False]+[True]*5])
        loss = objective(a,p,y,valid)
        y = y.clone()
        y[:,0] = 1
        y[:,:,7:12] = y[:,:,13:18] = 4
        torch.testing.assert_close(loss,objective(a,p,y,valid))
        loss.backward()

    def test_related_seeds(self):
        rows = [dict(seed=1,period=1.1),dict(seed=1+(61<<22),period=5),dict(seed=2,period=5)]
        self.assertEqual(partition(rows),(rows[2:],rows[:1]))

    def test_torus_prefix(self):
        e = self.e
        e['early_outer'] = e.pop('outer')[:3]
        e['early_general'] = e.pop('general')[:3]
        x = sequence(e)
        torch.testing.assert_close(x[:,55],torch.tensor([0.,1.,2.,0.,0.,0.]))
        torch.testing.assert_close(x[:,64],torch.tensor([1.,1.,1.,0.,0.,0.]))

    def test_speed_mixture(self):
        net = SwimMemory()
        with torch.no_grad():
            net.actor.weight.zero_()
            net.actor.bias.copy_(torch.tensor([0.,0.,1.5,-.5,0.]))
            for logit,speed in ((0.,.5),(50.,-.5),(-50.,1.5)):
                net.actor.bias[4] = logit
                self.assertAlmostEqual(net(sequence(self.e)[None])[0][0,0,2].item(),speed)

    def test_timeout_has_no_contact_labels(self):
        a,p,_ = SwimMemory()(sequence(self.e)[None])
        y = torch.zeros(1,6,19)
        valid = torch.ones(1,6,dtype=torch.bool)
        y[:,:,6] = -1.
        loss = objective(a,p,y,valid)
        y[:,:,5:7] = -4.
        torch.testing.assert_close(loss,objective(a,p,y,valid))
