import unittest
from types import SimpleNamespace
from unittest.mock import Mock
import torch
from decision import Decision,Focus,WINDOW,features


class DecisionTests(unittest.TestCase):
    def inputs(self):
        fish = SimpleNamespace(speed=1.6,map=SimpleNamespace(stats={}),
            attention=SimpleNamespace(mode="path"),escape=SimpleNamespace(phase=0),
            odom=SimpleNamespace(recognition=SimpleNamespace(bearing=[.1,.1])))
        env = SimpleNamespace(aim=(9.,8.))
        s = torch.zeros(26)
        s[19:21] = .1
        return fish,env,s

    def test_evaluation_replans_without_training(self):
        fish,env,s = self.inputs()
        focus = Focus()
        decision = Mock()
        decision.choose.side_effect = (0,1,2)
        for i in range(3*WINDOW):
            focus.apply(decision,fish,env,s,False)
            self.assertEqual(focus.mode,("path","watch","pursue")[i//WINDOW])
            self.assertEqual(focus.pursue,i>=2*WINDOW)
            self.assertEqual(env.aim==(0.,0.),i<WINDOW)
        self.assertEqual(decision.choose.call_count,3)
        decision.learn.assert_not_called()

    def test_escape_and_search_priority(self):
        fish,env,s = self.inputs()
        decision = Mock()
        decision.choose.return_value = 0
        focus = Focus()
        fish.attention.mode = "search"
        focus.apply(decision,fish,env,s,False)
        self.assertEqual(env.aim,(9.,8.))
        focus.outcome(decision,.05,True,False,False,True,False)
        decision.learn.assert_called_once()
        self.assertLess(decision.learn.call_args.args[2],-2)
        fish.escape.phase = 1
        focus.apply(decision,fish,env,s,False)
        self.assertFalse(focus.pursue)
        self.assertEqual(focus.mode,"escape")

    def test_restore_and_training(self):
        d = Decision()
        x = features([0.]*7,[0.,0.],dict(clearance=None),1.6)
        self.assertTrue(torch.isfinite(x).all())
        before = d.net(x).detach().clone()
        for _ in range(28):
            d.learn(x,0,-2.)
        self.assertLess(float(d.net(x).detach()[3]),float(before[3]))
        other = Decision(d.state())
        self.assertEqual(other.examples,28)
        self.assertEqual(other.updates,d.updates)
        torch.testing.assert_close(other.net(x),d.net(x))
        self.assertEqual([d.choose(x,True) for _ in range(20)],
                         [other.choose(x,True) for _ in range(20)])

    def test_end_of_swim_flushes_short_window(self):
        fish,env,s = self.inputs()
        decision = Mock()
        decision.choose.return_value = 2
        focus = Focus()
        focus.apply(decision,fish,env,s,True)
        focus.outcome(decision,.03,False,True,True,True,True)
        self.assertIsNone(focus.context)
        self.assertGreater(decision.learn.call_args.args[2],2)
