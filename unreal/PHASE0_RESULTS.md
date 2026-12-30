# Phase 0 control baseline

**The shadow controller changed zero commands across 1,340 replayed ticks.** The four matched live swims also produced identical requested movements, gaze, fins, motors, intervention phases and decision owners in teacher and shadow mode.

## Live results

The development panel uses the four fixed-center rotating sphere cases from seed generator 10734203, one repeat, 16.75 seconds per swim. Each run used the hybrid world with a 24-step horizon, two visual passes and the optimized CPU path. The starting Git revision was 040e1e4d404f3858237d8b0dd28d52d6ca8953ed. The run manifests include local source fingerprints and resolved model hashes.

| Configuration | Painted first touches | Control p95 | Ticks above 85 ms | Full-swim throughput |
|---|---:|---:|---:|---:|
| [Original code](Local/phase0-before-1/rotation_report.json) | 3/4 | 70.67 ms | 5/629 | Unrecorded |
| [Teacher with audit](Local/phase0-teacher-1/benchmark.json) | 3/4 | 72.94 ms | 2/629 | 13.66 ticks/s |
| [Teacher plus shadow](Local/phase0-shadow-1/benchmark.json) | 3/4 | 70.22 ms | 3/629 | 13.97 ticks/s |

Control timing covers all decisions up to first contact, including the initial exposure. Throughput includes all 335 ticks of each swim and the Unreal round trip. Both audited runs scored all three hits without emergency intervention before contact. Later retreats remain visible in the recordings.

The shadow computation itself took **0.59 ms at p95**. Total times vary between runs. These single runs do not establish a speedup or isolate the cost of logging. Both audited modes met the 85 ms ceiling. Neither sustained the 20 ticks/s needed for real time. The teacher's pre-planning stage, including perception and interception guidance, took 57.59 ms at p95. Profile that stage first when pursuing the 50 ms target.

## Verification

- [Original-frame replay](Local/phase0-fixed-1/replay.json) matched the original requests, motors and fins. Because older recordings lack requested gaze, a separate [pre-change replay](Local/phase0-legacy-fixed) captured the original gaze and commands. All 1,340 matched.
- [Audited replay](Local/phase0-shadow-fixed-1/replay.json) compared requested gaze, control ownership and movement before and after escape as well as motors and fins. All four swims matched from reset through the last frame.
- [Independent probe replay](Local/phase0-student-fixed-2/replay.json) exercised the replacement path on all four recordings. The expected differences demonstrate that its actions reached the motor controller. [Four one-second live swims](Local/phase0-student-live-1/benchmark.json) checked that the worker accepted them. The probe has no trained interception policy. These short swims measure wiring only.
- [Automated tests](python/test_autonomous.py) cover request conversion, inspection of in-place goal changes, measurement versus guidance, emergency direction, reset, isolation of random streams, teacher bypass and first-contact scoring.

The large recordings and logs are local and excluded from Git. See the [run guide](python/autonomous/README.md) to reproduce them. Keep these seeds separate from future validation panels.
