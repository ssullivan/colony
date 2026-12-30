# Continuous aim with a scheduled launch

The updated fish caught 14/36 targets versus 13/36 for the [original nine-second fish](STRATEGIC_RESULTS.md). It gained six contacts and lost five. On the eight shared contacts it was 50 ms earlier at the median. Ordinary loops improved, but the faster cases fell from 8/24 to 6/24. Keep the revision opt-in. A one-contact gain in this small exploratory comparison is insufficient evidence to promote it.

| Physical contact or control timing | Original | Original ETA for selection only | Updated ETA throughout |
|---|---:|---:|---:|
| Ordinary looping spheres | 5/12 | 5/12 | 8/12 |
| 1.6x looping spheres | 6/12 | 7/12 | 5/12 |
| All looping spheres | 11/24 | 12/24 | 13/24 |
| Accelerating spheres | 1/6 | 1/6 | 0/6 |
| Accelerating toruses | 1/6 | 0/6 | 1/6 |
| All accelerating targets | 2/12 | 1/12 | 1/12 |
| Total | 13/36 | 13/36 | 14/36 |
| Control p95 | 58.48 ms | 69.09 ms | 68.66 ms |
| Ticks over 80 ms | 9/7,521 | 77/7,473 | 73/7,536 |

All 108 swims completed with matching target paths within 1 mm. Mean loop speeds were 0.82 and 1.32 m/s. Accelerating targets rose from 0.33 to 2.20 m/s on average. The new controller stayed within the 80 ms p95 budget, with more individual overruns. All 288 tests passed.

## Launch behavior

The first variant used the old travel estimate to schedule the launch and the resumed model to recheck it. Evaluating the new estimator at the original scheduling instant classified 54 of 87 proposed delays as already too late. Using the updated estimator throughout reduced that count to zero.

| Decision | Original | Original ETA for selection only | Updated ETA throughout |
|---|---:|---:|---:|
| Delays selected | 86 | 87 | 88 |
| Launch kept | 38 | 30 | 82 |
| Early launch | 0 | 49 | 5 |
| Other cancellations or replans | 48 | 8 | 1 |
| Verified motor sequence at scheduled time | 35 | 28 | 75 |
| Full delay executed with scheduled thrust | 10 | 3 | 15 |

In the corrected run, all five early launches produced forward thrust within four ticks. The fish accepted 2,839 fresh aim updates. Among 60 delays with the original meeting tick recorded by first touch or timeout, 38 reduced the center prediction error. Median error went from 79 to 69 cm between scheduling and the final decision. This subset excludes early contacts. The median displacement of the planned surface aim across all 88 delays was 37 cm.

In case 9, the corrected fish scheduled a wait at 3.50 s, revised its planned aim by 71 cm using 14 fresh fixes, launched on schedule at 4.30 s and caught the fast looping sphere at 10.30 s. It selected brake on 14 of 16 delay ticks. The original fish missed. The recorded sequence shows the requested behavior, though later replanning also influenced the outcome.

## Controller

The new option retains the existing nine-second search and 250 ms opportunity selection. Each active plan has an absolute meeting tick. After scheduling, the controller can adjust its aim every 50 ms. On each new accepted stereo fix it fits the arc using all recent fixes, evaluates the center at the original meeting time and moves 45% times the fit confidence toward that center. A confidence below 0.25 holds the previous center. For a torus it recomputes the surface point relative to the fish. During a visual gap it retains the last center through the scheduled delay and launch window. It never inserts a forecast into the observations. The fish continues measuring its own motion.

Travel time uses measured displacement over 250 ms, orientation, current thrust and displacement to the updated surface aim. A turn cost and the remaining braking or coasting cost enter the reachability check. Time is measured in simulated seconds. The planner keeps the launch and meeting ticks when the travel estimate plus remaining delay cost fits within the remaining time and a 265 ms allowance. This allowance is the 90th percentile of signed time overestimation on validation segments. It reflects model uncertainty. The check estimates feasibility from past swimming behavior. It cannot prove a physical limit.

If waiting would make the fish too late but departing immediately could work, it launches early toward the same intercept. If both are too late it releases the plan to the short-horizon controller until the next crossing search. The adaptive motor layer, collision checks and escape actions retain final authority over motor commands. A scheduled launch is a planner event. A verified motor sequence also requires at least one selected glide or brake and forward thrust over 0.1 in the four ticks starting at launch.

## Continued training

The six-input travel network resumed from the [original crossing weights](STRATEGIC_RESULTS.md). Training used the original nine-second swims and the two arms of the [same-time comparison](COMMITMENT_RESULTS.md). Both variants of a seed and each three-path block stayed in the same partition. Training used 81 swims with 82,341 overlapping segments and validation used 27 swims with 26,811 segments. Segments end at or before first physical contact. The best validation epoch was 25 of 28. The old network averaged 283 ms absolute error on these segments, a fitted constant speed averaged 228 ms, and the updated network averaged 217 ms. Validation selected the checkpoint and calibrated the allowance. It is separate from the new closed-loop test. All other learned components stayed frozen.

## Evaluation design

The original and the first variant alternated order in the same Unreal run. After seeing a conflict between initial and subsequent estimates, we evaluated the consistent predictor in a separate run on the same 36 cases. The scorer reused the original traces, verified checkpoint and sensor settings and compared the complete target trajectories within 1 mm. The two sets of results share the same reference. They are exploratory, with no independent confirmation of the correction. A separate run can also introduce timing variation. The controls used only simulated sensors. Unreal positions were used for offline training labels and scoring. All tests were in open water, so no inference about reef avoidance follows.

## Reproduction

Run from D:\Colony with the previous worker, recordings and checkpoints. Substitute unused output paths consistently. The first comparison used the original proposal model in the running process before the option to select it explicitly was added. The flag below reproduces that choice. For a new interleaved reference and corrected comparison, omit both `--original-proposals` and `--baseline-from` with a new output directory.

```powershell
.venv\Scripts\python -u python/strategic.py python/runs/reach-1/latest.pt Local/strategic-test-1 Local/commitment-test-1 --resume python/runs/strategic-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/reach-test-1 --network python/runs/joint-1/latest.pt --first 28198 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --original-proposals
.venv\Scripts\python python/report_track_memory.py Local/reach-test-1
.venv\Scripts\python python/audit_crossings.py Local/reach-test-1 python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/reach-test-2 --network python/runs/joint-1/latest.pt --first 28198 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --baseline-from Local/reach-test-1
.venv\Scripts\python python/report_track_memory.py Local/reach-test-2
.venv\Scripts\python python/audit_crossings.py Local/reach-test-2 python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt
```

The trial folders hold `cases.csv`, `summary.json`, `strategy-*.json` and `delays-*.csv`. The second run references its sibling for the original arm. The launch audit independently checks scheduled times, travel margins, fresh stereo fixes and the reason for every early departure or replan. It compares the initial target-center estimate with the estimate at launch or abandonment for the same future tick, excluding meetings after first contact. Delay counts include repeated decisions from a single swim.
