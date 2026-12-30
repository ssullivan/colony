from concurrent.futures import Future
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

import numpy as np
import torch

from odometry import Odometry
from tracker_control import Cue, configure
from score_tracker import returns, compare, impacts


class ControlTests(TestCase):
    def test_shadow_and_discontinuity(self):
        with patch('tracker_control.TemporalRecognizer') as model:
            model.return_value.detect.return_value = (np.array([100.,100.]),.9)
            cue = Cue(None,None)
            eyes = np.zeros((2,256,256),np.uint8)
            eyes.flags.writeable = False
            pixel,row = cue.submit(eyes,2,'shadow').result()
            self.assertIsNone(pixel)
            self.assertEqual(row['candidate'],[100.,100.])
            self.assertFalse(cue.submit(eyes,4,'temporal').result()[1]['gap'])
            self.assertTrue(cue.submit(eyes,8,'temporal').result()[1]['gap'])
            self.assertEqual(model.return_value.reset.call_count,2)
            cue.worker.shutdown()

    def test_requires_geometry(self):
        fish = SimpleNamespace(reacquire=False)
        with self.assertRaises(ValueError):
            configure(fish,'temporal',None)
        configure(fish,'current',None)
        self.assertIsNone(fish.cue)

    def test_far_conflict_is_read_only_until_commit(self):
        o = Odometry((85.,.06,0.))
        o.tick = 0
        center = np.array([127.5,127.5])
        pose = [0.,0.]
        o.target(center,pose)
        hint = Future()
        hint.set_result((np.array([245.,110.]),{}))
        with patch('odometry.detect',return_value=center):
            o.step(np.zeros((2,256,256),np.uint8),pose,np.zeros(15),pending=hint)
        self.assertEqual(o.reason,'trajectory gate')
        self.assertEqual(o.source,'current')
        self.assertEqual(len(o.sightings),2)
        np.testing.assert_equal(o.observed,center)

    def test_prediction_cannot_confirm_without_image(self):
        o = Odometry((85.,.06,0.),True)
        o.tick = 10
        o.recognition.near = True
        with patch('reacquire.candidates',return_value=[]):
            o.recognition.step(o,torch.zeros(2,256,256),[0.,0.],np.array([120.,120.]))
        self.assertIsNone(o.recognition.confirmed)
        self.assertIsNone(o.recognition.bearing)

    def test_goal_is_not_an_obstacle(self):
        data = dict(contacts=2, diagnostic=[dict(ack=2,contacts_after=1),
                                            dict(ack=4,contacts_after=2)])
        events = impacts(data,{2:[(1,'goal')],4:[(2,'obstacle')]})
        self.assertEqual(events.count('obstacle'),1)
        with self.assertRaises(ValueError):
            impacts(data,{4:[(2,'obstacle')]})

    def test_returns(self):
        v = [True]+[False]*6+[True]*3+[False]*6+[True]
        hits = v.copy()
        hits[8] = False
        self.assertEqual(returns(v,hits),[2,None])
        self.assertEqual(returns(v,[False]*len(v)),[])

    def test_ties_do_not_promote(self):
        a = dict(records=[dict(clean=1)],all=dict(contact=0,full=1,false_lock=0,
                                                 timing=dict(control_ms=[35.,52.])))
        r = compare(dict(current=a,temporal=a))
        self.assertFalse(r['checks']['clean'])
        self.assertTrue(r['checks']['latency'])
        self.assertFalse(compare(dict(current=a,temporal=a),51)['checks']['latency'])
