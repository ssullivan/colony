# Learning to correct the approach to rotating paint

[Compare all 48 swims](Local/steer-held-1/replay/comparison.html) · [Stereo replay](Local/steer-held-1/replay/index.html) · [Phase 4 plan](MOVING_MARK_PLAN.md) · [Combined controller](MOVING_MARK_RESULTS.md)

**Learned steering hit 7 of 16 marks (43.75%), up from 5 of 16 (31.25%) for the combined controller.** The net gain of 12.5 percentage points came from horizontally moving spheres. The timing-only pilot also hit 7 of 16. The learned controller met the 85 ms control budget. It stays experimental because removing the last of four test blocks eliminates its lead over the combined controller.

## Live first-touch test

Each block keeps both starting phases, spin direction, water and motion parameters fixed across the horizontal and vertical spheres and toruses. L uses the previous moving planner and its learned arrival correction. C adds swept hull prediction and surface steering. N is C with learned feedback after commitment. Only the first physical collision counts. A hit must land on the painted surface within 25.71° of its center. A timeout is a failure. The fish estimates shape from its eyes. The simulator keeps the true object type and motion script private. Each attempt lasts at most 16.75 simulated seconds.

| Controller | Hits / attempts | Physical touches | Timeouts | Median angle at touch | Control p95 | Decisions over 85 ms |
|---|---:|---:|---:|---:|---:|---:|
| L · Timing only | 7/16 | 16 | 0 | 41.58° | 81.27 ms | 83/2,673 |
| C · Combined | 5/16 | 13 | 3 | 34.66° | 77.11 ms | 45/2,759 |
| N · Combined with learned steering | 7/16 | 15 | 1 | 30.61° | 79.17 ms | 47/2,368 |

The table pools decisions from receipt of each observation through command issue until first touch or timeout. Every individual C and N swim also passed the 85 ms p95 threshold. L exceeded it in one swim. The extra predictor ran 741 times, with a p95 of 0.96 ms. It changed aim 697 times, by a median of 7.24 cm. Whole-controller latency also includes perception and varies with the trajectory. On the 13 cases where C and N both touched the object, their median angles were 34.66° and 30.61°.

| Target motion | L hits | C hits | N hits | N gains / losses vs C | C → N touches |
|---|---:|---:|---:|---:|---:|
| Horizontal sphere | 2/4 | 1/4 | 3/4 | 2 / 0 | 3 → 4 |
| Vertical sphere | 2/4 | 1/4 | 1/4 | 1 / 1 | 3 → 3 |
| Horizontal torus | 2/4 | 2/4 | 2/4 | 0 / 0 | 3 → 4 |
| Vertical torus | 1/4 | 1/4 | 1/4 | 0 / 0 | 4 → 4 |
| All standard cases | 4/8 | 3/8 | 3/8 | 1 / 1 | 8 → 8 |
| All varied cases | 3/8 | 2/8 | 4/8 | 2 / 0 | 5 → 7 |

The last two rows regroup the same 16 attempts per controller. The varied blocks used 45 and 75 cm excursions with 5.2 and 6.8 s translation periods, respectively. Both had a 7.2 s spin period. Sphere axis tilts were +48°, −58°, −26° and +15° across the four blocks. Each shape and direction had C first twice and N first twice.

### What changed in individual swims

All 16 pairs issued identical motor commands until the first nonzero learned adjustment. In each pair the motor commands first differed on that exact step. In a replay, select **Launch** to inspect the forecast and **Touch** to see the physical result.

* [Horizontal sphere, block 1](Local/steer-held-1/replay/82111080.html#N) — A 34.66° miss became a 13.97° hit. N arrived one physics step later.
* [Vertical sphere, block 3](Local/steer-held-1/replay/index.html#N) — A 6.68° hit became a 30.61° miss. Both touched on the same step at 8.95 s. N shifted aim by as much as 8.42 cm. This is the clearest example of an unnecessary correction.
* [Horizontal sphere, block 4](Local/steer-held-1/replay/73043892.html#N) — C timed out. N launched at 5.85 s and touched at 8.35 s, just 9.11° from the center of the paint.
* [Vertical sphere, block 4](Local/steer-held-1/replay/328896436.html#N) — Both touched at 7.75 s. The angle improved from 28.54° to 17.76°.
* [Horizontal torus, block 4](Local/steer-held-1/replay/584748980.html#N) — C timed out. N touched the torus 121.68° from the requested sector. Neither earned a hit.

Net changes in hits by block were +1, 0, −1 and +2. Omitting one block at a time leaves gains from 0 to 25 percentage points. Four independent starting conditions give little precision. The timing-only fish reached every target, with the same total painted hits as N. These data do not establish an advantage over L.

## Training the steering and contact predictor

The [training collector](python/contact_telemetry.py) used C for 64 new Unreal swims, 16 per target type and direction. Two isolated workers ran in parallel for collection. The two workers reached 105.75 and 106.27 ms control p95 under load. The live comparison ran serially on one worker. Its latency can be compared across arms within that session.

Half the training blocks used the original 65 cm excursion, 6.4 s translation period and 6 s rotation period. The other half varied excursion, periods, water resistance, current, thrust, steering sensitivity and actuator delay. Both spin directions were represented. Every block used new starting conditions. A block is the unit of separation, including all four related motions.

C reached 56 of the 64 training targets, with 29 first touches on paint. Training used 1,024 pre-impact examples, 16 per swim. The eight timeouts supervised steering and contact probability. Position and arrival losses were masked on those swims. Each swim had equal total weight, with 35% reserved for the launch frame and the rest distributed uniformly over the sampled approach.

### What the predictor sees and predicts

1. The [input encoder](python/contact_feedback.py) uses 55 values derived from stereo estimates, current heading and motion, past thrust and fin commands, estimated motor response, uncertainty and the combined planner's proposed aim and contact time. Horizontal and vertical reflections are applied to both inputs and labels during training. The code does not use OpenCV.
2. Each of three small networks maps those inputs to 24 hidden units and a change in the Y and Z components of heading over the next 0.5 s or until the last pre-impact exposure. The predicted change and hidden state feed a second layer of 16 units. It estimates a three-dimensional correction to the planned contact point relative to the object center, an arrival-time correction and a contact probability. There are 1,911 parameters per network. The ensemble and reflection averages run in NumPy in the control loop.
3. [Offline labels](python/feedback_data.py) use motion observed between Unreal exposures and the first callback's actual impact point and physics timestamp. No callback value, future command, simulator pose, seed, label or scripted target parameter is available to the predictor at inference.
4. After launch, the fish compares the predicted contact point with the visually estimated paint position at the corrected arrival time. It moves the aim toward the discrepancy, tangentially for a torus. It smooths adjustments, attenuates uncertain forecasts and limits displacement to 12 cm. A missing plan, lost mark or excessive uncertainty disables the adjustment. Speed, launch timing, collision costs, adaptive propulsion and the remaining networks stay unchanged.

### Selecting a checkpoint

[Training](python/train_contact_feedback.py) held out complete scenario blocks in four groups and compared 20, 55 and 120 epochs. A score weighting launch position error at 60% and approach position error at 40% selected 55 epochs. The mean scores were 19.79, 18.61 and 18.75 cm respectively. The three final networks were refitted using all 64 training swims and saved as [model.json](python/runs/contact-feedback-1/model.json). These validation scores informed selection. The separate 16-case live test is the independent check.

## Did the fish actually predict its own path?

The [evaluation](python/feedback_report.py) runs the frozen predictor on the combined controller's recorded observations, without changing those actions. This compares forecasts on identical trajectories. It also replays the learned controller's live inputs and checks predictions numerically. These checks distinguish better estimates from changed steering and chance hits.

| Mean error on C trajectories | Reference at launch | Learned at launch | Reference over approach | Learned over approach |
|---|---:|---:|---:|---:|
| Heading, holding current direction | 8.38° | 1.93° | 6.56° | 3.50° |
| Heading, turning instantly toward aim | 3.31° | 1.93° | 5.50° | 3.50° |
| Heading, extending current turn rate | 10.97° | 1.93° | 5.37° | 3.50° |
| Contact location relative to target center | 20.75 cm | 16.48 cm | 20.59 cm | 15.53 cm |
| Contact direction relative to actual impact | 32.83° | 27.90° | 32.83° | 25.88° |
| Time remaining to contact | 146.15 ms | 132.27 ms | 145.67 ms | 98.12 ms |

Heading uses all 16 launches. Position, direction and arrival errors use the 13 physical contacts. The approach averages 16 frames per swim including launch, with equal weight per swim. Position uses the selected entry direction and estimated radius as the reference, approximating the front of the torus tube for its axial position. Direction measures the sphere radius or the torus sector. It measures the accuracy of predicting where the fish will touch. The live score instead measures the distance from that touch to the paint.

All 256 sampled N predictions matched offline evaluation of the same inputs to numerical tolerance. N's own 15 contacts show that feedback changes the forecasting problem. At launch its learned position error was 15.08 cm versus 17.32 cm for the prior estimate. Its arrival-time error **increased** from 146.67 to 155.31 ms. Over the approach that error decreased from 145.42 to 115.87 ms.

## What to test next

[Follow-up results](STEERING_DECISION_RESULTS.md) · [Experiment plan](STEERING_DECISION_PLAN.md) · [Four-way comparison](STEERING_DECISION_PLAN.md#4-compare-four-combinations-in-unreal)

The predictor learned from C's actions. After N changes course the later observations come from a different controller. A useful next experiment would collect fresh N swims and check whether a learned confidence threshold can preserve already accurate approaches such as the vertical sphere in block 3. Large torus misses still need a separate check of the predicted painted sector before increasing steering authority.

These were open-water trials. They provide no evidence about coral avoidance. The [propulsion audit](Local/steer-held-1/audit.json) measured 100% correct actuator delay identification after the first ten ticks for each controller. The [full scores](Local/steer-held-1/rotation_report.json) and [paired forecast checks](Local/steer-held-1/feedback_report.json) include the recorded metrics. The default rotating fish and prior checkpoints remain unchanged. The larger, independent phase 5 panel remains reserved.

## Reproduction

Use the local parent weights from [the combined study](MOVING_MARK_RESULTS.md). These commands identify the saved runs. Choose new output directories and a new model path for a repeat. The two collection commands can run in separate PowerShell sessions with the same environment variables. Run the live comparison with both collection workers stopped. The scripts keep raw recordings, checkpoints and generated HTML on the local machine.

~~~powershell
.\build-control.cmd
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build-school.ps1
.\build.cmd
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.\rotate.cmd Local\steer-train-1a --first 220131 --repeats 8 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json
.\rotate.cmd Local\steer-train-1b --first 220243 --repeats 8 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json
.venv\Scripts\python.exe python/train_contact_feedback.py python/runs/contact-feedback-1/model.json Local/steer-train-1a Local/steer-train-1b
.\rotate.cmd Local\steer-held-1 --first 220351 --repeats 4 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json
.venv\Scripts\python.exe python/feedback_report.py Local/steer-held-1
.venv\Scripts\python.exe python/audit_propulsion.py Local/steer-held-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/steer-held-1 Local/steer-held-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
