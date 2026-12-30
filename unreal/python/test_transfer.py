"""Decision ownership, physical alignment and short forecasts without Unreal."""
import unittest
from unittest.mock import Mock, patch

import numpy as np
import torch

from autonomous.contracts import Request
from autonomous.controller import DecisionAudit
from autonomous.corrections import check_transfer
from autonomous.dynamics import examples, unroll
from autonomous.evaluate import DriveIntervention, paired_interval
from autonomous.foresight import Forecast, Lookahead, expected_return, imagine
from autonomous.gaze import Gaze
from autonomous.live import schedule, score
from autonomous.policy import Student, WIDTH, bounded
from autonomous.reinforce import advantages, objective, sample_action, update
from autonomous.runtime import Body, Independent
from autonomous.sequences import family
from world import World


class Ownership(unittest.TestCase):
    def test_absolute_steering_does_not_integrate_a_previous_error(self):
        belief = torch.zeros(1, 8)
        last = torch.tensor([[.25, -.75, 1., 0.]])
        for absolute in (True, False):
            student = Student(hidden=8, absolute_steering=absolute)
            move = student.decode(belief, last)[0]
            neutral = student.decode(belief, torch.zeros_like(last))[0]
            expected = torch.zeros_like(last[:, :2]) if absolute else last[:, :2]
            torch.testing.assert_close((move - neutral)[:, :2], expected)

    def test_each_transfer_has_one_owner(self):
        student = Request(.2, .3, 0., True)
        teacher = Request(-.1, -.2, 1.6)
        for stage, expected in [('drive', Request(-.1, -.2, 0., True)), ('corrections', student)]:
            audit = DecisionAudit('student', None, network=Student(8), transfer=stage)
            audit.begin()
            audit.proposed = student
            self.assertEqual(audit.select(teacher), expected)
            self.assertEqual(audit.teacher_calls, 1)
            row = dict(decision=dict(before_escape=expected.record(), probe=student.record(),
                                     teacher=teacher.record()))
            check_transfer([row], stage)
            row['decision']['before_escape']['glide'] = False
            with self.assertRaisesRegex(ValueError, 'changed'):
                check_transfer([row], stage)

    def test_independent_actor_changes_pilot_without_planner(self):
        body = Body.__new__(Body)
        pilot = body.pilot = Mock()
        pilot.command.side_effect = lambda s, cmd, *, glide: [0. if glide else cmd[0], *cmd[1:]]
        body.reset = Mock()
        body.escape = Mock()
        body.escape.step.return_value = None
        body.escape.guard.side_effect = lambda action: action
        body.course = Mock()
        body.course.step.return_value = .2
        student = Student(hidden=8)
        for p in student.parameters():
            p.data.zero_()
        world = Mock()
        world.encode.return_value = torch.zeros(1, 64)
        observation = (np.zeros((2, 256, 256), np.uint8), np.zeros(15, np.float32), (0., 0.))
        with (patch('world.plan', side_effect=AssertionError),
              patch('eval_fovea._teacher_request', side_effect=AssertionError),
              patch('school.Fish.look', side_effect=AssertionError),
              patch('school.Fish.route', side_effect=AssertionError),
              patch('school.Fish._guide_interception', side_effect=AssertionError)):
            fish = Independent(world, student, body, 335, True)
            first = fish.step(*observation)
            student.actor[-1].bias.data[3] = -1.
            second = fish.step(*observation)
        self.assertEqual(first['executed'][4], 0.)
        self.assertAlmostEqual(float(second['executed'][4]), .8)
        self.assertTrue(torch.equal(first['executed'], second['x'][-9:]))
        self.assertEqual(world.encode.call_count, 2)
        self.assertEqual(world.encode.call_args.args[1].shape, (1, 19))
        self.assertEqual(len(pilot.command.call_args.args), 2)

    def test_matched_intervention_changes_only_glide_at_split(self):
        a, b = DriveIntervention(False), DriveIntervention(True)
        for i in range(70):
            args = (None, None, torch.ones(3), torch.tensor(-1.))
            x, y = a(*args)[0], b(*args)[0]
            if 60 <= i < 68:
                self.assertEqual(x.speed_mps, 0.)
                self.assertEqual(x.pilot_command(), y.pilot_command())
                self.assertNotEqual(x.glide, y.glide)
            else:
                self.assertEqual(x, y)

    def test_families_are_distinct_and_seeds_reproducible(self):
        tasks = schedule(201, ['fixed', 'moving'], repeats=5)
        self.assertEqual(tasks, schedule(201, ['fixed', 'moving'], repeats=5))
        self.assertEqual(len(tasks), len({family(t['seed']) for t in tasks}))
        self.assertIsNone(paired_interval([1, 1], [4, 4]))
        self.assertEqual(paired_interval([1, 1], [4, 5]), [1., 1.])


class RealUpdates(unittest.TestCase):
    def test_only_first_physical_contact_can_earn_reward(self):
        log = 'MULTI_PATH 7 spin0\nMULTI_LAYOUT 7 0 0 0 0'
        task = dict(seed=7, mode='spin0', shape=0, painted=True)
        episode = dict(task=task, settings=[], ack=torch.tensor([2, 4]))
        mark = np.array([1., 42.5, 0., 0., 1., 0., 0.])
        state = {4: np.array([1., 0., 0., np.pi/7])}
        with (patch('autonomous.live.verify', return_value=log),
              patch('autonomous.live.events', return_value=(state, {4: mark}, {}, {})),
              patch('autonomous.live.impact_log', return_value={}) as impacts,
              patch('autonomous.live.first_touches', return_value={4: 42.5}) as touches):
            score(None, [episode])
            self.assertEqual(episode['reward'].tolist(), [0., 1.])
            impacts.return_value = {4: [(1, 'obstacle')]}
            score(None, [episode])
            self.assertEqual(episode['terminal'], 'obstacle')
            self.assertEqual(episode['reward'].sum(), 0.)
            touches.return_value = {2: 42.5, 4: 42.5}
            with self.assertRaisesRegex(ValueError, 'first physical contact'):
                score(None, [episode])

    def test_patient_hit_and_artificial_cutoff(self):
        reward = torch.tensor([0., 0., 1.])
        value = torch.tensor([.2, .3, .8])
        a, returns = advantages(reward, value, decay=1.)
        torch.testing.assert_close(returns, torch.ones(3))
        torch.testing.assert_close(a, 1 - value)
        _, prefix = advantages(reward[:2], value[:2], cutoff_value=.8)
        torch.testing.assert_close(prefix, torch.full((2,), .8))
        _, timeout = advantages(reward[:2], value[:2])
        torch.testing.assert_close(timeout, torch.zeros(2))

    def test_on_policy_log_probability_and_forced_mask(self):
        net = Student(hidden=8)
        x = torch.randn(4, WIDTH)
        with torch.no_grad():
            move, glide, value, _ = net(x[None])
            draws = [sample_action(None, None, m, g) for m, g in zip(move[0], glide[0])]
        episode = dict(x=x, reward=torch.zeros(4), value=value[0].sigmoid(),
                       sample=torch.stack([s for _, s in draws]), forced=torch.ones(4, dtype=torch.bool),
                       policy='original')
        actor, critic = objective(net, episode, check=True)
        self.assertEqual(float(actor.detach()), 0.)
        self.assertGreater(float(critic.detach()), 0.)
        with self.assertRaisesRegex(ValueError, 'fresh'):
            update(net, None, [episode], 'other')
        episode['sample'][0, -1] += .5
        with self.assertRaises(AssertionError):
            objective(net, episode, check=True)


class ModelPredictions(unittest.TestCase):
    def test_legacy_world_gradient_and_inference_parity(self):
        world = World()
        for width in (2, 3):
            for inference in (False, True):
                with torch.inference_mode(inference):
                    start = torch.randn(3, 64, requires_grad=True)
                    actions = torch.randn(3, 4, width, requires_grad=True)
                    h = start
                    states = []
                    for action in actions.unbind(1):
                        if width == 3:
                            h = h + world.drive(action[:, 2:] - 1.6)
                        h = world.cell(action[:, :2] / 2, h)
                        states.append(h)
                    reference = torch.stack([world.outputs(s) for s in states], 1)
                    actual = world.imagine(start, actions)
                    torch.testing.assert_close(actual, reference)
                    torch.testing.assert_close(world.rollout_states(start, actions), torch.stack(states, 1))
                    if not inference:
                        inputs = start, actions, world.cell.weight_hh, world.outputs.weight
                        torch.testing.assert_close(torch.autograd.grad(actual.sum(), inputs),
                                                   torch.autograd.grad(reference.sum(), inputs))

    def test_glide_and_response_conditioning_start_neutral(self):
        world, forecast = World(), Forecast(8)
        state = torch.randn(2, 64), torch.randn(2, 8), torch.randn(2, 4)
        action = torch.zeros(2, 4)
        reference = world.rollout_states(state[0], action[:, None, :3])[:, 0]
        after, _ = forecast.step(world, state, action)
        torch.testing.assert_close(after[0], reference)
        with torch.no_grad():
            forecast.residual.weight[:, 0] = .5
        action[0, 3] = 1
        changed, _ = forecast.step(world, state, action)
        self.assertFalse(torch.equal(after[0][0], changed[0][0]))
        torch.testing.assert_close(changed[0][1], reference[1])

    def test_terminal_sample_cannot_use_next_swim(self):
        student = Student(hidden=8)
        def swim(n):
            return dict(task=dict(shape=0, water=[1, 0]), x=torch.randn(n, WIDTH),
                        applied=torch.randn(n, 4), actuator_after=torch.randn(n, 4),
                        visible=torch.ones(n, dtype=torch.bool), terminal='timeout')
        data = examples(student, [swim(1), swim(2)])
        self.assertFalse(data['belief'].requires_grad)
        outputs = list(unroll(World(), Forecast(8), data, torch.tensor([0]), 4))
        self.assertEqual([int(o[0]) for o in outputs], [0] * 4)
        self.assertEqual([bool(o[1]) for o in outputs], [True, False, False, False])

    def test_survival_stops_double_credit_and_preserves_gradients(self):
        end = torch.tensor([[0., 1., 0., 0., 0.], [0., 0., 1., 0., 0.]])
        torch.testing.assert_close(expected_return([end, end], torch.ones(2)), torch.tensor([1., 0.]))
        world = World().requires_grad_(False)
        net = Student(hidden=8).requires_grad_(False)
        net.actor.requires_grad_(True)
        heads = Forecast(8).requires_grad_(False)
        row, belief = torch.randn(3, WIDTH), torch.randn(3, 8)
        values, plans = imagine(world, heads, net, row, belief, 4)
        self.assertEqual(plans.shape, (3, 4, 4))
        torch.testing.assert_close(plans[..., :3], bounded(plans[..., :3]))
        values.mean().backward()
        self.assertGreater(net.actor[-1].weight.grad.abs().sum(), 0.)
        self.assertIsNone(net.critic[-1].weight.grad)
        with torch.inference_mode():
            search = Lookahead(world, net, heads, 4)
            for _ in range(2):
                search(row[0], belief[0], None, None)
                self.assertEqual(search.tail.shape, (3, 4))
            gaze = Gaze(8)
            self.assertTrue((gaze(belief).abs() <= gaze.degrees).all())
