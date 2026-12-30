# When should the fish correct its approach?

[Phase 4 results](STEERING_FEEDBACK_RESULTS.md) · [Swim replays](Local/steer-held-1/replay/comparison.html) · [Reserved phase 5 validation](MOVING_MARK_PLAN.md#5-validate-speed-and-generalization-before-promotion)

**Status.** [The decision and tracker comparison](STEERING_DECISION_RESULTS.md) is complete. The tracker tied the combined baseline, so the final validation cases remain reserved.

**Original proposal.** Can we keep the sphere interceptions that learned steering rescued, preserve approaches that would already hit, and improve torus hits by tracking the painted sector more reliably? Test the steering decision and sector tracker independently before using the reserved validation cases. The proposed budget is 224 development swims followed by 96 validation swims if a candidate qualifies.

## What the last swims tell us

The combined fish (C) hit 5/16. Adding learned steering (N) reached 7/16, tied with timing alone (L). N gained three sphere hits, lost one and changed no torus scores. Its control p95 was 79.17 ms. Omitting the last block removes the lead over C.

* **Steering.** N adjusted its aim on 697 of 741 predictions. Its [reach output](python/contact_feedback.py) estimates the chance of touching the object anywhere. On [one vertical sphere](Local/steer-held-1/replay/index.html#N), both fish arrived at 8.95 s. C touched 6.68° from the paint center and N missed at 30.61°. On [another sphere](Local/steer-held-1/replay/73043892.html#N), a correction turned a timeout into a 9.11° hit. We need to measure the value of intervening.
* **Torus tracking.** In [horizontal](Local/steer-held-1/replay/584748980.html#N) and [vertical](Local/steer-held-1/replay/840601524.html#N) trials, N touched one 50 ms step after the scheduled time. Extrapolating the launch estimate to the observed first-touch step put the paint 104.45° and 177.84° from its actual position. The impact misses were 121.68° and 111.08°. This suggests checking angular velocity, rotation direction and mark identification separately. It does not establish a half-turn flip.
* **Timing.** On N's own contacts, learned launch-time arrival error rose from 146.67 to 155.31 ms, then improved over the approach. Keep launch scheduling and adaptive propulsion fixed so we can isolate the two changes.

## 1. Separate prediction errors from steering errors

Use the 16 completed cases as diagnostic examples only. Freeze C, N, L and all phase 4 weights using local commit `43384d7` and the [saved predictor](python/runs/contact-feedback-1/model.json). Record checkpoint hashes and the settings for each run.

1. Extend [the offline report](python/feedback_report.py) and [replay](python/rotation_view.py) at launch and 1.0, 0.5 and 0.2 s before impact. Display predicted and measured heading, contact point, paint direction, uncertainty and the requested aim change. For timeouts, show closest approach and leave contact labels empty.
2. Compare the paint estimate now, its projection to planned arrival and its projection to the actual collision timestamp. Separate errors in center motion, rotation and hull contact. Use signed wrapped sector angles for toruses and three-dimensional angular distance for spheres. Use the actual collision callback for scoring. Show missing estimates and their frequency.
3. Verify that disabling feedback reproduces C and allowing the original feedback reproduces N on recorded inputs. Check identical motor commands before the first correction. A changed command requires a new live swim to measure its effect.

**Exit check.** Reproduce all phase 4 outcomes, the three gained hits, the lost hit and both large torus errors. Confirm that future measurements and simulator labels are available only to offline analysis and training.

## 2. Learn when to leave the approach alone

Collect **64 fresh paired cases, 128 Unreal swims**, in 16 blocks. Each block contains horizontal and vertical motion for both shapes. Balance spin direction, original and varied water conditions, tilt, period and excursion. Alternate C and N order. Save a manifest of disjoint training, comparison and validation blocks before collection. Use the [existing block identifiers](python/rotation_panel.py) to exclude related seeds, all earlier trials and reserved cases.

* At the first committed launch, save the sensor and motor history shared by C and N. Verify the histories match through the decision. Flag any divergence before that point and investigate it before using the pair for training.
* Train a small regularized model to estimate the difference in painted first-touch probability between allowing N and continuing C. Each pair contributes one outcome of +1 for a rescued hit, −1 for a spoiled hit or 0 for a tie. Keep both kinds of ties. Report touches and timeouts separately.
* Use the predicted angular margin inside the paint, sighting age, angular uncertainty, disagreement between contact predictions, proposed correction size, remaining time and measured motor lag. Use the fish's own estimate of shape. Never pass in the task name, seed, true phase, object pose or future observations.
* Choose once at launch whether to allow N's bounded corrections for the rest of the approach. N still updates aim and applies its existing safety checks every tick. Default to C if evidence is missing or the estimated benefit is too small. The paired training outcomes support this one choice. Switching repeatedly would need new training trajectories.
* Compare against always using C, always using N and a simple rule that suppresses correction when the predicted touch lies safely inside the paint. Use four-fold validation by whole block. Choose the threshold on training folds and report gains and losses on the withheld fold. If the folds contain too few changed outcomes to estimate both gains and losses, report that limitation and carry the simple rule forward.

**Exit check.** Lock one decision rule before live comparison. Report how often it intervenes, rescued and spoiled hits, contact retention and uncertainty by block. Preserve the existing 12 cm limit and mandatory adaptive motor control.

## 3. Track the torus paint through ambiguous views

Extend [sector detection](python/moving_contact.py) and [rotation memory](python/rotating_contact.py) behind a separate switch. Keep the sphere estimator unchanged.

1. Check the sign of rotation and the conversion from each eye's measurements to an angle around the ring. Test crossing ±180°, partial visibility, camera turns, moving centers and brief gaps in both eyes.
2. When the evidence is ambiguous, retain up to two plausible angle and angular velocity estimates. Score them against successive binocular observations, center motion and the age of the last reliable sighting. Reject unsupported jumps. Never average opposite sectors into one direction.
3. Start by running the tracker without changing commands. Measure angle error at several horizons, wrong-side forecasts over 90°, coverage, reacquisition time and confident errors. Include cases where the old tracker was already accurate.
4. For the live experiment, use the alternative estimate only for post-launch paint guidance. Keep the original commitment and speed schedule. If neither estimate is reliable, suppress the extra correction. Log the reason and verify that the tracker cannot change sphere commands.

**Exit check.** Use the same held-out block splits as step 2 to check whether the tracker reduces large angular errors on development recordings without hiding hard cases by dropping coverage. If the evidence instead points to center estimates or motor response, document that finding before increasing steering authority.

## 4. Compare four combinations in Unreal

Use **four more fresh blocks, 16 cases per configuration**. Run the following four configurations and matched C and L controls for **96 swims**. Keep all weights and thresholds fixed. Alternate order, run one worker for timing and preserve both successes and failures in the replay.

| Configuration | Steering decision | Torus sector estimate |
|---|---|---|
| N, phase 4 | Allow existing feedback | Original |
| Decision only | Choose C or N at launch | Original |
| Tracking only | Allow existing feedback | Revised |
| Both | Choose C or N at launch | Revised |

The decision uses the same original estimates in both decision arms. The revised tracker can change post-launch guidance only when steering is enabled. Check for an interaction by comparing the effect of each change with the other enabled and disabled.

**Primary score.** Count only the first physical touch within 25.71° of the paint center. An earlier unpainted touch or a timeout at 16.75 s is a failure. Count every attempt. Report scores by shape, direction and motion regime, with paired wins and losses versus C, N and L.

**Secondary scores.** Report physical contacts, timeouts, angular error on shared contacts, launch and approach prediction errors, intervention rate, sensor coverage, late ticks and unrounded control p95 from observation receipt through motor issue. Show pooled and per-swim timing. Repeat any apparent speed advantage under matched load. Use onboard sensing only, with no OpenCV.

## 5. Validate a locked candidate

Keep the [original phase 5 panel](MOVING_MARK_PLAN.md#5-validate-speed-and-generalization-before-promotion) untouched during development. If a candidate merits validation, lock the simplest one that improves painted hits without reducing physical contacts or either shape's hit count. Compare it with L on **12 unseen matched blocks, 48 cases each, 96 swims**. Use six original and six unfamiliar motion blocks. Estimate paired uncertainty by resampling whole blocks.

Require a reproducible improvement in first-touch accuracy, preserved physical contact and collision avoidance, no regression for either shape and repeated control p95 at or below **85 ms**. Recheck stationary rotating marks, ordinary moving targets, pulsating contact and coral navigation. Open water cannot establish reef safety. Keep the current default if the result is inconclusive. Report negative results and retain the checkpoints, commands and replays for both controllers.
