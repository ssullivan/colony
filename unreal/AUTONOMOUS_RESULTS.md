# Independent control pilots

The later [visual steering pilot](VISUAL_STEERING_RESULTS.md) reached six of eight fresh targets and hit one mark. The results below describe the earlier controllers. The release decision is unchanged.

**Keep the current controller as the default.** The student can operate without a planner. It has yet to demonstrate reliable interception. The independent student missed all eight marks on the paired pilot panels. The teacher hit four. A fast controller that never reaches the paint fails the release test.

See the [Phase 1 results](PHASE1_RESULTS.md), [run instructions](python/autonomous/EXPERIMENTS.md) and [plan](AUTONOMOUS_CONTROL_PLAN.md). The linked weights, logs, stereo recordings and reports live in this workspace under ignored output directories.

## Transferring movement

The initial fixed-center pilot used generator seed 27951208 with the four water settings in rotation_panel.WATERS. These change drag, thrust, current, steering gain and transport delay. In the heading-assisted run, 158 of 418 speed requests differed from the teacher by more than 0.4 m/s. All 418 requested speeds and glide bits survived the handoff to the emergency check. The teacher waited twice. The student never waited.

| Pilot | Marked | Off-mark | Timeout | Planner calls | Control p95 |
|---|---:|---:|---:|---:|---:|
| [Teacher](Local/phase2-teacher-1/rotation_report.json) | 2 | 2 | 0 | 776 | 67.93 ms |
| [Student speed and glide](Local/phase2-drive-1/rotation_report.json) | 0 | 4 | 0 | 418 | 69.61 ms |
| [Student movement, teacher gaze](Local/phase2-joint-1/rotation_report.json) | 0 | 2 | 2 | 0 | 27.66 ms |

The joint pilot had no route preview. Its tracking and gaze remained assisted. None of these swims required an emergency override. The independent tests below use a World export that excludes Lead and only load the three low-level motor checkpoints alongside the student.

The [corrected student](python/runs/phase2-1/report.json) adds four [assisted drive swims](Local/phase2-assisted-drive-1/swims.jsonl) and four [student-driven correction swims](Local/phase2-corrections-1/swims.jsonl) to the original training split. The latter all timed out. Suggested commands replace imitation targets only. Actual actions, sensory feedback and realized outcomes stay aligned.

## Learning from real swims

Two independent runs of recurrent proximal policy optimization each collected one batch of five live swims. These cover stationary, crossing, partly obscured, fixed rotating and moving rotating targets. Each batch contained 1,675 ticks and zero hits. No policy update saw a positive example of recovery. The runs check the learning loop and do not establish convergence.

| Training seed | Collection including startup | Learner throughput | Assisted ticks |
|---|---:|---:|---:|
| [392131](python/runs/phase3-392131/report.json) | 27.2 ticks/s | 3,073 ticks/s | 0 |
| [392141](python/runs/phase3-392141/report.json) | 27.0 ticks/s | 3,183 ticks/s | 0 |

## What World learned to predict

The original World is frozen. Its 38 existing predictions remain available. The new [forecast checkpoint](python/runs/phase4-1/report.json) uses actual applied requests, measured motor history and detached targets from the next real memory. It trained on the training split, assisted examples and the painted portions of both student collections. The report includes per-horizon breakdowns for shape, delay, lost marks, braking, gliding and reverse. Empty groups have no supporting evidence.

| Ticks ahead | Memory mean squared error | Carry last memory forward | Motor mean squared error |
|---:|---:|---:|---:|
| 1 | 0.0066 | 0.0060 | 0.0111 |
| 4 | 0.0177 | 0.0272 | 0.0056 |
| 8 | 0.0241 | 0.0527 | 0.0041 |
| 12 | 0.0297 | 0.0727 | 0.0036 |
| 24 | 0.0397 | 0.1184 | 0.0040 |

The four-tick development error was 0.0168 against 0.0437 for persistence. That enabled a 200 ms experimental horizon. The table reports held-out results. Persistence still won at one tick. At 24 ticks the model predicted a 0.20% conditional termination rate against an observed 0.51%, so we did not extend the live horizon.

A [matched intervention](Local/phase4-intervention-1/response.json) reproduced identical observations through tick 60 and identical earlier actions. For the next eight ticks, zero speed with feedback sent full reverse thrust. The same speed with glide sent zero thrust. The measured tail responses ended at −0.960 and +0.020 respectively. The model's four-motor error at step eight was 0.0165 for braking and 0.1045 for coasting. Forecasting the onset of a glide remains a weakness. Keep imagined updates and online search experimental.

## Paired live results

Both panels use 16.75 s and a 25.71° first-touch tolerance. The [fixed teacher](Local/paired-teacher-1/rotation_report.json) hit 2/4 with varied water. The [moving teacher](Local/paired-moving-2/rotation_report.json) hit 2/4 in standard water across both axes, sphere and torus. The fixed and moving generator seeds were 29518371 and 29518379. Students alternate order within each panel. Teacher runs were separate, so the timings are descriptive. Some local training and tests ran concurrently.

| Controller | Fixed marks | Fixed control p95 | Moving marks | Moving control p95 |
|---|---:|---:|---:|---:|
| Teacher | 2/4 | 76.32 ms | 2/4 | 84.13 ms |
| Imitation | 0/4 | 10.75 ms | — | — |
| Corrected, direct | 0/4 | 11.58 ms | 0/4 | 11.49 ms |
| Real update 392131 | 0/4 | 11.62 ms | — | — |
| Real update 392141 | 0/4 | 12.09 ms | — | — |
| Trained with imagination | 0/4 | 12.48 ms | 0/4 | 12.08 ms |
| Online lookahead | 0/4 | 19.78 ms | 0/4 | 19.11 ms |
| Learned gaze | — | — | 0/4 | 12.11 ms |

Each comparison had zero wins, two spoiled hits and two ties. All 24 [fixed student swims](Local/paired-fixed-students-1/comparison.json) timed out. Of 16 [moving swims](Local/paired-moving-students-1/comparison.json), the actor trained with imagination touched the horizontal sphere off-mark at tick 107. The other 15 timed out. There were no planner calls, obstacles or emergency overrides in these independent open-water tests. Each comparison report links the individual stereo replays and first differing request. For example, the corrected actor diverged from the teacher at tick zero on seed 1931978015 and spoiled a hit.

[Replaying direct control](Local/paired-fixed-students-1/direct_replay.json) reproduced all 1,340 fixed-panel inputs, requests and sent commands. The direct actor including memory and value took 0.84 ms p95 on fixed centers and 0.97 ms on moving targets. Throughput including worker response was 35.6 and 34.7 ticks/s. Eight-way online comparison took 8.31 and 8.62 ms p95 for the decision alone, exceeding the provisional 5 ms target without improving success. The direct critic forecast 48% and 46% success at reset on average. Neither estimate was borne out.

## Gaze and navigation

The [separate gaze head](python/runs/phase5-1/report.json) learned on frozen memory. Held-out horizontal and vertical mean absolute errors were 3.52° and 2.89° against teacher eye requests. The [stress case](Local/phase5-stress-1/report.json) added a bright spot and a 0.9 s blackout to a vertically moving torus in varied water. The learned-gaze fish made off-mark contact at tick 126. Centered gaze, resetting memory, masking history and masking the frozen encoding all timed out. One case cannot establish improved reacquisition or false-detection resistance.

On a [horizontal torus behind reefs](Local/phase5-reef-1/report.json), both direct and learned-gaze swims timed out with no obstacle contact or emergency intervention. Neither completed the approach. Keep passage steering in the normal fish.

The corrected student sometimes accumulated a turn until it was swimming in circles. An [exploratory retry](Local/absolute-fixed-1/comparison.json) learned the full turn rate from the same training data. Its average absolute yaw request fell from 1.073 to 0.095 rad/s on the same fixed pilot. It still timed out four times. Removing the accumulated turn addressed a symptom without solving target acquisition.

## Release decision

The assisted families, independent training families and pilot families were disjoint from each other and from the original cache and its excluded blocks. The fixed and moving comparisons each contain one independent family with four related cases. There is no defensible paired confidence interval from a single family. Keep the sealed blocks closed. No student has passed the recovery, painted success or navigation checks.

For a future release comparison, pair the same seeds in alternating teacher and student order. Balance horizontal and vertical motion, sphere and torus, and standard and varied conditions. Report fixed centers and camera stress cases separately. At the pilot disagreement rate of 0.5, a preliminary normal approximation for a three percentage point margin gives about 2,135 independent pairs before allowing for correlation between variants. Reassess the required block count using independent development families before opening any sealed data. Require the lower 95% paired bound above −0.03, no obstacle regression or hidden planner calls, and control p95 within 85 ms without a reproducible slowdown.

For now, use the existing launch command without a controller flag. The independent path still depends on camera preprocessing, physical command limits, motor adaptation, speed control, course holding, a sensor-triggered emergency retreat and the independent scorer. No trained checkpoint replaces the deployed controller.
