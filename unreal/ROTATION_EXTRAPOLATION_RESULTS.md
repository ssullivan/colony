# Interception beyond the training range

**Keep the candidate opt-in.** Fast moving hits rose from 11/24 to 20/24. The slow improvement is uncertain, slow timeouts increased and the assigned-mask gains came from a single late acquisition. The [release review](Local/outer-review-1.json) did not pass.

The [experiment plan](ROTATION_EXTRAPOLATION_PLAN.md) compares a frozen combined controller against an opt-in candidate called `adaptive`. Regular launches and the primary weights are unchanged. Each fish starts from fresh state. The controller infers speed from camera observations and updates its motion estimate during the swim. There are no gradient updates or remembered test cases.

## What changed

- [Angular tracking](python/autonomous/outer_memory.py) estimates a signed arc from as few as two optically measured normals in inertial coordinates. It propagates phase and rate uncertainty, considers alternative turn counts across gaps and discounts inconsistent observations.
- [Arrival control](python/autonomous/outer_control.py) predicts time to nose contact using the current drive, pending thrust, measured closing speed, acceleration, lateral forecast and command delay. It compares that prediction with the next painted window. It can slow down or speed up within bounds. A separate, time-limited slowdown can buy a first glimpse while the target outline is available. Pursuit, steering and emergency limits are unchanged.
- [Masking](python/autonomous/outer_masks.py) removes the measured paint channel, leaving the camera images, outline and inertial inputs available. This isolates the timing module. It does not simulate disappearance of the entire target.
- The [secondary model](python/autonomous/outer_expand.py) trains the speed networks on synthetic examples extending to 1.5–12.5 seconds. Only its stress results count as extrapolation. Its checkpoint records the parent hash, exposure interval, seed and fit errors.

## Historical diagnosis

The [timeline](Local/outer-history-2/timeline.csv) reproduced 13 early and four late off-mark contacts, five hits and two timeouts on fast moving targets. Last exposure to contact ranged from 16.7 to 50 ms, with a 33.3 ms median. Those are simulated times. Wall-clock inference latency is measured separately.

Among slow moving targets, 11 swims ended at least eight seconds after the last usable sighting. Two hit, seven missed and two timed out. Five other swims never acquired the mark. In those five, 713 frames were classified as rotated away or oblique, 90 as clipped and 26 as off-screen. A six-degree per-axis gaze simulation found no clipped or off-screen frame that would fit a facing disk. The crop and facing tests are offline geometry estimates. No live gaze change was made.

## Development

Each comparison uses eight paired moving families, one movement axis per family. [Fast pilot](Local/outer-fast-2/scores.json) results were 2/8 for the reference, 5/8 with timing compensation, 4/8 with short glimpses and 5/8 with both. The combined timing estimate went from +93.8 to −13.5 ms mean bias at ten ticks before contact. Positive bias means actual remaining time exceeded the forecast. On [identical inputs](Local/outer-fast-2/glimpses.csv), short tracking initialized in four sightings or fewer on 8/8 swims versus 0/8. Mean one-second angular error over available forecasts increased from 9.9° to 11.8°.

The [slow pilot](Local/outer-slow-1/scores.json) scored 1/8 for the reference, 3/8 with memory alone, 3/8 with first-acquisition slowdown alone and 6/8 with the full candidate. The full candidate also includes slow contact-window control. These comparisons cannot isolate its contribution.

## Controlled observation

Two 32-second [recordings](Local/outer-watch-1/mask.csv) share an initial condition. Each mask starts after 16 consecutive detections. The table gives mean absolute alignment error during the assigned interval, lower is better. These are repeated measurements of two traces.

| Mask | Stable 12.5 s reference | Fixed 14 s | Adaptive memory | 12.5 → 6 s reference | Fixed 14 s | Adaptive memory |
|---|---:|---:|---:|---:|---:|---:|
| 8 s | .115 | .098 | .054 | .305 | .322 | .326 |
| 10 s | .165 | .129 | .054 | .352 | .394 | .393 |
| 12 s | .309 | .124 | .075 | .406 | .608 | .582 |

At 12 seconds the new estimate was 8.6° off just before the first returning sighting at constant speed. It was 91.7° off after the hidden rate change. Nominal 95% coverage fell from 100% to 39.6%. A confident one-second forecast within the cap returned after 0.2 s for the changed 10 and 12 s cases. None of the three variants met that criterion within three seconds after the changed 8 s mask. The CSV also reports 1, 3 and 6 s masks and separates time until the next sighting from recovery after that sighting.

## Fresh confirmation

The [confirmation panel](Local/outer-confirm-1/scores.json) used eight new families per band, four paths each. Each cell shows reference → adaptive hits. Paired intervals resample families, so the 24 moving approaches in a band are not 24 independent observations.

| Seconds per turn | Fixed /8 | Horizontal /8 | Vertical /8 | Diagonal /8 | Moving /24 | Moving gain in points, 95% interval |
|---|---:|---:|---:|---:|---:|---:|
| 1.7–1.9 | 1 → 8 | 4 → 6 | 4 → 7 | 3 → 7 | 11 → 20 | +37.5 [8.3, 62.5] |
| 10.5–12 | 2 → 5 | 3 → 3 | 2 → 5 | 3 → 4 | 8 → 12 | +16.7 [−25, 62.5] |

On fast moving targets, absolute distance to the nearest paint window fell from .032 to .007 turns where the window was reachable. Mean arrival bias shifted from +45 to −77 ms. The candidate had zero early and three late estimated misses, with one further miss inside the estimated window. The reference had eight early and three late. Fast timeouts fell from one to zero.

On slow moving targets the window error increased from .027 to .061 turns. The candidate acquired the mark in every swim, while the reference never acquired it on four moving and two fixed approaches. Slow moving timeouts rose from one to three. All three candidate timeouts involved a prior sighting, no first-acquisition slowdown and a final gap of 11.6–13 seconds. In each, outline detection ended by 10.6 s, closest approach occurred at 14.2–15.2 s and range then increased before the deadline. The [timelines](Local/outer-confirm-1/audit/timeline.csv) suggest a near pass after loss of visual tracking. Waiting for the first glimpse does not explain these failures.

## Assigned masks and blind stress tests

On [assigned slow masks](Local/outer-masked-1/scores.json), each of 8, 10 and 12 seconds scored 1/8 → 2/8. Each duration had 0 → 1 timeout. The paired gain over eight families was 12.5 points [0, 37.5]. All extra hits came from one vertical family where the reference never acquired the mark. The candidate saw it for 12 frames and then swam only 11 masked ticks (0.55 s) before contact. This does not establish a sustained-memory benefit. By axis across assignments, horizontal scored 0/6 → 0/6, vertical 0/9 → 3/9 and diagonal 3/9 → 3/9.

| Assignment | Triggered reference → adaptive | Full duration reference → adaptive |
|---|---:|---:|
| 8 s | 6 → 7 | 4 → 4 |
| 10 s | 6 → 7 | 1 → 4 |
| 12 s | 6 → 7 | 0 → 2 |

The [stress panel](Local/outer-stress-1/scores.json) paired one moving axis per family. Entries below give hits in reference / adaptive / expanded order. Neither wider training nor a better initialization rate solved very fast contact timing. On the [same fast stress recordings](Local/outer-stress-1/glimpses.csv) the short tracker initialized on 8/8 and the reference on 5/8.

| Seconds per turn | Horizontal | Vertical | Diagonal | Total out of 8 | Timeouts |
|---|---|---|---|---|---|
| 1.2–1.4 | 1 / 1 / 2 of 3 | 1 / 2 / 1 of 3 | 0 / 0 / 0 of 2 | 2 / 3 / 3 | 0 / 0 / 0 |
| 13–15 | 0 / 1 / 1 of 2 | 1 / 2 / 2 of 3 | 0 / 1 / 1 of 3 | 1 / 4 / 4 | 0 / 1 / 1 |

## Regression and release checks

The [older speed controller](Local/outer-original-1/scores.json) ran separately on the same locked regression families as the [paired reference and candidate](Local/outer-reg-1/scores.json). It had two timeouts. The other controllers each had one.

| Moving target | Older baseline | Frozen reference | Adaptive |
|---|---:|---:|---:|
| 3 s | 7/8 | 6/8 | 6/8 |
| 6 s | 6/8 | 7/8 | 7/8 |
| 3.5–3.8 s | 1/8 | 4/8 | 5/8 |
| 7.7–8.1 s | 4/8 | 5/8 | 6/8 |
| Total | 18/32 | 22/32 | 24/32 |

Across these bands, horizontal hits were 6 / 9 / 10 of 11, vertical 7 / 6 / 7 of 11 and diagonal 5 / 7 / 7 of 10. The paired adaptive gain over the frozen reference was 6.25 points [−6.25, 18.75]. Constant paired outcomes at 3 and 6 seconds give degenerate bootstrap intervals. These screens cannot rule out a five-point loss.

| Adaptive control time | p95 ms | p99 ms | Worst ms | Ticks above 50 ms | Above 85 ms |
|---|---:|---:|---:|---:|---:|
| Confirmation | 30.7 | 35.4 | 61.7 | 2 | 0 |
| Assigned masks | 37.3 | 42.3 | 77.3 | 8 | 0 |
| Stress | 31.0 | 36.9 | 56.0 | 2 | 0 |
| Regression | 30.5 | 35.9 | 63.6 | 3 | 0 |

There were no candidate emergency overrides. Some trials overlapped CPU replay of earlier panels. All 384 swims across the seven runs reproduced the recorded inputs and executed commands across 72,343 decision ticks. The separate 32-second observation traces are excluded from these counts. The targeted test suite passed 95 tests.

The [review](python/autonomous/outer_review.py) uses a Wilson upper bound on pilot disagreement and an approximate 80% power calculation for a ten-point effect. It suggests 552 fast and 680 slow families per band, far above the eight used here. Fast sizing uses the fast-only pilot as a proxy for the full controller. These are conservative planning estimates. The current measurements are screening results. Before promotion, address late near passes after outline loss and overconfident forecasts following hidden speed changes, then use fresh families for further evaluation.

## Reproduction

Run in `python` using the Colony virtual environment and local checkpoints. The manifest is [outer-1.json](Local/outer-1.json). Reuse its digest to reproduce these families. A new lock excludes previously recorded families and will have a different digest. Use fresh output directories.

```powershell
$python = '..\.venv\Scripts\python.exe'
$manifest = '../Local/outer-1.json'
$digest = '311132b2981a04938c5a7dddbe5e2654f52ab2c40fe6ff7dcab31209fab15a52'
& $python -m autonomous.outer_audit ../Local/general-validation-32 ../Local/diagnostic-new
& $python -m autonomous.outer_watch $manifest $digest ../Local/watch-new
& $python -m autonomous.outer_masks ../Local/watch-new
& $python -m autonomous.outer_trial $manifest $digest ../Local/fast-new --panel dev --group fast --paths balanced --arms reference delay short fast
& $python -m autonomous.outer_glimpses ../Local/fast-new
& $python -m autonomous.outer_trial $manifest $digest ../Local/slow-new --panel dev --group slow --paths balanced --arms reference memory acquire adaptive
& $python -m autonomous.outer_trial $manifest $digest ../Local/confirm-new --panel confirm
& $python -m autonomous.outer_trial $manifest $digest ../Local/masks-new --panel confirm --group slow --paths balanced --masks 8 10 12
& $python -m autonomous.outer_expand ../Local/wide-new.json
& $python -m autonomous.outer_trial $manifest $digest ../Local/stress-new --panel stress --paths balanced --arms reference adaptive expanded --expanded ../Local/wide-new.json
& $python -m autonomous.outer_trial $manifest $digest ../Local/reg-new --panel regression --paths balanced
& $python -m autonomous.outer_trial $manifest $digest ../Local/original-new --panel regression --paths balanced --arms baseline
& $python -m autonomous.outer_report ../Local/original-new $manifest --check
$folders = 'fast-new','slow-new','confirm-new','masks-new','stress-new','reg-new' | ForEach-Object { "../Local/$_" }
foreach ($folder in $folders) {
    & $python -m autonomous.outer_report $folder $manifest --check --jobs 2
}
& $python -m autonomous.outer_review @folders --secondary ../Local/original-new
```

Each scored folder contains `swims.csv`, `scores.json`, replay summaries and an `audit/timeline.csv`. The scorer checks the locked scenario and controller order, uses all assigned pairs including timeouts, and bootstraps whole family means 10,000 times. Unmasked reference replay bypasses the experimental wrapper. Switching back requires only selecting the reference or using the ordinary launcher.
