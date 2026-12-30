# Isolating predictive attention and shape-aware stereo

All four variants used the **same step-170,536 checkpoint** from [the previous study](DRAGONFLY_RESULTS.md). No weights were updated. The experiment measures the effect of switching these features on this trained fish. It cannot tell us which features would work best if trained independently.

| Variant | Mode in files | Attention | Shape-aware stereo |
|---|---|---|---|
| Neither | legacy | Off | Off |
| Attention only | predictive | On | Off |
| Stereo only | stereo | Off | On |
| Both | shape | On | On |

The baseline keeps the existing detector, stereo depth, constant-velocity match penalty, learned gaze, world planner, torus contact offset, pulse estimator and motor adaptation. Attention replaces the constant-velocity penalty with four-path ranking and adds a bounded gaze correction. Shape-aware stereo penalizes disagreement between the eyes and uses annular support for torus disparity. Gaze rounding and CPU optimizations are common to all four. Existing checkpoints retain their saved mode.

Each variant received 24 swims on the same six reefs. Each reef had a moving path and a stationary pulse task, each repeated with both shapes. We rotated the four modes in a balanced order, with each mode in each position six times. Each swim resets the fish and the random seeds. The offline scorer checks layout, motion and contacts against Unreal telemetry. The reporter checks model and worker hashes, run order, condition pairing and sensor configuration. Same-seed rendering can still differ by small pixel values.

Moving success is arrival within 60 cm of the center. A first physical touch counts for the timed task only at the requested size within 0.001 cm. Near-time counts use the nearest matching phase. A clean touch excludes any swim with obstacle contact. Collision counts are reported both as affected swims and as recorded impacts. Control latency excludes simulator exchange.

## Outcomes

| Measure | Neither | Attention only | Stereo only | Both |
|---|---:|---:|---:|---:|
| Moving arrivals / 12 | 4 | 4 | 4 | 4 |
| Moving sphere / 6 | 2 | 2 | 2 | 2 |
| Moving torus / 6 | 2 | 2 | 2 | 2 |
| Pulsing sphere touches / 6 | 4 | 4 | 4 | 4 |
| Pulsing torus touches / 6 | 4 | 2 | 3 | 4 |
| All physical touches / 12 | 8 | 6 | 7 | 8 |
| Clean touches / 12 | 8 | 6 | 7 | 7 |
| Exact timed touches / 12 | 0 | 0 | 0 | 0 |
| Within 100 ms / 12 | 1 | 0 | 1 | 1 |
| Within 250 ms / 12 | 4 | 2 | 6 | 3 |
| Mean absolute error on touches, ms | 398 | 472 | 210 | 363 |
| Swims with a coral hit / 24 | 1 | 2 | 0 | 2 |
| Total coral impacts | 2 | 3 | 0 | 3 |
| Reef passages / 24 | 24 | 24 | 24 | 24 |
| Control p95, ms | 53.56 | 56.99 | 54.01 | 54.26 |
| Control p99, ms | 62.74 | 85.31 | 65.00 | 65.86 |
| Actions over 80 ms | 5/4831 | 66/4945 | 10/4829 | 11/4876 |

All variants reached the same four zigzag targets and missed every loop and deceleration target. Mean closest approach on the four loop cases was 1.395, 1.272, 1.357 and 1.251 m respectively. On the four decelerating cases it was 0.947, 1.220, 0.880 and 1.024 m. Attention helped approach loops here but did worse on deceleration. All modes passed the 80 ms p95 control target.

## What changes when one switch is flipped?

This table averages absolute errors only over the same targets physically touched by both variants in each row. The target subsets vary between rows. Missed contacts remain failures in the overall table.

| Feature added | Other feature | Shared touches | Error before → after | All touches before → after | Collision swims before → after |
|---|---|---:|---:|---:|---:|
| Attention | Off | 5 | 377 → 483 ms | 8 → 6 | 1 → 2 |
| Attention | Stereo | 6 | 222 → 333 ms | 7 → 8 | 0 → 2 |
| Stereo | Off | 7 | 286 → 210 ms | 8 → 7 | 1 → 0 |
| Stereo | Attention | 6 | 472 → 444 ms | 6 → 8 | 2 → 2 |

The matched errors favor stereo in both comparisons. Stereo alone also missed the minimum-size torus on seed 1810075653 that the baseline touched 1.18 s away from the requested time. Excluding that miss from the baseline comparison reduces the apparent timing gain from 188 to 76 ms.

Torus contact depended on the combination. With attention disabled, stereo lost one touch. With attention enabled, stereo restored both regular medium torus touches, one on a swim with two impacts. Neither and stereo alone also touched both regular medium toruses, with no impacts on those swims. All obstacle events occurred on just two reefs, seeds 1810302612 and 1810151306.

Averaging equally across the other switch, attention changed the physical touch rate by −4.2 percentage points and the fraction of swims with a collision by +6.3 points. Stereo changed them by +4.2 and −2.1 points respectively. The impact on clean touches was −8.3 points for attention and 0 for stereo. The 95% bootstrap intervals for all of these main effects include zero. The six-reef sample, repeated render variability and the fact that each movement path used just two reefs limit generalization. Identical arrival and exact timing outcomes give no evidence that either feature improved those metrics.

**Recommendation.** Use stereo alone for the next validation round. Retain neither as the clean-contact reference. Test more decelerating, looping and slow-pulse cases and inspect how attention changes clearance on the two collision reefs before promoting any mode. The study leaves the checkpoint, training and defaults unchanged. All 220 tests passed.

## Reproduction

In D:\Colony with the saved checkpoint, built school worker and native kernels, use a fresh result directory. Completed blocks in an existing directory are skipped on resume if their commands match.

~~~powershell
$env:COLONY_FAST=$null
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$py='.venv\Scripts\python.exe'
& $py -m unittest discover -s python -p 'test_*.py'
& $py -u python/trial_factorial.py Local/factorial-repeat python/runs/school-1798485901454086700/latest.pt --first 1810000000
& $py python/report_factorial.py Local/factorial-repeat
~~~

The original local run is in Local/factorial-1. The reporter writes analysis.json with mode summaries, model hashes and paired contrasts, plus swims.csv with individual outcomes. The four summary columns printed after each mode are moving arrivals, pulse touches, exact timed successes and swims with obstacle impacts, followed by control p95 in milliseconds.
