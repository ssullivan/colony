# Follow a decision from the camera to the tail

A swim advances by 50 milliseconds of simulated time each time Unreal receives a command. The fish gets a new stereo image and body measurements. It asks for a movement, then its pilot works out how hard to move the tail and fins. An emergency retreat may replace that request. This distinction matters when training from examples. A retreat after a collision would be a misleading example of how the planner approaches a target.

Phase 0 covers recording and replay. [Phase 1](TRAINING.md) trains the first recurrent student and runs it alongside the planner. [Phases 2 through 5](EXPERIMENTS.md) test the student in stages and then run it without the teacher. The [live comparison](../../AUTONOMOUS_RESULTS.md) explains why the normal fish still uses the planner.

## Run a paired check

From the project root, with the existing worker and local checkpoints installed, choose fresh output directories. These commands reuse a development panel. Do not count it as unseen validation data.

~~~powershell
.\rotate.cmd Local\audit-teacher --first 10734203 --repeats 1 --controller teacher
.\rotate.cmd Local\audit-replay --first 10734203 --repeats 1 --controller shadow --replay-from Local\audit-teacher
.\rotate.cmd Local\audit-shadow --first 10734203 --repeats 1 --controller shadow
~~~

The first run records four live swims. Replay feeds those exact frames and body readings to the shadow. The last run lets camera images change in response to actions again. Run one worker at a time. Live timings are easiest to interpret with other heavy jobs stopped.

| Mode | Who commands the fish | What to use it for |
|---|---|---|
| Flag omitted | Existing planner | Normal use, no Phase 0 recording or probe |
| teacher | Existing planner | Reference commands, decision owners, measured timing and replay data |
| shadow | Existing planner | Test a separate policy on the same observations without giving it control |
| student | Diagnostic WorldProbe or a supplied student checkpoint | Test that the controller can swim without planner scores, routing, gaze guidance or route previews |

Without `--student-weights`, the probe asks the frozen world model what rotation it predicts during a slow straight swim. It requests a small opposing turn to expose wiring errors such as reversed pitch and yaw. With weights supplied, the trained actor and critic replace this probe. In student mode, the eyes stay centered and the emergency reflex uses the sign of measured yaw to choose a retreat direction. The pilot, speed regulation, course holding and physical limits remain active.

Use the following smoke test to compare student commands to the same observations. Differences are expected. The student's actions cannot change a recorded swim, so replay never awards hits.

~~~powershell
.\rotate.cmd Local\audit-probe --first 10734203 --repeats 1 --controller student --replay-from Local\audit-teacher
.\.venv\Scripts\python.exe -m unittest discover -s python -p test_autonomous.py
~~~

The switches also work through [open_water.py](../open_water.py) with the propulsion harness. Match the source run's schedule, duration, weights and experiment flags. Older recordings without requested gaze can check only the saved command fields. For a full comparison, record a fresh teacher run. Use an original live folder as the source. A replay does not duplicate its image files.

## Read one tick

1. [Fish.look](../school.py) combines images, body readings and measured eye positions. The tracker observes the target. Teacher guidance then picks a goal, can change the relative cost of different speeds and may request a new gaze. The measured pose belongs to the current image. The requested gaze affects a later image.
2. [The teacher](../eval_fovea.py) starts from a route, considers pursuit and scores possible movements with the world model. Passage scoring considers clearance and stopping distance. The student path skips those calls. A shadow has its own frozen model and uses a copy of the visual features and sensor inputs, excluding the teacher's target track.
3. [Request](contracts.py) converts the planner's pitch, yaw and speed to the pilot's speed, roll, pitch and yaw. Rates are radians per second. Speed is meters per second. Roll is zero. A glide cuts thrust. Asking for zero speed with glide off can actively brake.
4. [Escape](../curriculum.py) can replace the movement. [Pilot](../pilot.py) computes motors. If a motor responds late, the teacher may supply future turns to compensate. A student receives no such preview.
5. [The audit](controller.py) records the selected and applied requests and the source of each decision. The teacher's route, goal and costs are useful for debugging. They must stay out of the student's sensory inputs.

## Inspect the outputs

| File | Meaning |
|---|---|
| manifest.json and experiment.json | Version, code hashes, runtime, worker build, optics, resolved world per arm, checkpoint hashes and schedule |
| swims.jsonl | One live record per swim, including elapsed wall time, calibration and total override ticks |
| SEED-ARM.npy | Raw stereo images for every live exposure |
| SEED-ARM.json | Tick records in diagnostic order. The acknowledgment number ack links an exposure to the worker log |
| benchmark.json | Controller and cycle timings by arm, probe cost, live throughput and successes with and without emergency intervention |
| replay.json | Changed ticks and first differing fields by swim. A teacher versus shadow difference fails the command |
| rotation_report.json | Independent live first-contact scores from Unreal, produced by rotate.cmd |

For a tick, compare decision.before_escape with decision.applied. The latter is still a movement request. The actual normalized commands sent to the trial harness are action, fin and decision.gaze_deg. The harness can then apply a scheduled motor delay or gain. Look at decision.owners for the contributing modules. A null owner means that stage provided no such output. An active stage may leave a value unchanged.

Live control latency runs from observation to command issue through first contact or timeout. The p95 is the time within which 95% of measured commands were issued. Also inspect the worst tick, first tick and percentage above 50 ms. The existing 85 ms ceiling is more permissive than real-time operation. Full-cycle timing includes the worker response over the entire swim. Throughput includes periodic display updates, excluding startup and final file writes. Fixed-input timings cover the recording without Unreal. Compare like with like.
