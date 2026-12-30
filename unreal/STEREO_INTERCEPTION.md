# Stereo interception and optional contact timing

## What changed

The multi-opening controller can load a trained stereo detector and an optional timing policy. Existing checkpoints without `rim_state` keep the original behavior. New checkpoints embed the detector, drive fit and timing weights. Evaluation defaults to pursuit. Use `--objective touch` for first physical contact or `--objective timed-touch --size minimum` or `--size medium` for phase-specific tasks. Supply the same objective explicitly on training resume. The task specifies the desired event. Target path, radius, phase, period, reef layouts, actual contact timing and true range are unavailable to the live interceptor.

* RimNet operates on both calibrated rectified eyes after the original 1024-to-256 warped GPU capture. It estimates centers, apparent outer radius, confidence and torus likelihood at three candidate peaks per eye. It learns from simulated labels on separate recordings. It does not segment a full contour. Binocular matching uses vertical consistency, size, recent position and subpixel patch disparity. A weak range measurement falls back toward the nominal depth or propagated estimate.
* The tracker fits local position, velocity and acceleration to weighted measurements over 850 ms. Innovation gating limits jumps. A four-mode probability update considers steady, accelerating, braking and turning trajectories. Braking stops at zero. Turning rotates transverse velocity. This is a shared-state approximation, without separate Kalman filters for each mode. It reports diagonal uncertainty and suppresses direction when speed is unresolved. After 700 ms without an accepted observation it falls back to the original guidance. It does not keep multiple persistent identities through an occlusion.
* The planner selects a representative trajectory by weighted miss distance at an estimated arrival horizon and feeds its aim into the existing 36-candidate world-model search. It preserves the learned motor adaptation, reef clearance adjustment and emergency escape. The trajectory selector uses a single aim per search. The existing neural dynamics model scores each motor candidate. The timing policy replaces the usual cruise preference only when it has a window and has cleared the opening.
* Physical radius comes from angular extent and estimated range. A sinusoidal fit searches 1.5–4.5 second periods over recent observed radii. The scheduler looks at up to two windows, compares the first feasible one with estimated time to the surface and can brake, reverse, slow or cruise. A torus approach aims toward the near rim. The controller uses an approximate surface model, while Unreal uses physical collision geometry. Its drive response includes the measured inertia of the training fish. There is no explicit real-robot sensor-to-motor delay model.
* The timing network learned on randomized one-dimensional first-contact rollouts of a speed model fit from recorded odometry. Each action is held for eight ticks then followed by cruise. Timing tolerances decrease from 250 to 100 to 50 ms. The last synthetic batch averaged 326 ms absolute error against 593 ms at cruise. In Unreal, training continued for 900 moving steps and 860 timed steps with randomized pulse periods and phases. This updated the world model under the new policy. The timing network was frozen during these swims. The stationary training log disables proximity arrival. Its counters do not measure contact success.
* In physical trials the controller runs for 215 actions. Only the first Unreal goal collision callback counts. Timed success requires radius within 0.001 cm of the requested size, with either direction accepted at medium. A subsequent press against the surface cannot earn a hit. The scorer checks path identity and phase offsets between arms. It excludes the final exit command after the last recorded action.

## Reproduce locally

From D:\Colony in PowerShell with the original checkpoints available. The capture, school and evaluation commands print timestamped run folders. Substitute your new folder names in subsequent commands. Use a fresh result folder for a new experiment. The comparison script skips completed blocks when resumed with identical arguments. The original controller is school-1798466193983117700. The candidate is school-1798470333818295500.

```powershell
.\build-school.ps1
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798466193983117700/latest.pt --learned-only --tracker current --multi-reef --targets mixed --first 1555000000 --count 12 --slot 7 --target-path pulse
.venv\Scripts\python.exe -u python/train_rim.py python/runs/rim-1.pt python/runs/fovea-eval-1798465234451025000 python/runs/fovea-eval-1798469508457709500
.venv\Scripts\python.exe -u python/train_timing.py python/runs/rim-1.pt python/runs/rim-timed-1.pt
.venv\Scripts\python.exe -u python/audit_interceptor.py python/runs/rim-1.pt python/runs/fovea-eval-1798469508457709500 python/runs/fovea-eval-1798466437320453700 python/runs/fovea-eval-1798466699925441300 python/runs/fovea-eval-1798468319251246900 python/runs/fovea-eval-1798467734461025400 python/runs/fovea-eval-1798466924139080800 python/runs/fovea-eval-1798467176179059700 python/runs/fovea-eval-1798467465601114300
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798466193983117700/latest.pt --multi-reef --route-weights python/runs/multi-route-1/best.pt --tracker current --fish 1 --first-slot 7 --headless --frames 900 --experiment-seed 2417 --interceptor python/runs/rim-1.pt
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798469997389560900/latest.pt --multi-reef --route-weights python/runs/multi-route-1/best.pt --tracker current --fish 1 --first-slot 7 --headless --frames 860 --experiment-seed 2421 --interceptor python/runs/rim-timed-1.pt --objective timed-touch --size medium
.venv\Scripts\python.exe -u python/trial_interceptor.py python/runs/school-1798470333818295500/latest.pt python/runs/school-1798466193983117700/latest.pt Local/intercept-results
.venv\Scripts\python.exe python/report_interceptor.py Local/intercept-results
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p "test_*.py"
```

The comparison uses the current tracker in both arms. It alternates arm order within each block. Eight previous reefs and 30 unseen reefs each receive one moving and one stationary task with opposite target shapes. Each new movement path has five pairs. Each new pulse condition has ten pairs, half starting at 0.35 s and half at 0.85 s. This design does not compare all paths, shapes and phases on every reef. The candidate combines perception, guidance, scheduling and continued training. Aggregate results cannot isolate a single component. `Local/intercept-results` contains each command, log, trial folder pointer, raw statistics, pooled timing and a summary.

## Performance

The isolated stereo benchmark used a separate CUDA-enabled PyTorch install under Local. No packages in the training environment were changed. Use this only with a compatible installation. The benchmark uses 40 warm-up and 300 measured stereo frames per case on the same rectified recording. Resident timing includes the detector forward pass. Transfer timing also includes preparing inputs and returning detections. No Unreal or planner work is in this benchmark.

```powershell
$previous = $env:PYTHONPATH
$env:PYTHONPATH="D:\Colony\Local\gpu-torch"
.venv\Scripts\python.exe python/benchmark_rim.py python/runs/rim-timed-1.pt python/runs/fovea-eval-1798466437320453700/gaze-0-directional.npy *> Local/intercept-gpu.log
Get-Content Local/intercept-gpu.log -Tail 4
$env:PYTHONPATH = $previous
```

| Batch of one stereo pair | CPU p95 | RTX 3070 p95 |
|---|---:|---:|
| Prepared input on device | 5.89 ms | 1.70 ms |
| With preprocessing, peak selection and transfers | 6.59 ms | 2.98 ms |

Maximum absolute output difference was 0.00000382. Peak allocated CUDA tensor memory was 63.1 MiB. This is a desktop benchmark. Real robot latency, power and thermal behavior remain unmeasured.

Prioritize profiling and overlapping the every-third-frame map update. Keep current-frame collision checks and publish complete versioned snapshots to the next action. Overlap per-eye GPU detection with CPU odometry, join it before steering, and avoid high-resolution CPU transfers. Measure these changes in matched trials before deployment. The old motion mixture remains offline.

## Interception comparison

Each pair is previous → candidate. Each new reef is used once per task. The same two fish swap running order on alternating swims. The stationary trial uses the opposite shape on that reef.

| Cohort | Pairs | Success | Passage | Obstacle swims | Touches | p95 control ms |
|---|---:|---:|---:|---:|---:|---:|
| original-moving | 8 | 5 → 5 | 8 → 8 | 0 → 0 | — | 91.9 → 115.4 |
| original-timed | 8 | 0 → 0 | 8 → 8 | 0 → 0 | 5 → 6 | 97.2 → 111.5 |
| new-moving | 30 | 10 → 11 | 30 → 30 | 0 → 1 | — | 90.9 → 98.8 |
| new-timed | 30 | 0 → 0 | 30 → 30 | 1 → 0 | 13 → 10 | 84.7 → 93.8 |

Success on moving targets requires arrival within 60 cm of center. On stationary pulses it requires a first physical touch at the requested size. Repeated touches are ignored. Timed tasks always run 215 actions. Control time excludes simulator exchange.

| Reef block | Path | Phase offset s | Pairs | Success | Touches | Trial |
|---|---|---:|---:|---:|---:|---|
| original | wander | 0.0 | 4 | 3 → 2 | — | fovea-eval-1798470634947179600 |
| original | pulse | 0.0 | 4 | 0 → 0 | 3 → 4 | fovea-eval-1798470847941165300 |
| original | rectangle | 0.0 | 4 | 2 → 3 | — | fovea-eval-1798471086085145800 |
| original | mediumslow | 0.0 | 4 | 0 → 0 | 2 → 2 | fovea-eval-1798471253439256200 |
| new | zigzag | 0.0 | 5 | 4 → 2 | — | fovea-eval-1798471461185739200 |
| new | pulse | 0.35 | 5 | 0 → 0 | 2 → 2 | fovea-eval-1798471681058983700 |
| new | loop | 0.0 | 5 | 1 → 2 | — | fovea-eval-1798471916520691900 |
| new | medium | 0.35 | 5 | 0 → 0 | 3 → 0 | fovea-eval-1798472170853456400 |
| new | accelerate | 0.0 | 5 | 1 → 2 | — | fovea-eval-1798472415671122800 |
| new | mediumslow | 0.35 | 5 | 0 → 0 | 2 → 1 | fovea-eval-1798472618657597700 |
| new | decelerate | 0.0 | 5 | 0 → 1 | — | fovea-eval-1798472849339004100 |
| new | pulse | 0.85 | 5 | 0 → 0 | 2 → 2 | fovea-eval-1798473068580033700 |
| new | rectangle | 0.0 | 5 | 1 → 1 | — | fovea-eval-1798473306663273900 |
| new | medium | 0.85 | 5 | 0 → 0 | 2 → 2 | fovea-eval-1798473524750878900 |
| new | wander | 0.0 | 5 | 3 → 3 | — | fovea-eval-1798473753618044500 |
| new | mediumslow | 0.85 | 5 | 0 → 0 | 2 → 3 | fovea-eval-1798473940054280200 |

### Timing and uncertainty

* original-moving gained 3 and lost 3 clean successes. The paired bootstrap 95% interval is [-62.5%, 62.5%].
* original-timed gained 0 and lost 0 clean successes. The paired bootstrap 95% interval is [0.0%, 0.0%].
* current had 4 early and 1 late first touches. Counts within 50, 100 and 250 ms were 0, 1 and 2.
* directional had 4 early and 2 late first touches. Counts within 50, 100 and 250 ms were 2, 2 and 3.
* new-moving gained 5 and lost 4 clean successes. The paired bootstrap 95% interval is [-16.7%, 23.3%].
* new-timed gained 0 and lost 0 clean successes. The paired bootstrap 95% interval is [0.0%, 0.0%].
* current had 6 early and 7 late first touches. Counts within 50, 100 and 250 ms were 0, 1 and 4.
* directional had 4 early and 6 late first touches. Counts within 50, 100 and 250 ms were 1, 1 and 5.

Early and late are measured relative to the closest matching phase. The strict score uses the logged radius within 0.001 cm. Approximate windows are diagnostics only. The bootstrap resamples paired reefs separately within each task. Small subgroups and a degenerate interval on all ties provide limited evidence.

### Control latency on new reefs

| Task | Fish | Overall p95 | Refresh p95 | Other p95 | Late refresh actions / all late actions |
|---|---|---:|---:|---:|---:|
| new-moving | current | 90.9 | 107.2 | 65.3 | 647 / 699 |
| new-moving | directional | 98.8 | 113.0 | 73.8 | 1073 / 1167 |
| new-timed | current | 84.7 | 95.0 | 57.9 | 529 / 549 |
| new-timed | directional | 93.8 | 104.1 | 68.8 | 1200 / 1253 |

Times in ms. Refresh is the stereo and map cadence every third action, starting at reset. The directional arm is the candidate. All trial controller computation ran on CPU. GPU rendering and simulator exchange are outside control time.
