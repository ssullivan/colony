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

## Optional visual calibration · v67 and v68

Use `from colony_physics import optic` for the same forward thrust adaptation as the browser. Keep a separate eye per fish. Start with `eye = optic.initial(state.x, split=True)` for the v68 Combined learner. Omitting `split` preserves the v67 visual learner. For each stroke, take the pre-movement landmark view, apply the correction to the request, move, then update with the command actually sent to the body.

```python
from colony_physics import optic

def swim(state, eye, view, motors, local_flow):
    thrust = optic.command(eye, motors[:, 1])
    applied = torch.cat((motors[:, :1], thrust[:, None], motors[:, 2:]), dim=1)
    state = step(state, applied, flow=local_flow)
    eye = optic.advance(eye, view, state, thrust)
    return state, eye
```

The caller supplies **visible landmarks** in a [batch, N, 3] floating point tensor, nearest first. Pass at least three slots. Each row holds a repeated shape category, forward distance and rightward distance in the fish frame. Pad missing slots with category −1. In Colony, distance rounds to steps of 4, 8, 12 or more units as range increases. Use `eye.motion` for estimated forward, rightward and downward travel. There is no position input to the visual learner.

Skip the motor correction during escape, breathing emergencies and sleep. Pass the actual thrust to `advance`. Use its `learn=False` for frozen feedback or `reset=True` during sleep and obstacle contacts. Both accept per-fish masks. The estimates are updated without autograd. The thrust command still passes gradients through unsaturated movements. The existing maze adapter keeps its original input and action contract. Using visual calibration in that maze requires the caller to supply landmark observations.

For v68, the motor estimate uses water moving over the body. Landmark displacement relative to that estimate gives local drift. Read `optic.predict(eye, thrust)` as steady forward travel only where `eye.samples >= 4`. On a change of basin use `eye = optic.cross(eye, crossed)` with a boolean mask of shape [batch]. This clears local drift and drops the in-progress comparison on those rows while retaining the motor calibration. For a newborn reset the whole eye. Neither the maze adapter nor the motion equations need to change to use the new calibration.

Run `python python/check_optic.py` from Colony's root. This compares the browser and PyTorch motor command, estimated travel, number of lessons and learned rates over 192 steps on eight synthetic sensory streams for both modes, including a partial basin crossing. It includes missing views, collisions, turns, reverse strokes, ambiguous matches and frozen updates.

## v70 · Wider reefs and skin contact

The original calls keep a width of 960. Pass the same width to motion, water and touch. To use the new five-basin geometry, run this from the repository root.

```sh
COLONY_WIDTH=1440 node export-reef.cjs delta > /tmp/reef.json
```

Use `node export-reef.cjs --stdin < saved-sea.json` with a serialized Combined world for the exact walls of that sea. This exports static geometry. Tides, swimming neighbors, canopy density and changing water chemistry are runtime inputs.

```python
import json
import torch
from colony_physics import initial, step, water, touch

with open("/tmp/reef.json") as source:
    sea = json.load(source)
basin = sea["basins"][1]
pose = torch.tensor([[[8., 380., 40., 0.], [1438., 381., 42., 0.]]])
s = initial(pose)
env = dict(width=sea["width"], forms=pose.new_tensor(basin["forms"]),
           arches=pose.new_tensor(basin["arches"]))
terrain = dict(**env, rocks=pose.new_tensor(sea["rocks"]))
pads, raw, skin = touch.initial(s), None, None
for t in range(32):
    s, pads = touch.prepare(s, pads, raw=raw, **terrain)
    skin = water.sample(s, t, skin, forms=env["forms"], width=env["width"])
    cues = torch.cat((water.channels(s, skin), pads.signal), -1)
    motors = torch.zeros_like(pose)  # replace with policy(cues)
    flow = water.current(s.x, s.y, s.z, t, springs=basin["springs"], **env)
    s, residual = step(s, motors, flow=flow, return_impact=True, **terrain)
    raw = touch.impact(s, residual)
```

Keep fish together on the last state axis, with independent schools in preceding dimensions. Pair contacts cost O(fish²) per school. Use the same ballast in prepare and step, and supply stable IDs for coincident fish. Pass any additional contact, such as an anemone brush, through `torch.maximum(raw, touch.press(s, direction, load))`. Direction points toward the contact in world coordinates. The 14 channels are snout, tail, then left, right, back and belly for each of head, trunk and rear. This exposes the raw sensory interface for training. Colony projects the signals through 42 inherited weights before its deep brain. Quantization and contact decisions can interrupt gradients.

Run `python python/check_touch.py` for the JS comparison at both widths and `python python/check_physics.py` for the earlier motion and gradient checks.

## v71 · Reef contact and learned approach

With relief enabled, the second result from `step(..., return_impact=True)` uses the lost velocity for impacts with a measurable impulse. A pure displacement correction still uses the unresolved displacement. Pass the result to `touch.impact` as before.

The `grazing` module implements the batched motor calibration and two environment helpers for a single-patch lane. Start with `memory = grazing.initial(s.x)`. During close approach, `grazing.command(memory)` gives the head-on drive. After the stroke update with `grazing.update(memory, applied_thrust, raw[..., 0], snout_pain_change, eligible=mask)`. The mask should allow learning only on awake grazing approaches with a fresh contact, previous snout signal below 0.08 and local learning enabled. Keep the effort trace moving on other strokes. Keep the learned gain between swims and clear it for new offspring.

Run `python python/check_grazing.py` to replay 32 approaches. The test takes post-controller motor commands from the JS lane and independently computes motion, touch, first-impact pain, food collection, scattering and calibration. The isolated helper assumes clean initial skin and a single reef face. The full food web, eligibility decisions, visual search and competing swimmers remain the environment’s responsibility.

## v72 · Learning before first contact

Use one row per fish. Start each newborn with fresh memory. The example assumes an unobstructed, awake swimmer in an empty lane. In a live world, also exclude grazing, rest, sleep, carrying and touch above 0.08 from the clear mask. Pass the signed thrust after motor limits and the filtered forward sensation after the stroke. The fit has no access to motor traits.

```python
from colony_physics import practice

memory = practice.initial(fish.x)
for t in range(40):
    fish = step(fish, motors)
    clear = (fish.side.abs() < .4) & (fish.down.abs() < .4)
    memory = practice.stroke(memory, motors[..., 1], fish.forward, clear)
request = practice.command(memory)
```

The request applies near a reef. Use it to seed the v71 contact predictor with gain `0.255 / request` until its first valid contact lesson. Keep the effort trace running. At the first lesson switch to the updated contact gain and stop fitting the swimming response. Freeze the entire state for evaluation. Run `python python/check_practice.py` to compare 40 strokes for each of eight fish against the browser equations. The check uses the actual motor and pitch commands and integrates water motion independently.

## v73 · Drift from pressure and visual motion

Use `from colony_physics import closing`. Initialize with `track = closing.initial(fish.x)` and keep one row per fish. Before movement, pass the rounded distance and vertical offset in units of four, the bearing rounded to 1/16 radian, and the previous stroke's filtered forward sensation.

```python
track = closing.track(track, distance, bearing, down, fish.forward, visible)
drive = closing.command(base, track)
```

Here `base` is the learned v72 final drive, and `visible` is a boolean tensor for a continuous, eligible grazing approach. Supply finite placeholders for missing views. Reset on collisions and crossings. Use the correction only within 28 units and apply the usual bearing, safety and actuator limits. The v71 contact model starts from `0.255 / base`. The visual history changes during a frozen evaluation.

`water.deflect(x, y, z, flow, forms)` bends an incident flow along the same reef surfaces as `water.current`. Use it once when supplying your own field. Run `python python/check_closing.py` to verify the estimate, drive, flow and position against 1,262 strokes from the JS lane.

## v74 · Remember a patch while turning

Use one memory per swimmer. The state holds a body-relative point, validity mask, age, attempted searches, consecutive misses and learned confidence. The example assumes batched vectors. Initialize once at birth.

```python
from colony_physics import reef_memory as reef

memory = reef.initial(fish.x)
memory, search, found, empty = reef.look(
    memory, view, visible, attending, sight, learn=True)
request = reef.orient(memory, fish.yaw)
motors = torch.where(search[..., None], request, motors)
fish = step(fish, motors)
flow = torch.stack((fish.forward, fish.side, fish.down), -1)
memory = reef.advance(memory, flow, fish.yaw, fish.pitch, fish.roll)
```

Pass the rounded view as range, bearing and vertical offset. Use finite zeros for an absent target. The boolean attending mask must exclude competing choices and escapes. The visible mask denotes an actual observation. Supply the visual range capped at 88. The orienting command has three channels for turn, thrust and dive. Apply the usual actuator limits and safety checks. Clear active positions with the reset mask on interruptions such as crossing into another basin. A frozen evaluation uses `learn=False` while continuing to update the position. Run `python python/check_reef_memory.py` for a stroke-by-stroke comparison of 32 turns with JavaScript.

## Route choices · v75

Use `from colony_physics import wayfinding` to compare a policy against the same route planner as the browser. `wayfinding.choose(model, goal, points, valid, mode="plan", burden=None)` takes batches of five motion estimates (turn gain, current yaw rate, speed gain, forward drift, rightward drift), a remembered two-dimensional goal and up to 25 perceived surface points. The goal and points are forward/right offsets. Mask finite padding with a boolean `valid` tensor. Supply observations from the exam. Passing all obstacle positions would give the planner hidden information.

The returned command contains turn and thrust. Inspect `endpoints`, `remaining`, `clearance`, `cost` and `selected` for the eleven alternatives. Optional `burden` gives a predicted sensation cost per alternative. Use zeros for the untrained crossing test. Modes include `short`, `direct`, `mirror` and `watch`. In watch mode, log the chosen command and keep your controller's stroke. For the reactive control use `wayfinding.gap(model, goal, points, valid)` instead. The training loop owns the senses, place memory, safety overrides and learning.

Run `python python/check_wayfinding.py` to compare batched calculations with JS at sampled points in eight physical swims.

## Surface memory and planning · v76

`from colony_physics import reef_map` provides a batch of independent local maps. Start with `state = reef_map.initial(pressure)`. Pass one pressure reading per swimmer. On a glimpse, call `state = reef_map.merge(state, points, seen, sight, pressure)` with up to 25 finite, padded forward/right samples per body and a boolean mask. Each point is the first surface return on a 9-degree ray, rounded to the center of a four-unit range bin. The sight limit is per swimmer. The experiment supplies the observations.

Call `plan = reef_map.choose(model, goal, state)` with the same five motion estimates as v75 and one forward/right goal per fish. Use `plan.command` for turn and thrust. The first `plan.length` entries of each path are valid. For the point-only control pass `solid=False`. The three alternative commands can be priced by passing a separate predicted `burden` per alternative.

After every stroke call `state = reef_map.advance(state, yaw, motion)` with yaw change and the measured forward/right displacement in the new frame. Clear the state at migration. Run `python python/check_reef_map.py` to compare 320 updates and decisions against recorded JavaScript swims.

## Learning when to look · v77

Use `from colony_physics import scout` alongside `reef_map`. Initialize each batch with `memory = scout.initial(pressure)`. A route step after merging the current observations is

```python
plan = reef_map.choose(model, goal, state)
command, memory = scout.step(memory, goal, state, sight, model[:, 1], plan, eligible)
```

Use the rounded yaw rate and a boolean eligibility vector. Supply finite placeholder inputs for inactive swimmers. Call once per stroke, marking interrupted routes ineligible so cooldown and interruption handling stay current. Apply the returned command only on eligible routes, preserving safety overrides. The caller supplies observations, including passing views, and advances the surface map after movement as in v76. Reset both memories on migration. Use `mode="roam"` for passive mapping, `mode="inspect"` for fixed inspections or the default `"scout"` to learn. Use `frozen=True` to disable estimate updates. Run `python python/check_scout.py` to check 450 commands and 18 final estimates against JavaScript.

## Tide school · v78

Use the shared [visibility schedules](../visibility-v78.json) with [these replay conventions](../VISIBILITY.md). Practice a batch of students with independent counts. During testing each call returns an updated state without modifying the graduate. Give each alternative a fresh state.

```python
import json
from pathlib import Path
import torch
from colony_physics import tide_school

data = json.loads(Path("visibility-v78.json").read_text())
courses = [data["training"], data["slowTraining"]]
lessons = torch.tensor([[r["sight"] for r in c] for c in courses], dtype=torch.float64)
graduate = tide_school.train(lessons)
for name in ("clearing", "clouding"):
    state = graduate
    water = data["test"][0][name]
    for radius in water["warmup"] + water["sight"]:
        sight = lessons.new_full((len(courses),), radius)
        forecast, pooled, state = tide_school.step(state, sight)
```

The two forecasts use the visibility trend and the current level alone, respectively. To use the first with v77, supply `memory._replace(value=forecast)` to `scout.step` with `frozen=True` so only the student updates the estimate. Pass an awake/eligible boolean vector to `tide_school.step` to interrupt a forecast stream. Supply finite inputs on inactive rows and ignore their predictions. Clear recent history on migration. A new fish uses `tide_school.initial(sight)`.

For spatial water, `opacity, transmission = tide_school.optics(x, y, z, tick, fields, width=1440)` accepts one row per bank with x, y, phase, period, speed and strength. Multiply the existing transmission by this factor before updating the light receptors and add opacity to the silt argument of `water.sight`. This field is separate from the standardized replay.

Run `python python/check_tide_school.py` from the repository root to compare 5,712 pairs of estimates and 256 water samples with JavaScript.

## Field School · v79

The [free-swimming archive](../field-v79.json.gz) includes disjoint training and testing seas. The [protocol](../FIELD-SCHOOL.md) explains each column, missing observations, controls and how to retrain. From the repository root with the package available, use

```python
import gzip
import json
from pathlib import Path
import torch
from colony_physics import field_school

params = json.loads(Path("field-weights.js").read_text().splitlines()[1].split("=", 1)[1])
model = field_school.load(params)
with gzip.open("field-v79.json.gz") as stream:
    example = json.load(stream)["test"][0]["traces"][0]["rows"]
x = torch.tensor([r[:4] for r in example], dtype=torch.float64)
with torch.no_grad():
    logits, hidden = model(x[None])
    probabilities = logits.sigmoid()
```

Input shape is batch × time × 4. The four columns use the archive's integer bins. The model normalizes them internally. Pass `hidden[:, -1].unsqueeze(0)` into the next call only for the same uninterrupted sequence. Use `field_school.load(params, recurrent=False)` for the separately trained memoryless network. For the personal-learning control, apply the 13 private offsets to the logit using the current hidden vector and a bias. Call `field_school.learn` after the outcome matures, using the **original** hidden state and prediction. See `python/check_field_school.py` for the full update order and parity check.

## Before Impact · v80

The [five-stroke forecast](../BEFORE-IMPACT.md) maps a batch of 51 observations plus five motor commands to a displacement and two risks. The network shares parameters across all six alternatives. To run the exported model from the repository root, use

```python
import gzip
import json
from pathlib import Path
import torch
from colony_physics import impact

params = json.loads(Path("impact-weights.js").read_text().splitlines()[1].split("=", 1)[1])
model = impact.load(params)
with gzip.open("impact-v80.json.gz") as stream:
    view = json.load(stream)["test"][0]["events"][0]
x = torch.tensor([view["x"] + cmd for cmd in view["cmd"]])
with torch.no_grad():
    forward, right, down, contact, pain = model.predict(x).unbind(-1)
```

Use `model(x)` during training for displacement divided by ten and untransformed logits. Input scaling happens inside the model. Run `python python/check_impact.py` to check the JavaScript forecasts, choices and input gradients. For the separate Compass visibility comparison use the [standard-library reader](shared_water.py) with the [frozen schedule](../VISIBILITY.md).

## The Moving Sea · v82

Export the open faces and initial driving current from a seeded basin with `node liquid-export.cjs sound 0 > /tmp/basin.json` in the Colony directory. Add `COLONY_WIDTH=1440` before the command for the wide geometry. The three components of the velocity grid share shape `[depth, row, column]`. Depth increases downwards.

This example swims in the exported field. It holds the background forcing fixed and omits body obstacles for a short, open-water stroke sequence.

```python
import json
import torch
from colony_physics import initial, step, liquid, optic

with open("/tmp/basin.json") as f:
    basin = json.load(f)
mask, ambient = [torch.tensor(basin[k], dtype=torch.float64).reshape(basin["shape"])
                 for k in ("mask", "ambient")]
v = liquid.advance(torch.zeros_like(mask), mask, ambient, initial=True)
fish = initial(v.new_tensor([[135., 300., 75., 0.], [110., 302., 77., 0.]]))
eye = optic.initial(fish.x, split=True)
view = v.new_full((2, 3, 3), -1.)  # no landmarks
cmd = v.new_tensor([[.02, .85, .1, 0.], [0., .2, 0., 0.]])
phase = torch.zeros_like(fish.x)
pending = []
for tick in range(1, 17):
    if (tick + basin["index"]) % liquid.PERIOD == 0:
        v = liquid.advance(v, mask, ambient, torch.cat(pending) if pending else None)
        pending.clear()
    flow = liquid.sample(v, torch.stack([fish.x, fish.y, fish.z], -1))
    fish, impulse = step(fish, cmd, flow=flow, width=30*v.size(-1), return_impulse=True)
    thrust, dive = cmd[:, 1], cmd[:, 2]
    eye = optic.advance(eye, view, fish, thrust, impulse=impulse, flow=flow)
    phase = phase + .09 + .37*thrust.abs()
    active = thrust.square() + dive.square() >= .01
    pending.append(liquid.wake(fish, thrust, dive, phase)[active])
```

All fish in one basin sample the same field before their kicks enter the next solve. Exclude resting animals and use each swimmer's own stroke phase. Pass the same flow used in movement to the eye. The impulse is the velocity removed by collision resolution. The eye uses its quantized direction and the renewed slip to estimate travel along the wall. Give the policy sensory channels and estimated motion. Keep positions, impulses and the fluid grid inside the simulator.

To mirror a running world, supply its changing ambient field, stroke phases, body geometry and actual post-reflex commands. The exported mask constrains water only. Use the existing rock, arch and relief arguments to constrain bodies. Re-export the mask after changing the reef. Run `python python/check_liquid.py` for comparison with JavaScript at both widths.

## Feeling Free · v81

[Feeling Free](../FEELING-FREE.md) learns to forecast fresh compression and pain on the next stroke. A private readout adjusts the compression estimate. In a training loop, keep a separate delta per fish and update it only for the move the animal actually made.

```python
import gzip
import json
from pathlib import Path
import torch
from colony_physics import release

params = json.loads(Path("release-weights.js").read_text().splitlines()[1].split("=", 1)[1])
model = release.load(params)
with gzip.open("release-v81.json.gz") as stream:
    e = json.load(stream)["test"][0]["events"][0]
x = torch.tensor([e["x"] + command for command in e["cmd"]])
delta = x.new_zeros(25)
with torch.no_grad():
    risks, features = model.predict(x, delta)
    # The original swimmer executed command 0 in this recording.
    delta = release.learn(delta, features[0], risks[0, 0], e["y"][0][0])
```

For batched animals with eight options use inputs of shape [fish, 8, 44] and pass `delta[:, None, :]` to predict. For the pooled control load `release-pooled.js` and apply `release.pool(x)`. Run `python python/check_release.py` to compare both forecasts and the sequence of personal decisions against JavaScript.

## Living Water · v96

Run `node reef-forms.cjs delta` in the repository root to export the five basins for a seed. Each basin's `forms` list includes the new arch shapes. Supply it as a floating-point tensor to motion and water with width 1440. Leave `arches=None` for this geometry. The older rectangular passages are only for historical layouts. Run `python python/check_arch.py` for contact and flow parity. The display depth setting never changes these coordinates.
