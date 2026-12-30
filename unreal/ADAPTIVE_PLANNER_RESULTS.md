# Adaptive interception, phases 1 and 2

Keep timing as the default. The candidate met the latency and subgroup criteria in the [plan](INTERCEPTION_IMPROVEMENT_PLAN.md), but gained only 1.92 percentage points over timing. Its 95% paired bootstrap interval was -10.71 to +14.89 points. Against replanning the gain was 3.85 points (-10.87 to +17.54). Neither difference establishes an overall benefit.

## Phase 1

We reviewed 160 swims from the two previous paired archives. In the last two seconds before closest surface approach, 33 of 72 misses had fewer than ten accepted fixes and a usable plan. For 19 misses, target forecast error was the largest measured deviation on the chosen approach. Other flags were late arrival (8), limited reach (6), no plan (4), beyond the episode (1) and lateral error (1). These are diagnostic categories rather than proven causes. The CSV also records incorrect shape observations, changes of aim, horizon saturation and along-track and lateral errors. The approximate surface metric uses 42.5 cm radius and a 14 cm reach allowance. A negative along-track deviation indicates lag relative to the proposed path.

Older recordings saved candidate peaks. We recovered stereo pairs using a unique match to logged confidence and ring classification for all 21,329 accepted fixes. Evidence first crossed a decision threshold at a median 1.85 s for spheres and 0.45 s for toruses among crossings. A short-memory version switched back on 21 of 68 torus swims. Retaining more evidence and rejecting cropped silhouettes reduced that to 16. These are replay diagnostics, not counterfactual hits.

## Phase 2

A track starts in timing mode. Only accepted stereo fixes with a fully framed target and ring scores within 0.35 of each other vote. The signed vote scales with confidence and saturates at one per step. Accumulated evidence is bounded at 48 in either direction. Switching requires crossing +3 or -3. Brief losses freeze the choice and more than 24 missed steps reset it. Both histories follow actual decisions. Only the selected replanning correction runs. No seed, true shape, motion label or simulator position enters selection.

All three arms used gap-only memory, common native parallel speed prediction, above-normal controller scheduling and randomized arm order in blocks of six. The 52 fresh seeds yielded 46 distinct center trajectories after grouping to millimeter precision. Repeated mirrored zigzags share clusters. The 95% intervals use 30,000 resamples of trajectory clusters with paired outcomes kept together. This development comparison covers 40 balanced cases plus eight looping spheres and four accelerating targets. It does not establish reef safety.

| First physical touches | Timing | Replanning | Adaptive |
|---|---:|---:|---:|
| Overall | 34/52 | 33/52 | 35/52 |
| Balanced | 27/40 | 26/40 | 27/40 |
| Accelerating | 5/12 | 8/12 | 9/12 |
| Looping spheres | 9/12 | 10/12 | 9/12 |
| All loops | 11/16 | 14/16 | 12/16 |
| Decelerating | 5/8 | 3/8 | 3/8 |
| Wandering | 5/8 | 3/8 | 3/8 |
| Zigzag | 8/8 | 5/8 | 8/8 |
| Spheres | 20/30 | 16/30 | 20/30 |
| Toruses | 14/22 | 17/22 | 15/22 |
| Control p50 ms | 42.49 | 42.52 | 42.68 |
| Control p95 ms | 57.83 | 58.15 | 58.87 |
| Control p99 ms | 66.86 | 67.18 | 67.57 |
| Above 80 ms | 9/10329 | 18/10412 | 19/10303 |

Adaptive gained six and lost five relative to timing. All 30 sphere trials stayed on timing. Eighteen torus swims switched once and four switched twice before first contact or timeout. Replaying accepted observations reproduced live choices and scores. In case 34, both experts touched a looping torus but adaptive missed after switching 2.65 seconds in.

## Did it wait for a loop?

In looping sphere case 41, the replanning fish requested zero speed from 6.70 to 7.25 s. It moved about 6 cm during that span and touched at 10.15 s. Its motor applied opposing thrust and returned to positive thrust before the zero-speed command ended. Long-horizon proposals shifted from cruise to slow during this maneuver. The planner does consider braking for eight ticks followed by cruise. Across the 16 loop cases per controller that proposal won on 48 timing, 11 replanning and 25 adaptive decisions. These are repeated decisions, not independent maneuvers. No trace establishes an intentional wait for a returning target. The 2.5 s forecast covers only part of a 6.2 to 8.65 s loop.

## Reproduce

Run from D:\Colony with the previous logs, models, native kernels and Unreal worker. Use a new output folder for a repeat.

```powershell
.venv\Scripts\python python/selector_review.py Local/selector-prior.csv Local/replan-test-1 Local/optimized-test-2
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/selector-test-1 --network python/runs/joint-1/latest.pt --first 15606 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 8 --repeats 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --replan python/runs/replan-1/latest.pt --parallel-drives --control-priority --adaptive
.venv\Scripts\python python/report_track_memory.py Local/selector-test-1
.venv\Scripts\python python/selector_review.py Local/selector-test-1/diagnostics.csv Local/selector-test-1
```

The review writes CSV records and SVG evidence plots. The live directory includes cases.csv, summary.json, paired.json and diagnostics.csv. All 271 tests passed.
