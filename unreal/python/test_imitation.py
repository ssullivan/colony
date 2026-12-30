"""Phase 1 uses synthetic episodes here. No Unreal worker or weights are required."""
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import torch

from autonomous.capture import encode_observation
from autonomous.contracts import Request
from autonomous.imitation import batch, change_mask, confusion, losses, metrics
from autonomous.policy import Student, Swimmer, INPUTS, WIDTH, bounded, inputs, load_student
from autonomous.sequences import audit_run, episode, exclusions, history, partition
from world import World


class SequenceTests(unittest.TestCase):
    def test_siblings_stay_together_and_reserved_seeds_are_rejected(self):
        base = 12345
        siblings = [base, base + (61 << 22), base ^ 64]
        seeds = siblings + [38153, 49100]
        split = partition(seeds, set(), 42)
        self.assertEqual(len({split[s] for s in siblings}), 1)
        self.assertEqual(set(split.values()), {'train', 'dev', 'test'})
        self.assertEqual(split, partition(list(reversed(seeds)), set(), 42))
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root/'decision-1.json').write_text(json.dumps(dict(parts=dict(validate=[[base]]))))
            blocked = exclusions(root, set())
            with self.assertRaises(ValueError):
                partition(seeds[2:], blocked, 42)
        with self.assertRaises(ValueError):
            partition(seeds + [base], set(), 42)

    def test_legacy_recording_is_rejected_before_training(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root/'experiment.json').write_text(json.dumps(dict(controller='teacher')))
            with self.assertRaisesRegex(ValueError, 'Legacy'):
                audit_run(root)

    def test_terminal_response_and_reversal_alignment(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            path = root / '1-B.json'
            turn = Request(.1, .2, -.9).record()
            stop = Request(0., 0., 0.).record()
            rows = [dict(ack=2, pose=[0., 0.], sensors=[0.] * 15, action=[-.3, 0., 0., 0.],
                         fin=.2, prediction={}, escape=False,
                         decision=dict(before_escape=turn, applied=turn, escape_phase=0)),
                    dict(ack=4, pose=[0., 0.], sensors=[.1] * 15, action=[0.] * 4,
                         fin=0., prediction={}, escape=True,
                         decision=dict(before_escape=turn, applied=stop, escape_phase=2))]
            path.write_text(json.dumps(dict(seed=1, diagnostic=rows)))
            np.save(path.with_suffix('.npy'), np.zeros((2, 2, 256, 256), np.uint8))
            np.savez(path.with_suffix('.lesson.npz'), encoded=np.zeros((2, 64), np.float32),
                     poses=np.zeros((2, 4), np.float32), seconds=[.1, .15, .2],
                     preview=np.zeros((2, 24, 2)), has_preview=[True, False],
                     final_eyes=np.zeros((2, 256, 256), np.uint8), final_sensors=[.9]*15,
                     final_pose=[0., 0.], final_ack=6)
            trial = dict(seed=1, arm='B', touched=True, first_s=.1, marked=1, path='spin0', shape=0)
            data = episode(root, trial, 335)
            self.assertTrue(torch.all(data['x'][0, -9:] == 0))
            self.assertAlmostEqual(float(data['x'][1, -7]), -.9)
            self.assertAlmostEqual(float(data['x'][1, -1]), .2)
            self.assertEqual(data['imitate'].tolist(), [True, False])
            self.assertAlmostEqual(float(data['actuator_after'][1, 0]), .9)
            self.assertEqual(data['reward'].tolist(), [0., 1.])
            torch.testing.assert_close(data['x'][:, 83], torch.tensor([16.75, 16.7]))
            rows[1]['ack'] = 8
            path.write_text(json.dumps(dict(seed=1, diagnostic=rows)))
            with self.assertRaisesRegex(ValueError, 'clock'):
                episode(root, trial, 335)


class LearningTests(unittest.TestCase):
    @torch.inference_mode()
    def test_future_pixels_and_actions_do_not_change_earlier_predictions(self):
        world = World().eval()
        policy = Student(16).eval()
        sensors = torch.randn(6, 26)
        frames = torch.randn(6, 4, 32, 32)
        actions = torch.randn(6, 4)
        sent = torch.randn(6, 5)

        def predict():
            z = torch.stack([encode_observation(world, eye, s, None) for eye, s in zip(frames, sensors)])
            x = inputs(z, sensors[:, :15], sensors[:, 15:19],
                       torch.ones(6, 1), history(actions, sent))
            return policy(x[None])[:3]

        before = predict()
        frames[3:].zero_()
        sensors[3:].zero_()
        sensors[:, 19:] = 100.  # Even the teacher's current target is forbidden.
        actions[2:] = 50.
        sent[2:] = -20.
        after = predict()
        for a, b in zip(before, after):
            self.assertTrue(torch.equal(a[:, :3], b[:, :3]))
        self.assertFalse(torch.equal(before[0][:, 3:], after[0][:, 3:]))

    @torch.inference_mode()
    def test_live_requests_match_batched_predictions_and_reset(self):
        net = Student(16).eval()
        z, sensors = torch.randn(4, 64), torch.randn(4, 19)
        applied = Request(.1, -.2, .8, True)
        executed = torch.tensor([[.1, -.2, .8, 1.]] * 4)
        motors = torch.rand(4, 5)
        x = inputs(z, sensors[:, :15], sensors[:, 15:19], torch.arange(4, 0, -1)[:, None] * .05,
                   history(executed, motors))
        movement, glide, value, _ = net(x[None])
        for _ in range(2):
            fish = Swimmer(net, 4)
            for i in range(4):
                request = fish.request(z[i], sensors[i])
                np.testing.assert_allclose([request.pitch_rad_s, request.yaw_rad_s, request.speed_mps],
                                           bounded(movement[0, i]).numpy(), atol=1e-6)
                self.assertEqual(request.glide, bool(glide[0, i] >= 0))
                self.assertAlmostEqual(fish.success, float(value[0, i].sigmoid()), places=6)
                fish.sent(applied, motors[i, :4].numpy(), float(motors[i, 4]))

    def test_padding_and_emergencies_are_never_imitated(self):
        def lesson(n):
            return dict(x=torch.zeros(n, WIDTH), target=torch.zeros(n, 4),
                        imitate=torch.arange(n) == 0, reward=(torch.arange(n) == n-1).float())
        data = batch([lesson(1), lesson(3)])
        movement = torch.randn(2, 3, 3, requires_grad=True)
        glide = torch.randn(2, 3, requires_grad=True)
        value = torch.randn(2, 3, requires_grad=True)
        actor, critic = losses((movement, glide, value, None), data, torch.tensor(1.))
        (actor + critic).backward()
        self.assertTrue(torch.all(movement.grad[:, 1:] == 0))
        self.assertTrue(torch.all(glide.grad[:, 1:] == 0))
        self.assertTrue(torch.all(value.grad[0, 1:] == 0))
        self.assertTrue(torch.all(value.grad[1, 1:] != 0))
        self.assertEqual(data['returns'].tolist(), [[1, 0, 0], [1, 1, 1]])

    def test_change_metric_distinguishes_brake_and_glide(self):
        data = dict(x=torch.zeros(1, 3, WIDTH), imitate=torch.ones(1, 3, dtype=torch.bool),
                    target=torch.zeros(1, 3, 4))
        data['target'][0, 2, 3] = 1.
        repeated = torch.zeros_like(data['target'])
        self.assertEqual(change_mask(data).tolist(), [[False, False, True]])
        self.assertEqual(confusion(repeated, data)[2][0], 1)
        self.assertEqual(metrics(repeated, data)['changes']['glide_error'], 1.)

    def test_load_rejects_wrong_world_and_preserves_random_stream(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'weights.pt'
            torch.save(dict(schema=1, inputs=INPUTS, architecture=dict(hidden=8),
                            world='parent', vision={}, weights=Student(8).state_dict()), path)
            with self.assertRaises(ValueError):
                load_student(path, 'other', {})
            rng = torch.get_rng_state()
            loaded = load_student(path, 'parent', {})
            self.assertTrue(torch.equal(rng, torch.get_rng_state()))
            self.assertFalse(loaded.training)
