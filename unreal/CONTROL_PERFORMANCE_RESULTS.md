# Same-frame control performance

**Historical comparison.** See [visual stability and training](STABLE_TRAINING.md) for the current default. Set COLONY_FAST to reference for the synchronous controller. The current fast-control.cmd includes gaze stabilization.

Measured December 28, 2026 on the Ryzen 7 2700X workstation with Unreal rendering on the RTX 3070. The CPU controller met the 80 ms p95 target on both frozen checkpoints across all 16 blocks. Keep the faster implementation opt-in while investigating live variability and rare slow commands. The original synchronous CPU path remains the default.

## Live performance

The reference is the preceding interception trial in Local/intercept-results. The second run in Local/performance-1 repeated its 152 swims using the same worker, checkpoint hashes, Torch environment, ordered reef seeds, shapes, tasks and arm order. Each fish ran 38 moving and 38 timed swims. The two runs were recorded at different times. First ticks are included. Percentiles use individual ticks, with the simulator round trip included only in cycle time and throughput.

| Measurement | Current reference | Current fast | Interceptor reference | Interceptor fast |
|---|---:|---:|---:|---:|
| Control p50 ms | 50.45 | 32.36 | 59.24 | 36.11 |
| Control p95 ms | 89.65 | 61.07 | 99.49 | 65.16 |
| Control p99 ms | 116.46 | 78.63 | 124.94 | 84.19 |
| Stereo refresh p95 ms | 104.41 | 70.29 | 113.60 | 74.54 |
| Other ticks p95 ms | 62.47 | 41.33 | 74.42 | 46.10 |
| First tick p95 ms | 276.59 | 231.67 | 105.02 | 75.41 |
| Worst command ms | 2726.05 | 320.40 | 2252.06 | 362.24 |
| Commands over 80 ms | 1772/15300 | 137/15300 | 3274/14961 | 203/14946 |
| Longest consecutive misses | 13 | 8 | 17 | 7 |
| Cycle p95 ms | 121.20 | 92.50 | 131.31 | 96.94 |
| Steps per second | 11.69 | 15.78 | 10.74 | 14.93 |

The worst optimized block p95 was 76.32 ms. The 80 ms criterion applies to observation processing through command issue. Neither the complete simulation cycle nor every individual control tick met 80 ms. Warm-up and occasional consecutive misses warrant separate attention before hardware deployment.

## Navigation and timing

| Outcome | Current reference | Current fast | Interceptor reference | Interceptor fast |
|---|---:|---:|---:|---:|
| Passage across all swims | 76/76 | 76/76 | 76/76 | 76/76 |
| Swims with obstacle contact | 1 | 1 | 1 | 0 |
| Original moving arrivals | 5/8 | 5/8 | 5/8 | 5/8 |
| Unseen moving arrivals | 10/30 | 10/30 | 11/30 | 10/30 |
| Original pulse touches | 5/8 | 5/8 | 6/8 | 6/8 |
| Unseen pulse touches | 13/30 | 13/30 | 10/30 | 10/30 |
| Correctly timed first touches | 0/38 | 0/38 | 0/38 | 0/38 |

Moving success means arrival within 60 cm. Pulse success requires a physical first touch at the requested size using the existing 0.001 cm tolerance. The current fish retained every arrival and touch result. The interceptor gained a medium touch and lost a minimum touch. Its rectangle collision disappeared and one loop arrival was lost. These small counts provide limited evidence about generalization. Exact timing remains unsolved.

The offline tracker counted a hit within 8 degrees on 1,358/5,830 visible ticks before and 1,357/5,850 after for the current fish (23.29% to 23.20%). The interceptor changed from 1,183/6,435 to 1,256/6,517 (18.38% to 19.27%), with off-angle estimates increasing from 987 to 1,093. Partial-visibility hits were unchanged at 20/644 and 13/608, respectively. Fully hidden false-lock counts held at 162 and 169. The median initial passage range error stayed at 0.02488 m in all four groups. Frames from one swim are correlated, and different paths change which frames are visible.

## Replaying the same sensors

Live rerenders differed in 151 of 152 stereo recording hashes, including unequal lengths. There were 97 unmatched ticks, 4,680 different actions on aligned ticks and 28 changed offline scoring records including finer metrics. In block 06, seed 1611453918, the stereo frames first differed at zero-based index 9, before gaze diverged at 19 and propulsion at 21. The interceptor went from arrival at 174 ticks to a miss at 215. Replaying the original 174 observations on the faster CPU path reproduced all logged decisions. This distinguishes the effect of changing inputs from a reproducible difference in the controller. It does not establish the cause of the rendering differences.

With the original stereo recordings and synchronized sensor histories, the optimized path reproduced all 30,261 recorded actions across 152 swims. There were zero frame-count or logged decision differences.

A separate repeat of the five loop reefs ran with the accelerated path first and the reference second, during background replay. Exclude it from latency estimates and the main table. The current fish made 1/5 arrivals in each run. The interceptor made 3/5 accelerated and 1/5 reference, reversing the first comparison of 1/5 accelerated and 2/5 reference. On seed 1611453918 the accelerated repeat arrived at tick 176 and the reference missed. Neither repeat had an obstacle contact. The repeat logs are Local/performance-1/repeat-fast.log and repeat-reference.log. The small sample and inconsistent outcomes preclude a claim of improved interception.

## Implementation

* The map option uses an MSVC C++17 DLL for tagged voxel reads, decay, neighborhood features and fine-cell intersections. It retains all three map scales, free rays, update order and confidence logic.
* Reuse shares a gaze feature pass with object memory. Overlap permits odometry and mapping during gaze processing. Detector runs CPU stereo detection in parallel. Encode starts the world model visual embedding early. Drive overlaps speed response prediction with recurrent trajectory evaluation. Workers finish the required jobs within the same control step. Timings of overlapping stages cannot be added.
* The observations, eye resolution, stereo update cadence, adaptive motor control, reverse, lateral control, safety checks, 36 candidate trajectories and 24-step prediction horizon are unchanged. There was no retraining or checkpoint conversion.
* A separate FP32 CUDA detector replay on 215 frames using the same PyTorch 2.11 build for both devices yielded CPU p95 44.27 ms and GPU p95 44.58 ms. Five planner choices and one speed differed between those two runs. CUDA detection stays confined to the replay harness. This comparison uses a separate software environment from the live runs.
* The reference and optimized configurations each passed 208 tests. The full replay checks logged fields including actions, gaze, perception and planning, excluding timing and transport identifiers. It cannot certify every internal tensor or future sensor stream. Multi-agent scaling, hardware actuation and long-term thermal behavior remain unmeasured.

## Per-condition control p95

| Reef block | Current before | Current after | Directional before | Directional after |
|---|---:|---:|---:|---:|
| 00-original-wander | 98.19 | 60.09 | 117.80 | 64.12 |
| 01-original-pulse | 96.47 | 56.70 | 123.67 | 61.11 |
| 02-original-rectangle | 87.59 | 69.73 | 111.54 | 76.32 |
| 03-original-mediumslow | 98.57 | 63.04 | 102.28 | 74.47 |
| 04-new-zigzag | 103.18 | 70.74 | 108.17 | 71.37 |
| 05-new-pulse | 85.42 | 70.20 | 97.23 | 68.44 |
| 06-new-loop | 112.35 | 74.23 | 115.50 | 70.92 |
| 07-new-medium | 89.67 | 63.63 | 99.29 | 68.58 |
| 08-new-accelerate | 80.02 | 54.73 | 88.66 | 66.40 |
| 09-new-mediumslow | 80.75 | 49.76 | 91.10 | 56.41 |
| 10-new-decelerate | 82.99 | 48.52 | 89.73 | 52.05 |
| 11-new-pulse | 87.56 | 51.92 | 96.01 | 54.38 |
| 12-new-rectangle | 81.67 | 54.04 | 89.04 | 53.30 |
| 13-new-medium | 79.77 | 53.22 | 89.30 | 74.84 |
| 14-new-wander | 81.23 | 50.13 | 89.35 | 54.46 |
| 15-new-mediumslow | 82.84 | 47.87 | 92.53 | 52.81 |

## Reproduction

Run in PowerShell from D:\Colony with the existing Unreal worker, local checkpoints, Python environment and Visual Studio x64 build tools. Rebuild after editing the C++ source. The wrapper accepts eval_fovea.py arguments and scopes its switches to that process.

~~~powershell
.\build-control.cmd
.\fast-control.cmd python/runs/school-1798466193983117700/latest.pt --learned-only --multi-reef --targets mixed --target-path wander --first 1611000000 --count 1 --slot 8 --tracker current
~~~

Use fresh output directories for each comparison. Preserve the original recordings referenced by results.json. To regenerate the reference, run trial_interceptor.py with COLONY_FAST set to reference and a separate output directory. The trial runner resumes completed blocks in existing directories.

~~~powershell
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$python='.venv\Scripts\python.exe'
$candidate='python/runs/school-1798470333818295500/latest.pt'
$current='python/runs/school-1798466193983117700/latest.pt'
$before='Local/intercept-results'
$after='Local/performance-repeat'
$env:COLONY_FAST='reference'
& $python -m unittest discover -s python -p 'test_*.py'
$env:COLONY_FAST='map,reuse,overlap,detector,encode,drive'
& $python -m unittest discover -s python -p 'test_*.py'
& $python -u python/trial_interceptor.py $candidate $current $after
& $python python/report_interceptor.py $after
& $python python/compare_control.py $before $after --full
& $python python/verify_control.py $before "$after/replay"
$env:COLONY_FAST=$null
~~~

The generated performance.md and parity.json compare each fish against its previous implementation. The generated comparison.md compares the two fish within a run. The replay/replay.json file lists differences by recording. Remove individual names from COLONY_FAST to isolate optimizations. Set it to reference before starting a process to restore synchronous operation.

## 2026-12-28 live confirmation

The initial confirmation used 32 live swims. Four matched blocks revisited the disputed loop catch, the rectangular route with an earlier collision, and minimum and medium first-touch tasks. Each block contained one sphere and one torus on two seeded reefs, two frozen checkpoints and both controller configurations. The reference ran first in the moving blocks and the fast path first in the timed blocks. A separate 16-swim repeat reversed controller order for both moving blocks. These are targeted repeats on eight reefs. They provide limited evidence about untested sites.

The promotion check requires both checkpoints to retain moving arrivals, clean successes, physical touches, strict timing, correct routes and passages with no additional collisions on any paired reef. Control p95 must stay within 80 ms per checkpoint. The script compares both modes against the same worker and checkpoint hashes, task settings, seeds, target shapes and arm order. It returns a nonzero exit code if any check fails.

| Initial 32 swims | Reference | Optimized |
|---|---:|---:|
| Current moving arrivals | 1/4 | 1/4 |
| Interceptor moving arrivals | 1/4 | 0/4 |
| Current pulse touches | 3/4 | 3/4 |
| Interceptor pulse touches | 1/4 | 1/4 |
| Exact first-touch timing, both fish | 0/8 | 0/8 |
| Correct routes and passages | 16/16 | 16/16 |
| Obstacle-contact swims | 0/16 | 0/16 |
| Current control p95 | 63.76 ms | 45.00 ms |
| Interceptor control p95 | 72.24 ms | 48.59 ms |

The optimization missed the interceptor arrival and clean-catch checks. On loop seed 1611453918 the reference reached 0.586 m at tick 176 and the optimized fish came within 0.737 m. The threshold was 0.60 m. The first pixel difference occurred in the right eye at zero-based frame 9, row 234, column 8 (86 versus 87). Eye pose first differed at frame 19, motor action at 21 and body sensors at 22. This sequence does not establish that one pixel caused the miss. In reversed order the optimized fish caught the target at tick 176 and the reference at 174.

The current fish had 183 correct visible observations in each mode (763 versus 740 visible ticks), the interceptor 212 in each (886 versus 882). Interceptor off-angle estimates rose from 104 to 148 on different live trajectories. Hidden false locks were unchanged at 16 and 18 respectively. All 16 paired stereo recordings had different hashes.

The 16 reversed-order swims passed every check. Both checkpoints made 1/4 arrivals per mode, all cleared the passage and none hit coral. Combined over both orders the current fish made 2/8 arrivals in each mode and the interceptor changed from 2/8 to 1/8. Across the 48 swims, all 24 passages per mode were clear. Pooled control p95 changed from 63.20 to 44.96 ms for the current fish and from 70.36 to 48.48 ms for the interceptor. Seven of 4,925 accelerated commands exceeded 80 ms, down from 45 of 4,884.

Cross-replay of the initial eight loop swims reproduced all 821 reference ticks with the optimized controller and all 860 optimized ticks with the reference. All recorded actions and logged decisions matched after excluding timers and transport identifiers. Both controllers thus reproduced both the catch and the miss given the same sensor history. Live accuracy remains inconclusive. The synchronous default and both checkpoints were preserved, and conditional training is on hold. Next, test sensitivity to eye-pose and pixel rounding on the disputed sequence before another live comparison.

To repeat from D:\Colony with the native DLL built, run each command separately with fresh folders. Omit --run and the two checkpoint paths to rescore an existing result folder. Add --replay once per folder for opposite-controller replay of all recorded streams. Keep the generated recordings referenced by scored.txt.

~~~powershell
$python='.venv\Scripts\python.exe'
$candidate='python/runs/school-1798470333818295500/latest.pt'
$current='python/runs/school-1798466193983117700/latest.pt'
& $python -u python/confirm_control.py Local/live-confirm-repeat --run $candidate $current
& $python -u python/confirm_control.py Local/live-mirror-repeat --mirror --run $candidate $current
~~~
