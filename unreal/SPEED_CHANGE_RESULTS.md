# Predicting changes in target speed

The two controllers both made 25 physical contacts in 48 cases. The learned predictor gained five catches and lost five. On 20 shared contacts the median time difference was 25 ms later for the learned controller. Forecasts improved substantially on the speed ramps, while fast constant-speed looping performance fell. Preserve the previous [continuous-aim controller](RETARGET_RESULTS.md) and keep the new predictor optional. These are small paired samples. No deployment default changed.

| Live result | Continuous aim | Learned motion |
|---|---:|---:|
| Accelerating targets | 0/12 | 2/12 |
| Decelerating targets | 10/12 | 10/12 |
| Ordinary looping spheres | 8/12 | 9/12 |
| Fast looping spheres | 7/12 | 4/12 |
| All looping spheres | 15/24 | 13/24 |
| Total | 25/48 | 25/48 |
| Control p95 | 59.80 ms | 48.28 ms |
| Ticks over 80 ms | 32/9,862 | 2/9,859 |

The two additional accelerating contacts were one sphere and one torus. Mean measured speed rose from 0.35 to 2.32 m/s on the accelerating paths and fell from 2.30 to 0.33 m/s on the slowing paths. Loop speeds averaged 0.83 and 1.32 m/s. The controller used a single forecast per step in place of the earlier repeated angular grid searches. Control timings measure the complete controller including perception. They do not isolate individual operations.

## Forecasts on identical recorded input

| Motion | Current 2.5 s error | Learned 2.5 s error | Common windows | Current to learned angular acceleration MAE (rad/s²) |
|---|---:|---:|---:|---:|
| Accelerating | 66 cm | 30 cm | 310 | 0.060 to 0.025 |
| Decelerating | 71 cm | 42 cm | 274 | 0.076 to 0.019 |
| Ordinary loops | 78 cm | 37 cm | 254 | 0.032 to 0.014 |
| Fast loops | 62 cm | 44 cm | 252 | 0.018 to 0.031 |
| All | 69 cm | 38 cm | 1,090 | 0.047 to 0.022 |

The two predictors shared 1,381 eligible estimates for angular acceleration. They correctly distinguished increasing, decreasing and steady speed on 75.0% and 90.8% respectively. At four seconds the new predictor reduced mean position error on accelerating targets from 1.08 to 0.46 m and on slowing targets from 1.16 to 0.60 m. On fast constant-speed loops it increased error from 0.58 to 0.69 m at four seconds and from 0.86 to 1.07 m at six. This makes excessive predicted speed change on fast steady paths worth investigating. Only 21 common predictions across all paths had a full nine seconds of follow-up.

## Straight swimming and near misses

The body trainer already requests zero rotation in one third of its examples. In 150 non-overlapping half-second segments of the learned controller with a stable goal, the median maximum bend away from the start-to-end chord was 2.2 mm. Median direction error relative to the initial steering goal was 4.9 degrees. The reference had 34 qualifying segments with medians of 4.1 mm and 6.9 degrees. These subsets differ, so the comparison is descriptive. We required the goal to move at most 15 cm, start at least 1 m away, no escape command and at least 15 cm of displacement.

In all 23 misses for each controller the body center was inside the target's orbit at closest center approach. For the learned controller's ten misses on accelerating targets, the median inward radial offset was 62 cm. The comparison uses center positions to diagnose trajectories. It does not replace physical surface contact scoring.

A separate six-swim Unreal probe held pitch, yaw and roll commands at zero for four seconds with the frozen adaptive body pilot. The weak current caused lateral drift despite zero measured yaw and pitch rotation. A small experimental pectoral command based on integrated lateral acceleration reduced the drift. No simulator positions entered the feedback law.

| Requested speed | Forward travel | Final lateral drift | With fin feedback |
|---|---:|---:|---:|
| 0.6 m/s | 2.02 m | 18.1 cm | 2.9 cm |
| 1.0 m/s | 3.28 m | 17.5 cm | 2.7 cm |
| 1.6 m/s | 4.86 m | 16.4 cm | 2.4 cm |

Forward travel matched within each pair. This is one pair per speed, one current field, an initially level body and a short integration interval. The correction is confined to the probe. Its behavior during turns or with noisy inertial sensors has not been evaluated. The next useful training exercise is to hold a chosen line through a fixed point under varying currents, then turn onto a new line and recover lateral position. Check how often the fish reaches the predicted orbit radius without losing the interception window.

## Training and controller

The new 24-input network uses up to six seconds of accepted stereo positions in the fish's odometry frame. It fits a circle in the plane across the swim axis, regularizing its center toward the initial forward axis. Range and phase residuals reduce the influence of outliers. It compares angular slopes over five overlapping time windows. Direction normalization lets the same network learn clockwise and counterclockwise motion. Two hidden layers with 48 and 32 units predict the probabilities of slowing, steady and accelerating motion, a change magnitude, and corrections to speed, phase and radius.

The model integrates signed angular acceleration over the full nine seconds and stops the rotation if the predicted speed reaches zero. The previous model held angular speed constant after three seconds. The new estimate is computed once per 50 ms tick and shared by the long-range crossing planner, steering corrections and short-range contact planner. The latter blends the predicted transverse motion into its existing 2.5 s trajectory, retaining its own range estimates. The six-second history clears on a long gap, and a forecast expires after 400 ms without a measurement. A scheduled launch can still retain its previous aim as in the [continuous-aim controller](RETARGET_RESULTS.md). The control path receives no target script, shape ID, seed or simulator positions.

Training resumed from archived open-water swims with only the new motion network trainable. The visual, timing, motor and travel-time checkpoints stayed fixed. The data included 181 fitting swims and 51 validation swims grouped by phase, period and direction. We reversed fitting sequences with changing speed to add examples of the opposite change. Validation used only forward recordings. There were 9,672 overlapping fitting windows and 1,738 validation windows. Loss combined future transverse position error, angular speed and acceleration error, and classification loss. Epoch 54 of 55 had the lowest combined validation loss. Classification accuracy on validation windows was 92.6%. The simulation supplied labels only for offline fitting and scoring.

## Evaluation

Each of 12 fresh combinations of phase, direction and period was tested with ordinary and 1.6x looping spheres, a fast accelerating target and a fast decelerating target. The two ramps in a group shared their shape, with six groups per shape. The fixed-duration ramps are opposite changes in angular speed along a circular path. These tests do not measure reactions to abrupt changes, arbitrary 3D motion or coral avoidance. Both controllers used the updated travel predictor and fixed launch policy. Controller order varied by case. The scorer checks physical touches, matched paths within 1 mm, speed ratios, ramp direction, gap-only tracking and passive glides. A recording error stopped an initial trial. The corrected comparison restarted from the beginning and excludes the incomplete run.

The forecast comparison replays the current fish's stereo history through both models every 250 ms. Comparisons require both models to return a forecast. The scorer translates each prediction from the fish's estimated frame into the world using the observed body offset at prediction time. Future positions after first contact or timeout are excluded. These are overlapping predictions, not independent trials. Forecast errors are Euclidean distances to the target center, including for toruses. Physical touches still require the actual target surface. The motion classification for this replay uses a 0.04 rad/s² threshold on signed change in angular speed. This is separate from the network's validation classification.

## Reproduction

From D:\Colony with the existing Unreal crossings worker, motion recordings, control kernels and parent checkpoints. Use unused output paths for a new run.

```powershell
.venv\Scripts\python -u python/speed_change.py python/runs/motion-1/latest.pt python/runs/reach-1/latest.pt Local/strategic-training-1 Local/strategic-test-1 Local/commitment-test-1 Local/reach-test-2 Local/selector-test-1 Local/optimized-test-2 Local/replan-test-1 Local/lead-test-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/motion-test-2 --network python/runs/joint-1/latest.pt --first 32127 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --speed-change python/runs/motion-1/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/motion-test-2
.venv\Scripts\python python/audit_crossings.py Local/motion-test-2 python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --speed-change python/runs/motion-1/latest.pt
.venv\Scripts\python -u python/straight_probe.py python/runs/school-1798485901454086700/latest.pt Local/straight-probe-1
```

The trial directory contains `cases.csv`, `summary.json`, the two launch audits, `motion.json` for matched forecast errors, `forecasts.json` for the 2.5 s comparisons, and `misses.csv` for closest approaches. The paired entries in `motion.json` are count, current mean and learned mean.

The straight-swim probe writes `straight.json` in its own output directory. The main run includes `steady_aim.csv` for short stable-goal segments. All 295 automated tests passed.
