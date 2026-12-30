# Predicting and steering to the first touch

[Compare all 32 swims](Local/rotation-contact-1/replay/comparison.html) · [Stereo replay](Local/rotation-contact-1/replay/index.html) · [Plan](MOVING_MARK_PLAN.md) · [Original moving pilot](ANGLED_INTERCEPTION.md)

**The combined planner hit four of eight moving marks, up from two of eight for the pilot.** Control p95 was 80.15 ms against 78.99 ms in the new baseline run. The combined fish missed the physical target once. Keep this candidate experimental. These are development cases, and the planner has yet to preserve the baseline's physical contact rate.

## Four-way live comparison

| Controller | Touches | Painted first touches | Sphere | Torus | Gains / losses vs L | Median error on touches | Control p95 | Over 85 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| L · rotating and moving pilot | 8/8 | 2/8 (25%) | 0/4 | 2/4 | — | 40.77° | 78.99 ms | 30/1,268 |
| P · swept hull only | 6/8 | 2/8 (25%) | 1/4 | 1/4 | 1 / 1 | 41.95° | 81.22 ms | 61/1,748 |
| S · surface steering only | 8/8 | 1/8 (12.5%) | 0/4 | 1/4 | 0 / 1 | 51.58° | 77.83 ms | 19/1,055 |
| C · swept hull and surface steering | 7/8 | 4/8 (50%) | 2/4 | 2/4 | 3 / 1 | 15.21° | 80.15 ms | 37/1,302 |

Each case runs once per controller. A hit requires the first physical touch within ±25.71° of the rotating cap or torus sector. Later touches cannot redeem the first one. A timeout counts as failure and has no angular error. All tests used open water so this panel gives no evidence about reef avoidance.

The two changes worked best together on these cases. Relative to L, P changed the hit rate by zero percentage points, S by −12.5 and C by +25. The difference between the combined effect and the sum of the two individual effects was +37.5 percentage points. There are just two matched starting conditions per shape and direction. Treat that interaction as exploratory.

### Error at the first physical touch

Each linked row opens its stereo recording. Switch controllers at the same time or jump to launch, the last second or impact. Smaller errors are better.

| Block and motion | L | P | S | C |
|---|---:|---:|---:|---:|
| [1 · Horizontal sphere](Local/rotation-contact-1/replay/index.html#C) | 96.64° | 73.80° | 80.98° | 50.51° |
| [1 · Vertical sphere](Local/rotation-contact-1/replay/501078148.html#C) | 33.67° | **16.30°** | 45.98° | Timeout |
| [1 · Horizontal torus](Local/rotation-contact-1/replay/756930692.html#C) | 57.55° | 46.24° | 57.18° | **1.58°** |
| [1 · Vertical torus](Local/rotation-contact-1/replay/1012783236.html#C) | 41.37° | Timeout | 38.55° | 35.34° |
| [2 · Horizontal sphere](Local/rotation-contact-1/replay/546534320.html#C) | 40.17° | 37.65° | 42.18° | **15.21°** |
| [2 · Vertical sphere](Local/rotation-contact-1/replay/802386864.html#C) | 90.46° | 102.77° | 74.46° | **3.93°** |
| [2 · Horizontal torus](Local/rotation-contact-1/replay/1058239408.html#C) | **11.47°** | Timeout | 152.53° | 28.29° |
| [2 · Vertical torus](Local/rotation-contact-1/replay/1314091952.html#C) | **13.12°** | **13.12°** | **8.90°** | **4.01°** |

On the seven common touches between L and C, median error fell from 41.37° to 15.21°. For the six cases where both had a timed launch and reached the target, mean absolute arrival error fell from 433 ms to 117 ms using the 50 ms decision clock. The first horizontal sphere had a time-limit launch in L. C missed the first vertical sphere entirely. On the second horizontal torus C arrived on its scheduled tick yet missed the paint by 2.58° beyond the allowance.

## Implementation and audit

* **Phase 1.** The [reviewer](python/contact_review.py) reproduced the original eight scores and the [pilot angle table](MOVING_MARK_PLAN.md). It joins exposure, motor issue, estimated delay, available hull poses and the first Unreal collision by acknowledgment. New worker logs keep the callback transform and physics time separate from the observation packet. Older recordings use the final pre-impact exposure as a proxy and flag unavailable poses. The report includes launch and 1.0, 0.5 and 0.2 s snapshots before touch or closest approach, plus fixed-trajectory checks that replace one forecast quantity at a time. Each check is descriptive. A different steering command would change the trajectory.
* **Phase 2.** The [swept collision kernel](python/swept_hull.h) bounds each segment before refining potential overlaps of a 14 × 3.6 × 4.5 cm half-extent oriented hull with a sphere or torus tube. The opening stays clear. A timing correction changes powered progress after the delay. The code then finds the earliest crossing, including the initial hold, with center, body and paint evaluated together. It rejects a path that already crossed before powered release. The forecast uses approximate heading dynamics and a smooth tube. Unreal remains the sole authority on physical contact.
* **Phase 3.** The [factorial planner](python/contact_study.py) compares the pilot's offsets with stereo-derived paths toward the paint and its interior edges. It retains approach, economy, glide, reverse and delayed launch schedules, motor adaptation, turn lag and lateral drift. It discounts uncertain trajectories and updates steering after launch. Every arm uses the same visual estimator and learned timing correction. No retraining, OpenCV, scripted target phase, true target identity or ground-truth geometry enters the policy.
* **Controls.** Two blocks of four matched cases used 65 cm translation amplitude with a 6.4 s period and a 6 s rotation. Each block balances controller order and immediate predecessors. The water, motion seeds, 16.75 s allowance and checkpoints match the pilot. The new open-water harness ends after the first collision. Scoring checks every shortened record against the actual first touch and validates the target motion through the shared prefix. The fresh L arm reproduced all **1,268** saved pilot motor commands through first touch.

### What remains uncertain

At the measured callback pose, the analytic hull's nearest point had 0.23° median angular error against the recorded collision point, compared with 5.97° for the nose. The median point discrepancy was 3.5 mm. Replaying the fixed final path with strict analytic overlap recovered only 11/29 crossings before or at the measured callback. The ideal hull and surface were still separated by a median 0.84 mm at callback, up to 4.30 mm. A rigid-body callback pose and a predicted ideal contact are different measurements. Do not use this geometry replay to award hits.

The selected contact direction at launch differed from the eventual impact direction by a median 56.90° for C versus 30.08° for L across seven available plans per arm. These are different subsets. On the second vertical torus, C scored a 4.01° hit even though its selected impact direction was 170° from the final one. Continuing to steer can yield a hit despite a bad forecast.

A separate offline check used post-launch stereo observations to compare the selected rotating sector with one half a turn away. Of 16 torus swims, two favored the opposite phase, seven favored the original and seven lacked a clear majority. Even the original phase can be wrong when the same visual detector is biased. This check did not change any live command. Further work should include predicting the fish's own steering corrections and resolving the torus phase ambiguity before commitment.

### Performance

All four pooled p95 values met the 85 ms target. Three individual swims exceeded it, one each for L (88.15 ms), P (95.63 ms) and C (88.19 ms). The earlier 101.38 ms pilot used a separate session. Its identical command sequence now ran at 78.99 ms, so machine or session variation matters. C added about 1.15 ms relative to L in this run. Its schedule search p95 on search ticks was 15.29 ms versus 8.96 ms for L. The schedule runs inside the pre-planning portion of the current profiler. Component times overlap and must not be added. Full control timing measures from observation receipt through issuing the motor command. The simulation step stays at 50 ms.

## Reproduce

The [timing model and parent weights](ANGLED_INTERCEPTION.md) must be available locally. Use a fresh output directory for a repeat. The commands below identify this run's saved artifacts. The comparison and review JSON, stereo recordings and standalone HTML pages stay local.

~~~powershell
.\build-control.cmd
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build-school.ps1
.\build.cmd
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe python/contact_review.py Local/rotation-translate-1
.\rotate.cmd Local\rotation-contact-1 --first 184427 --repeats 2 --rotation-panel oscillating --rotation-timing python/runs/tilted-contact-1/arrival.json --contact-study
.venv\Scripts\python.exe python/contact_review.py Local/rotation-contact-1 --pilot Local/rotation-translate-1
.venv\Scripts\python.exe python/audit_propulsion.py Local/rotation-contact-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/rotation-contact-1 Local/rotation-contact-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
