"""Phase 0 checks that do not need a worker or trained checkpoints."""
import json
from pathlib import Path
import random
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
import torch

from autonomous.benchmark import compare_frames, summarize
from autonomous.contracts import Request
from autonomous.controller import DecisionAudit, escape_direction
from body import Body
from control_replay import Recording
from curriculum import Escape
from eval_fovea import swim
from interceptor import Interceptor
from object_memory import Lead, LONG
from world import World


class RequestTests(unittest.TestCase):
    def test_axis_order_and_units(self):
        self.assertEqual(Request.from_world(torch.tensor([.25, -.5])).pilot_command(),
                         [1.6, 0., .25, -.5])
        turn = Request.from_world(torch.tensor([.25, -.5, -1.]))
        self.assertEqual(turn.pilot_command(), [-1., 0., .25, -.5])
        self.assertEqual(turn, Request.from_escape((-1., .25, -.5)))

    def test_glide_is_not_active_braking(self):
        # Even at identical predicted speed the tail commands must differ.
        brake = Request.from_world(torch.zeros(4))
        coast = Request.from_world(torch.tensor([0., 0., 0., 1.]))
        self.assertEqual(brake.pilot_command(), coast.pilot_command())
        self.assertFalse(brake.glide)
        self.assertTrue(coast.glide)

    def test_direction_is_available_without_teacher_scores(self):
        for sign in (-1, 1):
            sensors = np.zeros(15)
            sensors[7] = sign * .1
            escape = Escape()
            # Simulate a stalled tail at full thrust until the reflex fires.
            pilot = SimpleNamespace(velocity=[0.], gravity=torch.zeros(3))
            sensors[11] = 1.
            for _ in range(22):
                override = escape.step(sensors, pilot, escape_direction(sensors))
            self.assertEqual(override, (-1., 0., 0.))
            escape.remaining = 12
            self.assertEqual(escape.step(sensors, pilot, False), (0., .32, sign * .75))


class IsolationTests(unittest.TestCase):
    def test_measuring_a_track_does_not_choose_an_aim_point(self):
        target = Interceptor((None, 'pursuit', None, None, None, 'legacy'))
        odometry = SimpleNamespace(tick=1, x=np.zeros(3), R=np.eye(3))
        target.track.update(.05, [7., 0., 0.], [.08, .04, .04])
        # Pretend the detector saw no new pixels on this exposure. The
        # previous measurement can still support a teacher decision.
        with patch.object(target, 'measure'):
            target.observe(odometry, None, 0.)
        self.assertIsNone(target.goal)
        self.assertIsNone(target.cost)
        target.guide(odometry, 0.)
        self.assertIsNotNone(target.goal)

    @torch.inference_mode()
    def test_shadow_cannot_write_teacher_weights_inputs_or_random_streams(self):
        world = World().eval()
        world.eye_encoder = torch.nn.Linear(4, 48, bias=False)
        sensors = torch.zeros(26)
        embedding = torch.ones(1, 48)
        weights = {key: value.clone() for key, value in world.state_dict().items()}
        random_before = random.getstate(), np.random.get_state(), torch.get_rng_state()
        audit = DecisionAudit('shadow', world)
        audit.begin()
        audit.observe(None, sensors, embedding)
        first = audit.proposed
        self.assertIsNotNone(first)
        # A teacher can change its target estimate without leaking that
        # choice into the probe. The first 19 observation fields stay fixed.
        sensors[19:] = 1.
        audit.begin()
        audit.observe(None, sensors, embedding)
        self.assertEqual(first, audit.proposed)
        audit.probe.world.outputs.weight.zero_()
        for key, value in world.state_dict().items():
            self.assertTrue(torch.equal(value, weights[key]), key)
        self.assertTrue(torch.all(embedding == 1.))
        self.assertTrue(torch.all(sensors[:19] == 0.))
        self.assertEqual(random_before[0], random.getstate())
        np.testing.assert_equal(random_before[1], np.random.get_state())
        self.assertTrue(torch.equal(random_before[2], torch.get_rng_state()))

    def test_in_place_refinement_and_reset(self):
        audit = DecisionAudit('teacher', None)
        target = SimpleNamespace(goal=np.ones(3), cost=None)
        passage = SimpleNamespace(crossing=None)
        audit.begin()
        audit.guidance('tracker', target, passage)
        target.goal[0] += .1
        target.cost = [1., 0.]
        audit.guidance('planner', target, passage)
        audit.guidance('no change', target, passage)
        old = audit.owners
        audit.begin()
        self.assertEqual(old['goal'], 'planner')
        self.assertEqual(old['timing'], 'planner')
        self.assertIsNone(audit.owners['goal'])
        self.assertIsNone(audit.owners['timing'])

    def test_student_swim_never_calls_teacher_or_previews_a_route(self):
        # Synthetic frames drive the real swim loop, including the pilot.
        # A second swim on the same inputs detects state carried across reset.
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            body = root / 'body.pt'
            torch.save(dict(model=Body().state_dict()), body)
            world = World().eval()
            world.lead, world.horizon = Lead(), LONG
            config = dict(body=body, joint_drive=True, _touch=True,
                          _experiment=dict(controller='student', ticks=3, replay=True,
                                           policy=None, planning=False))
            trace = root / 'input.json'
            sensors = [0.] * 15
            sensors[4] = 9.81
            rows = [dict(ack=2*i+2, pose=[0., 0.], sensors=sensors,
                         distance=7., contacts_after=0) for i in range(3)]
            trace.write_text(json.dumps(dict(diagnostic=rows)))
            np.save(trace.with_suffix('.npy'), np.zeros((3, 2, 256, 256), np.uint8))
            env = Recording(trace)
            with (patch('eval_fovea._teacher_request', side_effect=AssertionError),
                  patch('school.Fish.look', side_effect=AssertionError),
                  patch('school.Fish.route', side_effect=AssertionError)):
                for name in ('a', 'b'):
                    result = swim(env, config, None, world, 42, root / (name + '.json'))
                    self.assertEqual(result['override_ticks'], 0)
            a, b = [json.loads((root / (name + '.json')).read_text())['diagnostic']
                    for name in ('a', 'b')]
            self.assertEqual(compare_frames(a, b)['changed_ticks'], 0)
            for row in a:
                self.assertIsNone(row['route'])
                self.assertIsNone(row['choice'])
                self.assertEqual(row['decision']['owners']['heading'], 'WorldProbe')
                self.assertEqual(row['decision']['owners']['escape_direction'], 'gyro')


class AuditTests(unittest.TestCase):
    def test_gaze_and_forced_request_are_checked_even_if_motors_match(self):
        row = dict(ack=2, command=[0., 0.], speed=-1., glide=False, escape=True,
                   action=[-.55, 0., 0., 0.], fin=0.,
                   decision=dict(before_escape={}, applied={}, gaze_deg=[0., 0.],
                                 escape_phase=1, owners={}))
        changed = dict(row, decision=dict(row['decision'], gaze_deg=[1., 0.], before_escape={'glide': True}))
        result = compare_frames([row, row], [row, changed])
        self.assertEqual(result['changed_ticks'], 1)
        self.assertEqual(result['first_difference']['tick'], 1)
        self.assertEqual(result['first_difference']['fields'], ['before_escape', 'gaze_deg'])
        with self.assertRaises(ValueError):
            compare_frames([row], [])

    def test_only_pre_touch_assistance_affects_success(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            rows = [dict(escape=False, control_ms=15., cycle_ms=20., decision={'probe_ms': 0.}),
                    dict(escape=True, control_ms=100., cycle_ms=120., decision={'probe_ms': 0.})]
            (root / '1-B.json').write_text(json.dumps(dict(diagnostic=rows)))
            (root / 'swims.jsonl').write_text(json.dumps(dict(seed=1, arm='B', elapsed_s=.15)))
            trial = dict(seed=1, arm='B', marked=1, touched=1, first_s=.05)
            result = summarize(root, [trial], live=True)['B']
            self.assertEqual(result['unassisted_successes'], 1)
            self.assertEqual(result['control']['p95_ms'], 15.)
            self.assertEqual(result['full_cycle']['ticks'], 2)
            trial['first_s'] = .1
            self.assertEqual(summarize(root, [trial], live=True)['B']['unassisted_successes'], 0)
