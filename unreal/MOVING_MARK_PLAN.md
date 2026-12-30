# Predicting the first point of contact on moving marks

**Status.** [Phases 1 through 3 and the four-way live comparison](MOVING_MARK_RESULTS.md) are complete. The [phase 4 steering predictor and live comparison](STEERING_FEEDBACK_RESULTS.md) are complete. Both candidates remain experimental. The [steering decision and torus tracking plan](STEERING_DECISION_PLAN.md) has now been [tested on fresh cases](STEERING_DECISION_RESULTS.md). The phase 5 validation is still reserved.

**Original proposal.** Improve first-touch accuracy while the target moves and its paint rotates. Keep the [current rotating default](ROTATION_RESULTS.md) and all existing checkpoints unchanged. The [timing correction and moving planner](ANGLED_INTERCEPTION.md) remain experimental. No new training or default change is part of writing this plan.

## What the pilot tells us

The [eight moving swims](Local/rotation-translate-1/replay/index.html) produced eight physical touches, two painted hits and 101.38 ms control p95. The **first physical touch** must land within 25.71° of the painted cap on a sphere or the painted sector around a torus. Touching elsewhere ends the attempt. A timeout or a pass through the hole without contact earns no hit.

The sphere results suggest testing **where the fish can make contact** first. From the saved launch estimate, extrapolate the mark to the actual touch time. Compare the actual paint and impact directions to the radius pointing from target center toward the fish at the final exposure.

| Sphere case | Launch forecast error at actual touch | Paint from facing radius | Impact from facing radius | Actual miss from paint |
|---|---:|---:|---:|---:|
| Horizontal 245225604 | 13.7° | 108.7° | 16.9° | 96.6° |
| Vertical 501078148 | 13.0° | 26.1° | 7.8° | 33.7° |
| Horizontal 546534320 | 9.9° | 41.7° | 2.7° | 40.2° |
| Vertical 802386864 | 11.3° | 87.6° | 3.5° | 90.5° |

These are offline diagnostics. Actual touch time was unknown at launch. The facing radius uses the last pre-impact `OPEN_LABEL` and may be one physics step early. The two angles to that radius are unsigned and cannot be subtracted to recover the miss. Compute the actual miss directly between the vectors in the first `PATCH_TOUCH` event. Use the same acknowledgment to align both records.

Two torus swims illustrate why timing and hit rate need separate checks. In [the on-time miss](https://ssullivan.github.io/colony/unreal/guide/interception/translation.html#ring), the planned and actual arrivals were both 5.50 s, but the fish struck 41.37° from the paint. In [the successful second run](https://ssullivan.github.io/colony/unreal/guide/interception/translation.html#lift), the launch forecast extrapolated to actual contact was 176.24° off. Steering continued during the approach. A hit alone cannot validate that forecast.

## 1. Reconstruct the final approach and measure cost

* Freeze the moving pilot at local commit `8b7ef9e` with its [timing weights](python/runs/tilted-contact-1/arrival.json), experiment settings and first-touch scoring. Use its eight seeds for debugging only. Use the current moving planner as the direct control in subsequent paired trials. The default stationary controller has a separate regression panel.
* Extend [offline reporting](python/rotation_report.py) and [the replay](python/rotation_view.py) at commitment and 1.0, 0.5 and 0.2 s before touch. Show estimated center, paint, commanded aim, predicted first impact, actual first impact, uncertainty and the last change of course. Use the closest approach on timeouts. Add a surface view that keeps upper and lower torus sectors distinct.
* Record exposure, motor issue, estimated actuator delay, commanded path, actual hull pose and collision time on a common clock. For new trials log the actual impact transform offline. Flag missing historical fields. On a fixed recorded trajectory, replace one estimate at a time offline with measured center motion, paint phase, arrival time or hull motion to identify the largest error. These checks cannot show whether a different command would have succeeded.
* Profile complete ticks in [the control loop](python/eval_fovea.py). Of 1,268 decisions, 194 exceeded 85 ms and 45 spent over 85 ms in perception alone. Time boundary fitting, mark recognition, motion fitting, schedule search and actuation on the same ticks. Compare idle and launch ticks. Measure warm and cold runs separately.

**Exit check.** Reproduce all eight scores and the table above, account for each missed window or forced launch, and establish a timing trace before changing behavior.

## 2. Predict the earliest collision consistently

The [moving planner](python/moving_contact.py) tests a point 14 cm ahead of the fish every 50 ms. It computes a crossing, then adjusts the arrival time and rotates the mark to that new time while retaining the original crossing geometry. [Unreal](Source/Colony/Swimmer.cpp) collides an oriented box with half-extents of 14, 3.6 and 4.5 cm. Test both approximations separately.

1. Compute fish pose, center, mark and impact at the **same time**. Apply the timing correction to progress along the predicted motor trajectory, then find the first overlap again. Include any contact during braking, coasting or a planned wait. Never skip an early unpainted touch to score a later hit.
2. Keep the cheap path scan to shortlist candidates. Include near grazes using a conservative hull bound. Refine only finalists and the incumbent plan with swept motion over each candidate interval. For spheres, find the nearest point on the oriented hull to the center. For rings, refine the nearest tube contact around the centerline, keeping the hole open. Score the contact point with the same radial or azimuth convention as Unreal.
3. Verify centered, glancing, corner, early and between-tick contacts, a clean pass through the hole, both sector edges and a front-to-back rotation. Compare predicted time and impact angle with held-out Unreal traces before the new estimates drive steering.

**Exit check.** The geometry tests pass, and matched replay reduces median first-contact angle error without increasing missed physical contacts. Report the effect of time alignment separately from hull refinement.

## 3. Choose a reachable patch and steer to it

* Replace the moving sphere's center and four fixed 10 cm offsets with candidate paths to the predicted cap center and reachable points just inside its boundary. For a torus, sample the approaching part of the painted tube. Account for turn rate, depth control, pectoral thrust, current, braking distance and motor lag. A path that crosses an unpainted surface first is a miss.
* Compare immediate thrust, a gliding or braking approach, a lateral setup and a delayed launch for the next reachable window. Keep reverse available for recovery. Predict the full approach, including the risk of a moving target reaching the waiting fish. Keep the 16.75 s limit. Record deadline overrides separately.
* Rank by probability of a painted first touch under center, angular velocity and body-motion uncertainty. Prefer clearance and then earlier arrival when chances are similar. Recheck the aim every observation. Preserve the launch time while feasible. Change windows only if the current one is no longer reachable or safe. Log why.
* Before broadening vision training, test whether ring estimates occasionally flip by half a revolution. Compare competing sector hypotheses against new binocular evidence. Gate that change independently so a recognition fix cannot be mistaken for a steering improvement.

**First live comparison.** Run four configurations on the same eight development cases, 32 swims total. Cross current versus refined contact prediction with current versus surface-directed steering. Keep the timing model and visual estimator fixed. Alternate controller order across cases. Compare hit gains and losses, premature touches, median angle, arrival error and p95. Keep the simplest configuration whose gains repeat on fresh cases.

## 4. Train only on errors that remain

If the replay and live comparison show systematic body or timing errors, collect an initial 64 new swims, 16 per shape and direction. Vary starting phase, spin sign, sphere axis, motion period, excursion and water conditions in balanced blocks. Include early touches, waits, misses and timeouts. Keep validation and final cases disjoint by complete scenario block, including related seeds.

Fit a small correction for arrival time and the two tangential components of impact error using estimated relative motion, visibility, uncertainty, motor history and proposed commands. Mask contact-specific labels on timeouts and retain those trials for reachability. Down-weight repeated frames from the same swim. Compare with the frozen timing-only model and the best untrained planner. If mark ambiguity dominates, improve sector tracking first and rerun that comparison before training a motor correction.

Use only stereo images, measured gaze, estimated body motion, motor feedback and onboard time in the running controller. Keep adaptive propulsion and the existing visual pipeline. No OpenCV. Unreal geometry labels, true phase, motion scripts, object IDs and seeds stay outside policy inputs. Keep existing network weights frozen.

## 5. Validate speed and generalization before promotion

* Optimize where the traces show cost. Reuse shared forecasts, batch shortlisted paths, and reuse reliable visual fits between full checks. Immediately refresh after a confidence drop or ambiguous change. Replay identical inputs to check any intended behavior-preserving speedups before live tests.
* Reserve **12 fresh matched blocks** of the four requested tasks, 48 cases per controller. Run the frozen moving pilot and one locked candidate on every case, 96 swims total. Balance order and hold water, geometry, phase, time allowance and machine load fixed within a pair. Include six original-regime blocks and six with unfamiliar periods, amplitudes and spin rates. Report those groups separately.
* Report hits per attempt, physical contacts, timeouts, first-touch angular error, arrival error with forecast coverage, collision rate, late decisions, throughput and unrounded control p95 through first touch or timeout. Report paired gains and losses by shape and direction. Estimate uncertainty by resampling whole blocks. Recheck the stationary tilted and original rotation panels, ordinary moving targets, pulses and reef collision avoidance.
* For promotion, require more painted first touches on the fresh panel, no aggregate regression for either shape, preserved physical contact and collision avoidance, and **p95 at or below 85 ms** in repeated live runs. Keep the current default if results are inconclusive or a requirement fails. Collect new held-out blocks if the paired uncertainty still includes no improvement.

Publish the comparison table, full reproduction commands and representative success and failure replays beside the [interception guide](https://ssullivan.github.io/colony/unreal/guide/interception/index.html) after verification.
