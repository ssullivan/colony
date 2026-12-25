# Colony swimming for PyTorch

The package runs batched strokes and sensory updates in PyTorch. From the Colony checkout use `python -m pip install -e ./python` or put the checkout's `python` directory on PYTHONPATH in an existing PyTorch environment.

```python
import torch
from colony_physics import initial, step, water

pose = torch.tensor([[430., 250., 50., 0.]])  # x, y, depth, heading in radians
fish = initial(pose)
skin = water.sample(fish, 0)
for t in range(32):
    cues = water.channels(fish, skin)  # feed to the policy
    motors = pose.new_tensor([[0.1, 0.6, -0.2, 0.0]])  # turn, thrust, dive, bank
    flow = water.current(fish.x, fish.y, fish.z, t)
    fish = step(fish, motors, flow=flow)
    skin = water.sample(fish, t+1, skin)
```

Use floating point tensors on one device. The last axis holds three or four post-reflex commands in [-1, 1]. Positive dive goes deeper. Negative thrust reverses. Omit bank for a three-output policy. Supply pitch_genes or a pitch_command to override the default pitch response. Keep state and skin between steps and reset both for a new animal. Detach recurrent tensors at truncated training boundaries.

The nine channels in order are forward, sideways and downward water slip, pressure, pressure change, warmth, thermal change, brightness and contrast. The state also contains ground truth for the simulator. Keep positions and ground truth out of the student observation. Apply `water.sight` to change visual detection range too.

The default stroke uses still water in a periodic 960 × 720 basin. The caller supplies currents, kelp, ballast, stride, traits and any rock or arch geometry. See [the parity check](check_physics.py) for a full call. The helper for currents takes optional external forcing. Supply local sunlight and transmission to reproduce a particular sea. Colony's food web, metabolism, tide schedule, migration, obstacle memories and brain run separately. Discrete contact decisions, rounded senses and wrapping can interrupt gradients.

## Using Claude's fish exam

Keep the exam's python directory on the import path alongside Colony's. In the training entry point use `from colony_physics.exam import Tank` in place of `from sim import Tank`. The adapter subclasses the exam's own maze, preserving its floor layout, whiskers and teacher. It resolves the maze's round stones separately. The original three-action step works. A fourth bank tensor is optional. Set `tank.flow` to a [batch, 3] velocity before each step to train in currents. It resets to zero on put. To use the nine new inputs, append `tank.senses()` to the student observations and adjust its input width. Existing checkpoints retain their original input width unless explicitly changed.

Run these from Colony's root with Node and PyTorch available.

```sh
python python/check_physics.py
python python/check_exam.py /home/ssullivan/fish-exam/python
```

The first test compares independent rollouts with the JavaScript engine and checks gradients and a parameter update. The second substitutes the adapter in memory for a short teacher and student test. It leaves the exam source and saved models alone. The compatibility run used CPU. GPU behavior remains unverified.
