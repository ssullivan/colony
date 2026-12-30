# Timing learned from simulated swims

| Metric | Current | Stereo only | Stereo + trained timing |
| --- | ---: | ---: | ---: |
| Loop interceptions | 4/6 | 3/6 | 3/6 |
| Deceleration interceptions | 0/6 | 0/6 | 0/6 |
| Moving spheres | 2/6 | 1/6 | 1/6 |
| Moving toruses | 2/6 | 2/6 | 2/6 |
| Physical first touches | 5/12 | 4/12 | 4/12 |
| Touches in obstacle-free swims | 3/12 | 3/12 | 4/12 |
| Sphere touches | 3/6 | 2/6 | 2/6 |
| Torus touches | 2/6 | 2/6 | 2/6 |
| Exact first touches | 0/12 | 0/12 | 0/12 |
| First touches within 100 ms | 0/12 | 0/12 | 0/12 |
| First touches within 250 ms | 2/12 | 0/12 | 1/12 |
| Moving swims with obstacle contact | 2/12 | 2/12 | 2/12 |
| Timed swims with obstacle contact | 2/12 | 1/12 | 0/12 |
| All swims with obstacle contact | 4/24 | 3/24 | 2/24 |
| Total obstacle impacts | 4 | 5 | 2 |
| Controller p95 in ms | 48.48 | 47.69 | 48.18 |
| Control ticks over 80 ms | 4/4928 | 6/5027 | 3/5006 |
| Shared first-touch MAE in ms | 408.3 | 445.8 | 354.2 |

Shared first-touch errors cover the 4 cases touched by all three controllers. The timing heads changed the moving lead on 663 ticks and shifted the contact schedule on 464 ticks. Glide was disabled throughout.

## Decision

Keep the candidate separate. Relative to the current fish it lost one loop interception and one slow medium touch. Obstacle contacts fell on the timed tasks only. On four shared contacts, mean timing error fell by 54 ms, but no first touch came within 100 ms. These counts are too small to establish a safety improvement. Compare human and automated approach decisions on difficult paths and train on varied braking choices.

## What changed

The starting fish is step 170536. All variants share the same perception weights, planner, adaptive body control, shape-aware stereo and original speed cost network. The current fish also uses predictive attention. The stereo control disables that attention. The candidate disables it and adds two small 14 → 24 → 1 timing networks. Only those two networks were trained.

The moving head estimates time to the next closest approach over 1.2 s, using time to arrival when it occurs inside that window. It adjusts the steering lead with a confidence and track-age limit. The contact head predicts time to first physical touch from the last three seconds of qualifying approaches. It shifts the existing motor scheduler's desired windows by at most 350 ms, scaled by confidence in the pulse. The existing scheduler still chooses between cruise, slow, brake and reverse.

Training used 336 previous Unreal swims across 56 reef seeds, reserving 12 whole seeds for epoch selection. Each contributing swim had equal weight. Live inputs use estimated target state, relative odometry, track uncertainty, age, confidence, size, shape and motion probabilities. Simulator distance and impact logs supply offline labels only.

| Prediction | Training swims / frames | Validation swims / frames | Validation mean absolute error |
| --- | ---: | ---: | ---: |
| Moving approach | 124 / 8,357 | 44 / 2,932 | 140 ms |
| First touch | 63 / 3,012 | 22 / 1,146 | 523 ms |

Only 85 of 168 timed swims supplied qualifying first-touch labels. This creates a selection bias toward approaches that already made contact. The estimator learns the time taken by historical actions. It cannot tell us how the outcome would have changed under a different braking decision.

## Live evaluation

Each controller swims the same 24 cases on six new reefs, starting at seed 1926000000 with stride 75653. Each reef has a sphere and a torus for one moving path and one pulse condition. The first three reefs use loops and the last three use deceleration, so comparisons between controllers are paired, while path difficulty is confounded with reef layout. Each controller goes first, second and third eight times each.

Moving interception uses the existing 60 cm proximity test. Timed success requires first physical contact within 0.001 cm of the requested radius, 20 cm at minimum or 31.25 cm at medium. A later hit cannot fix an early touch. Near hits use the closest matching pulse phase. Obstacle contacts exclude the target. Control latency measures the controller portion of a step.

## Reproduce on D drive

From D:\Colony in PowerShell with the existing recorded swims and Unreal worker installed. Use new output paths for a fresh run. Training refuses to overwrite a checkpoint. The trial skips scored blocks on restart.

```powershell
.venv\Scripts\python.exe -u python/train_swim_timing.py python/runs/school-1798485901454086700/latest.pt python/runs/timing-swims-1/latest.pt Local/factorial-1 Local/dragon-test Local/eval-stable Local/live-stable Local/intercept-results Local/performance-1
$env:COLONY_FAST=$null
.venv\Scripts\python.exe -u python/trial_swim_timing.py Local/swim-timing-1 python/runs/timing-swims-1/latest.pt
.venv\Scripts\python.exe python/report_swim_timing.py Local/swim-timing-1
```

The report writes analysis.json and swims.csv under the trial root. The checkpoint, training manifest and full recordings stay local.

- Source SHA256 `c427bae80ae0dce21526c2ec58ab1f90888e389741110d69b81296b5bde9d7bf`
- Candidate SHA256 `4ce278a398ca97e53527436dd6bc1979377127993f9bd1372fc4d8e1975cbc36`
