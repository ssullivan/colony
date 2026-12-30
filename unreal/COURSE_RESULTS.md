# Pectoral course holding and motor capacity

The compact controller reduced mean absolute drift at four seconds from 25.30 cm to 1.54 cm in Unreal. Quadrupling the hidden widths reduced it to 1.52 cm, a further 0.15 mm on average. Keeping the existing forward and angular networks and adding 96 weights for pectoral control was sufficient for these exercises.

## Live interception

The compact fish gained four physical contacts and lost three on the same 36 trajectories. Among 14 targets caught by both, the median paired change was 75 ms earlier with course holding. The one-contact difference is inconclusive. Keep this policy optional.

| Matched target | Existing fish | With learned fins |
|---|---:|---:|
| Ordinary looping spheres | 10/12 | 10/12 |
| Fast looping spheres | 4/12 | 5/12 |
| Accelerating spheres | 0/6 | 0/6 |
| Accelerating toruses | 3/6 | 3/6 |
| All contacts | 17/36 | 18/36 |
| Controller p95 | 58.07 ms | 57.36 ms |
| Ticks over 80 ms | 19/7,417 | 9/7,362 |

The 72 Unreal swims used the same [continuous aim controller](RETARGET_RESULTS.md), frozen visual and travel networks, and the same gap-only memory. Only the compact arm received the fin policy. The previous [experimental acceleration predictor](SPEED_CHANGE_RESULTS.md) stayed off after the mixed result in its own comparison. Each of 12 new groups matched phase, period and direction across the three motion types. Test geometries were excluded from the loaded models' recorded training seeds. Both controllers swam each task in varying order for 215 ticks. We checked identical target trajectories within 1 mm, actual Unreal target touches, zero commanded tail thrust in glides and correct priority for inspection and escape commands. No coral was present.

Before contact, the median across swims of mean absolute lateral speed during eligible ticks fell from 4.61 to 2.29 cm/s. Eligible ticks exclude escapes, sidesteps and large turn commands. This is a descriptive comparison because the eligible windows differed. Fins were active on 3,491 of 3,501 eligible ticks, including all 438 eligible glide ticks. In the 2,044 ticks requesting at least 1.59 m/s outside glides, the compact fish commanded essentially full thrust on 2,043.

Both fish missed nine accelerating targets. On all nine, the fish was inside the target's orbit at closest center approach. Median radial shortfall fell from 65.8 to 58.2 cm. The accelerating targets averaged 0.31 m/s at the start and 2.11 m/s at the end. Even perfect heading control does not guarantee a reachable meeting point. This comparison predates the separate [resistance calibration experiment](SPEED_CALIBRATION.md).

## Separating heading from movement

In a current, zero yaw rate can still allow sideways displacement. The original pilot tracks a forward speed and three angular rates. Its command has no lateral channel. The new policy drives the existing paired pectoral actuator through the same bridge used by deliberate sidesteps. It leaves the adaptive steering loop in place. A glide cuts the forward thrust command to zero while allowing fin corrections and the normal decay of residual motor force.

The 20 Hz controller estimates attitude by integrating angular rates and correcting against the initial magnetic field. It rotates the measured acceleration into the initial frame, removes gravity and integrates from rest. Its gyro weighting approximates the six end-of-substep measurements in a 50 ms period. To estimate the direction after a turn, it sums the remaining yaw in the pilot's decaying motor and angular rate model. The five policy inputs are integrated sideways displacement, sideways velocity relative to that direction, an estimate of pectoral actuator state, the forward speed projected by the remaining turn, and yaw rate times forward speed. The network uses a bias-free tanh layer and an odd output bounded at 85% demand. Opposite turns give opposite corrections for mirrored inputs.

An escape or active inspection takes priority over course holding. A commanded yaw above 0.2 rad/s in magnitude releases the line. When that turn command ends the estimated offset restarts at zero. Gentle steering gradually discounts old offset. This is a short horizontal course correction. It has no target information, world pose, measured current, simulator velocity or privileged depth. The idealized sensors, level reset and short duration matter. Inertial integration will drift over long swims. The planner still uses its existing motor forecast and fin state, without explicitly rolling out future learned corrections.

## Motor training and size test

Train the fin network separately with the original body weights frozen. The differentiable horizontal model uses the thrust, drag and actuator lag from `Swimmer.cpp`, randomized mass, drag, fin strength and response lag. Transverse currents have a random base up to ±8 cm/s and a varying component up to ±2.5 cm/s. Along-course currents reach ±6 cm/s. The starting conditions include forward motion, reversing, launches from rest, momentum left over from turns and glides. The policy sees lateral velocity with added bias and noise. Training minimizes squared cross-track error, lateral speed, actuator effort and changes in fin command. No navigation labels or visual inputs enter this training.

Each size trained for 400 updates with 256 parallel fish and 60 steps per update, or 6,144,000 simulated transitions. Validation used 1,024 separate four-second sequences. The best checkpoints were compact update 400 and wide update 375. The archived body had trained for 500 updates with 256 fish and 32 steps. For the width comparison we reproduced those weights with the original random stream, then trained the wider variant on the same stream. Both fin networks also used matched random exercises, with each size's own frozen forward model.

| Model | Speed / balance / fin hidden units | Learned parameters | Angular error | Speed error | Straight | Turn recovery | Glide |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | 24 / 32 / none | 508 | 0.0688° | 0.215 m/s | 15.99 cm | 17.33 cm | 16.79 cm |
| Compact | 24 / 32 / 16 | 604 | 0.0688° | 0.215 m/s | 1.20 cm | 1.20 cm | 1.20 cm |
| Wider | 96 / 128 / 64 | 2,404 | 0.0598° | 0.229 m/s | 1.20 cm | 1.20 cm | 1.20 cm |

These are additional held-out simulations. Angular and speed figures are final mean absolute errors on 4,096 3-second randomized body exercises. The last three columns are mean absolute final lateral errors on another 4,096 4-second exercises. Glides overlap the straight and turn groups. The body simulation uses the original approximate local angle dynamics. The separate fin simulation uses noisy velocity estimates. The Unreal tests below use actual sensor integration and rigid-body physics.

## Unreal body trials

We ran the current fish, compact fish and wide fish on 18 identical tasks each, rotating the order. The navigation stack was inactive. All 54 trials used the project's weak spatially varying current. The fish started level from rest. We measured absolute horizontal distance to a preselected line through the body position at the start of the scoring window. A turn uses the requested yaw integrated for one second as the new direction. A straight glide starts after one second of forward thrust. Gliding after a turn starts at turn release. Each scoring window lasts four seconds. World positions were read from Unreal logs only after worker shutdown.

| Exercise | Cases per model | Original final | Compact final | Wider final | Compact peak |
|---|---:|---:|---:|---:|---:|
| Straight, powered | 3 | 17.32 cm | 0.10 cm | 0.09 cm | 0.20 cm |
| Straight, gliding | 3 | 19.23 cm | 0.02 cm | <0.01 cm | 0.05 cm |
| After a turn, powered | 6 | 29.76 cm | 2.74 cm | 2.72 cm | 7.98 cm |
| After a turn, gliding | 6 | 27.86 cm | 1.81 cm | 1.80 cm | 7.36 cm |

Values are group averages. The compact controller improved the endpoint in 17 of 18 cases. On a powered 31.5° right turn the uncorrected fish ended 1.29 cm off line and the compact one ended 1.87 cm off line. In the hardest turn, transient drift still reached 12.92 cm. Mean final heading error across the turned trials was about 0.15° for both trained sizes. Peak fin demand reached 84.99% against an 85% limit. This leaves less authority to correct a harder turn.

The average absolute powered speed error in the last second was 0.151 m/s for both the original and compact fish and 0.167 m/s for the wider one. At a requested 1.6 m/s the compact fish reached 1.35–1.39 m/s along its intended course. Full steady forward thrust in level still water satisfies `2.1 = v (0.55 + 0.7 v)` in SI units, giving about 1.38 m/s relative to the water. The local current changes the ground speed. The pilot also undershot smaller attainable requests, reaching 0.88 m/s on a straight 1.0 m/s command. More hidden units did not resolve this.

The capacity comparison tests a single training seed per size, one widening factor and a fixed training budget. Both steering and fin widths change together. It cannot distinguish every source of error or establish performance in strong turbulence, long noisy swims, or arbitrary three-dimensional maneuvers. The live interception comparison isolates the compact fin addition.

## Reproduction

Run from D:\Colony with the existing checkpoints, CPU environment and built Unreal SchoolV2 worker. Use unused output paths for new runs. An initial test found an incorrect residual yaw coefficient. Both fin networks were retrained and all body exercises rerun. The earlier course-1, course-wide-1 and course-probe-1 results are excluded.

```powershell
.venv\Scripts\python -u python/train_course.py python/runs/school-1798485901454086700/latest.pt python/runs/course-2/latest.pt
.venv\Scripts\python -u python/body_capacity.py python/runs/school-1798485901454086700/latest.pt python/runs/body-wide-1/latest.pt
.venv\Scripts\python -u python/train_course.py python/runs/body-wide-1/latest.pt python/runs/course-wide-2/latest.pt --width 4
.venv\Scripts\python -u python/body_capacity.py python/runs/school-1798485901454086700/latest.pt python/runs/body-wide-1/latest.pt --course python/runs/course-2/latest.pt --wide-course python/runs/course-wide-2/latest.pt
.venv\Scripts\python -u python/course_probe.py python/runs/school-1798485901454086700/latest.pt Local/course-probe-2 --course python/runs/course-2/latest.pt --wide-body python/runs/body-wide-1/latest.pt --wide-course python/runs/course-wide-2/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/course-test-1 --network python/runs/joint-1/latest.pt --first 56921 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/course-test-1
.venv\Scripts\python python/audit_crossings.py Local/course-test-1 python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt
.venv\Scripts\python python/audit_course.py Local/course-test-1
```

`course_probe.py` writes per-step fin and thrust commands, cross-track trajectories and timing in `courses.json`. The interception run writes per-swim traces, `summary.json`, `cases.csv`, launch audits and `course.json`. For a separate school experiment, pass `--course python/runs/course-2/latest.pt` to `school.py` with the matching original body pilot. The saved school checkpoint records the course path and hash. Existing checkpoints retain their original behavior.
