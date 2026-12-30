# Choosing when to steer on moving painted targets

[Plan](STEERING_DECISION_PLAN.md) · [Phase 4 diagnostic replays](Local/steer-held-1/decision-replay/comparison.html) · [Live comparison](Local/decision-compare-1/replay/comparison.html) · [Machine-readable results](Local/decision-compare-1/decision_report.json)

**Tracking alone recovered two torus hits relative to phase 4 learned steering, from 6/16 to 8/16 overall.** It tied the simpler combined controller. The decision model alone scored 6/16 and both changes together scored 7/16. All six pooled control p95 values were below 85 ms. The current default stays in place.

## What counts as a hit

The fish has 16.75 simulated seconds. The first physical collision must land within 25.71° of the center of the moving paint. An unpainted first touch or a timeout is a failure. Sphere scores use the angular distance between two radii. Torus scores use the angle around the tube's central axis. The diagnostic paint forecasts show signed errors for toruses, positive from +Y toward +Z. Neither an accurate forecast nor a later painted touch earns credit.

## Live comparison

All six controllers swam the same 16 open-water cases in alternating order, one worker at a time. Each of four blocks shares a starting phase, spin direction and water settings across the two shapes and two directions. Two blocks use the original motion and two vary the period, amplitude and water conditions.

| Controller | Hits | Spheres H / V | Toruses H / V | Standard / varied | Touches | Median angle | Control p95 | Late swims |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| L · Timing only | 7/16 | 1 / 3 | 1 / 2 | 3 / 4 | 14/16 | 25.76° | 76.52 ms | 0/16 |
| C · Combined | 8/16 | 2 / 3 | 1 / 2 | 5 / 3 | 15/16 | 15.09° | 77.14 ms | 0/16 |
| N · Learned steering | 6/16 | 2 / 3 | 0 / 1 | 3 / 3 | 15/16 | 40.68° | 77.69 ms | 0/16 |
| G · Decision only | 6/16 | 2 / 3 | 0 / 1 | 3 / 3 | 15/16 | 40.68° | 82.21 ms | 3/16 |
| K · Tracking only | 8/16 | 2 / 3 | 1 / 2 | 5 / 3 | 15/16 | 14.21° | 79.76 ms | 1/16 |
| J · Both changes | 7/16 | 2 / 3 | 0 / 2 | 4 / 3 | 15/16 | 26.30° | 80.32 ms | 3/16 |

H and V count hits out of four horizontal and four vertical attempts per shape. Each water and motion regime contains eight attempts. Angles use every physical first touch, including hits. A late swim exceeds 85 ms p95.

The baseline L uses the existing learned arrival timing. C adds swept hull prediction and surface steering. N adds the phase 4 learned correction. G, K and J use the launch decision, revised sector tracker or both. The factorial comparison uses N as its reference. Control p95 pools all decisions through contact or timeout, measured from observation receipt through motor issue. Single-swim latency and late decisions are included to expose outliers.

| Controller | Late decisions | Mean scheduled arrival error | Launch forecasts scored | Enabled approaches | Approaches with an aim change |
|---|---:|---:|---:|---:|---:|
| L | 31/3105 | 161.5 ms | 13/16 | — | — |
| C | 43/2718 | 150.0 ms | 14/16 | — | — |
| N | 37/2753 | 246.4 ms | 14/16 | 16 | 15 |
| G | 108/2754 | 242.9 ms | 14/16 | 9 | 9 |
| K | 61/2740 | 214.3 ms | 14/16 | 16 | 15 |
| J | 60/2742 | 207.1 ms | 14/16 | 9 | 9 |

Arrival error uses the original launch deadline versus the first-touch step, excluding overrides and timeouts. The revised tracker used 2.41 ms p95 per measured update in K. Its pooled controller time passed, with one swim at 89.28 ms p95. The [propulsion audit](Local/decision-compare-1/audit.json) correctly identified actuator delay for all six controllers after the initial calibration period.

### Which corrections changed the result?

The live audit confirmed that G followed its selected C or N trajectory and J followed C or K. All C, N, G, K and J commands matched before the decision. The tracker preserved sphere commands. G and J both allowed feedback on 9/16 launches. The decision alone changed no hit outcomes versus N. Tracking added two versus N, and just one when the decision rule was active. Compared with C, K gained one mark and lost another. All of the hit changes were on toruses.

* [Horizontal torus, block 1](Local/decision-compare-1/replay/964042408.html#K) — N missed by 34.3°. K hit at 14.2°. The launch decision disabled steering and J missed at 33.7°. All six touched on the same step.
* [Vertical torus, block 3](Local/decision-compare-1/replay/852662678.html#K) — N missed at 119.3°. K and J hit at 10.2°. C hit closer, at 3.2°.
* [Horizontal torus, block 3](Local/decision-compare-1/replay/596810134.html#K) — K reduced N's 95.8° miss to 27.75°. C had hit at 4.1°. This is the lost hit versus C.
* [Horizontal torus, block 2](Local/decision-compare-1/replay/761258855.html#K) — At launch K predicted the direction of its eventual contact around the ring within 0.12° and the paint at actual arrival within 10.52°. Its 3D contact position error was still 33.96 cm. The first touch was 160.05° from the paint. The 0.12° figure concerns azimuth alone.
* [Vertical torus, block 4](Local/decision-compare-1/replay/1155946841.html#K) — K missed by less than a degree beyond the paint boundary at 26.30°. L hit at 4.54°.

K gained one hit in each of the two standard blocks versus N and none in the two varied blocks. With two identical gains within each regime, resampling within regime gives a misleadingly constant difference. Resampling all four blocks without stratification spans 0 to 25 percentage points at the 2.5th and 97.5th percentiles. This small comparison cannot establish generalization.

## Why test the decision and the tracker separately?

The [phase 4 diagnosis](Local/steer-held-1/decision_audit.json) reproduced the steering interface on all 785 combined and 741 learned launch-phase records. Each of the 16 pairs matched byte-for-byte in both eyes through the launch exposure. Earlier commands, sensors and gaze also matched. Learned steering rescued three marks and spoiled one. On [this vertical sphere](Local/steer-held-1/decision-replay/index.html#N), both touched on the same step. A 6.68° hit became a 30.61° miss. On two toruses the launch forecasts were wrong by +104.45° and −177.49° when projected to the exact collision time. The fish was only one physics step late.

The [audit](python/decision_audit.py) records the paint estimate now and at scheduled and actual arrival, center error, predicted and measured heading, aim adjustment and hull contact at launch and 1.0, 0.5 and 0.2 seconds before touch. Timeout snapshots use closest approach without fabricating contact labels. In the replay choose **Launch** or a time marker to view the comparisons.

## Training the launch decision

The [manifest](Local/decision-1.json) was frozen before collection. It excluded 737 earlier block identifiers. Sixteen fresh blocks provided 64 C/N pairs. The four comparison blocks and 12 reserved validation blocks were separate. Paired collection used two Unreal workers, so its timing is excluded from the live budget comparison. Existing visual, interception, timing, body and propulsion weights were frozen. The [phase 4 model](python/runs/contact-feedback-1/model.json) is identified in the experiment files by its SHA-256 digest.

At the first committed launch the [decision](python/steering_decision.py) compares the planned angular margin and the learned contact forecast. It also sees the estimated shape, age and uncertainty of the mark, disagreement between estimates, proposed correction, motor lag, time to contact, heading change, forecast spread and timing shift. Missing evidence keeps C. When feedback is permitted the existing controller adjusts its aim every observation, limited to 12 cm. Launch time, chosen drive and the adaptive motor controller stay under their existing control.

The [trainer](python/train_steering_decision.py) assigns one outcome per pair. A rescue is +1, a spoiled hit is −1 and either kind of tie is 0. A regularized linear model estimates the change in painted hit probability. Four outer folds hold out complete blocks. Inner training splits select a benefit threshold without seeing the outer outcomes. A simple alternative suppresses correction when the prior contact sits more than one estimated angular uncertainty inside the paint. The fitted rule must beat that alternative on held-out hits, preserve contacts and have at least two gains and two losses available in each training fold. Otherwise the simpler rule goes into the live test.

| Held-out choice | Allowed | Painted hits | Physical touches | Rescued vs C | Spoiled vs C |
|---|---:|---:|---:|---:|---:|
| Always keep C | 0/64 | 21/64 | 58/64 | 0 | 0 |
| Always allow N | 64/64 | 24/64 | 58/64 | 7 | 4 |
| Simple margin rule | 1/64 | 21/64 | 58/64 | 0 | 0 |
| Learned launch decision | 32/64 | 24/64 | 59/64 | 4 | 1 |

All 64 launch histories matched. Four lacked inputs for the decision rule and stayed with C. The learned decision matched N's painted hits while avoiding three of the four spoiled hits. It also skipped three of N's seven rescues. The [fitted model](python/runs/decision-1/rule.json) uses a zero threshold after refitting. [Fold results](python/runs/decision-1/validation.json) are estimates from the recorded C and N outcomes. The independent live panel tests the resulting control loop.

## Forecasting the paint on toruses

The [tracker](python/sector_tracker.py) samples the projected band in each eye every other exposure and looks for a sharp paint transition. A shadow can obscure one edge. Each candidate must have support in both eyes. A robust circular fit maintains up to two distinct hypotheses for angular position and signed angular velocity. It discounts stationary gradients, accounts for sighting age and rejects ambiguous forecasts. It can fall back to the original estimate or suppress a correction. Only the post-launch correction uses this estimate. Both decision arms use the same original information at launch.

On the eight phase 4 diagnostic torus contacts, launch paint error fell from 62.70° to 4.77°. Those cases informed development. The following [independent replay](Local/decision-shadow-1.json) used the new N recordings. Future headings and true paint enter the offline scorer only. No OpenCV or simulator target state enters control.

| Prediction horizon | Matching forecasts | Original mean error | Revised mean error | Revised coverage | Wrong side, original → revised |
|---|---:|---:|---:|---:|---:|
| Current angle | 2852 | 40.83° | 7.92° | 3811/4410 | 512 → 70 |
| 0.5 s | 2573 | 42.88° | 9.25° | 3511/4090 | 411 → 63 |
| 1.0 s | 2273 | 44.12° | 11.00° | 3211/3770 | 289 → 63 |
| 2.0 s | 1674 | 53.33° | 14.87° | 2611/3130 | 371 → 71 |
| Launch to actual contact | 30 | 55.95° | 7.66° | 30/30 | 6 → 0 |

Mean errors use only forecasts available from both methods. Wrong-side counts include all available forecasts with errors above 90°. The revised tracker covered every original estimate on these recordings. The 30 physical torus contacts exclude two timeouts. Launch error decreased in all four held-out groups, with revised means of 10.71°, 2.78°, 9.75°, 8.04°. On the separate live panel, mean launch paint error on the eight torus contacts fell from 29.76° with N to 8.40° with K. The other rows pool overlapping exposures and are descriptive. No gap of at least 0.5 seconds between successive accepted candidate observations qualified for the recorded reacquisition analysis. Gaps and conflicting estimates were exercised in synthetic tests.

### Controlled gap in binocular sightings

The [gap replay](python/sector_gap.py) withheld all paint measurements from both eyes for 12 frames beginning at 2.0 s. It kept the recorded gaze and inertial history. This is an offline memory test. No fish swam a different trajectory and no physical occluder was introduced.

| Metric | Original | Revised |
|---|---:|---:|
| Within 25.71° immediately before the gap | 12/32 | 32/32 |
| Estimate still available at the last blind frame | 9/32 | 32/32 |
| Within 25.71° at the last blind frame | 7/32 | 32/32 |
| Within 25.71° at gap end when both started in range | 7/12 | 12/12 |
| Correct for three consecutive frames beginning at return | 11/32 | 31/32 |
| Recovered during observation | 26/32 | 32/32 |
| Median recovery among those recovered | 0.30 s | 0.00 s |

A zero delay means the first three returning frames already met the angular criterion. The [individual trial records](Local/decision-gap-1.json) include missing forecasts. Initial accuracy differed, so the 12 paired starts give the clearest test of retention.

## Recommendation

[Plan for predicting first contact before launch](PRECOMMIT_CONTACT_PLAN.md)

The prespecified screening rule required beating both C and N on total marks, keeping both shapes' hit counts and physical contacts at least as high and passing 85 ms pooled p95. K matched C. No candidate qualified. The 12 reserved validation blocks, default controller and existing checkpoints remain untouched. These were open-water comparisons and establish nothing about coral avoidance.

The next useful test is to predict the angular gap between the likely hull contact and the paint **before committing**. Compare holding or gliding for another window against committing immediately when the estimated steering authority cannot close that gap. Calibrate against the fish's own sensor and motor estimates. Preserve the current maximum duration and score any early unpainted contact as a failure. The recorded 160° miss motivates this experiment. It cannot tell us whether waiting would have succeeded.

## Reproduction

Use the [phase 4 prerequisites and frozen weights](STEERING_FEEDBACK_RESULTS.md#reproduction). These commands refer to the original run folders. Use fresh output paths for a repeat and keep the saved manifest for identical cases. Generating a new manifest excludes all prior runs visible to the generator and therefore creates a different experiment. Run the collection commands on separate workers. Stop both collection workers before timing the comparison.

~~~powershell
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe python/decision_panel.py Local/decision-1.json --seed 221001
.venv\Scripts\python.exe python/decision_audit.py Local/steer-held-1
.venv\Scripts\python.exe python/sector_replay.py Local/steer-held-1/shadow.json Local/steer-held-1
.venv\Scripts\python.exe python/rotation_view.py Local/steer-held-1 Local/steer-held-1/decision-replay
.\rotate.cmd Local\decision-collect-a-1 --first 221001 --repeats 8 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/decision-1.json --decision-part collect-a
.\rotate.cmd Local\decision-collect-b-1 --first 221001 --repeats 8 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/decision-1.json --decision-part collect-b
.venv\Scripts\python.exe python/train_steering_decision.py Local/decision-1.json python/runs/decision-1 Local/decision-collect-a-1 Local/decision-collect-b-1
.venv\Scripts\python.exe python/sector_replay.py Local/decision-shadow-1.json Local/decision-collect-a-1 Local/decision-collect-b-1
.venv\Scripts\python.exe python/sector_gap.py Local/decision-gap-1.json Local/decision-collect-a-1 Local/decision-collect-b-1
.\rotate.cmd Local\decision-compare-1 --first 221001 --repeats 4 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/decision-1.json --decision-part compare --decision-rule python/runs/decision-1/rule.json
.venv\Scripts\python.exe python/decision_report.py Local/decision-compare-1 Local/decision-1.json
.venv\Scripts\python.exe python/audit_propulsion.py Local/decision-compare-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/decision-compare-1 Local/decision-compare-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
