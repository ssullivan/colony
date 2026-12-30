# Predict first contact before committing to a launch

[Completed study and replays](PRECOMMIT_CONTACT_RESULTS.md)

**Proposed experiment.** Before issuing thrust, predict where the fish's hull will touch and where the paint will be at that same instant. Compare that outcome with waiting, gliding and approaching during a later pass. Keep correcting aim after launch. Preserve the 85 ms control p95 target.

[Previous comparison](STEERING_DECISION_RESULTS.md) · [Six-controller replays](Local/decision-compare-1/replay/comparison.html) · [Reserved validation panel](MOVING_MARK_PLAN.md#5-validate-speed-and-generalization-before-promotion)

## Why change the launch decision?

The [scheduler](python/rotating_contact.py) already compares launch, reduced power, active hold, reverse and glide. The [combined planner](python/contact_study.py) estimates a first intersection using a swept hull. The [learned contact predictor](python/contact_feedback.py) and [revised torus guidance](python/steering_decision.py) currently influence steering after the scheduler commits. At that point, the controller cannot select a later launch.

In [the 160° miss](Local/decision-compare-1/replay/761258855.html#K), the fish was still waiting at 4.30 s, with launch scheduled for 4.90 s. At 4.35 s it switched to immediate thrust. The selected geometry predicted a 1.81° gap to the paint. At the same exposure the learned contact estimate and tracker implied a **148.56° gap** at their estimated arrival. Physical contact occurred at 6.50 s, **160.05° off**. This was a planned launch with an estimated 1.87 m of stopping margin. Keeping the 4.90 s plan is an alternative to test in Unreal. Its outcome is unknown.

There is a catch. The learned contact location was only 5.3 cm from the ring axis. The estimated outer radius was 41.4 cm, so the modeled hole extended to about 23.2 cm. A direction derived from a point in that hole can be unstable. The earlier 0.12° figure measures agreement with the eventual contact **azimuth**. The full contact point was 33.96 cm off.

| At the original launch, tracking-only controller K | Scheduled gap | Learned gap | Predicted radial distance as % of outer radius | Actual first touch |
|---|---:|---:|---:|---:|
| [Horizontal torus, block 2](Local/decision-compare-1/replay/761258855.html#K) | 1.8° | 148.6° | 12.7% | Miss at 160.0° |
| [Horizontal torus, block 1](Local/decision-compare-1/replay/964042408.html#K) | 0.6° | 78.9° | 34.7% | Hit at 14.2° |
| [Vertical torus, block 3](Local/decision-compare-1/replay/852662678.html#K) | 0.6° | 24.3° | 72.6% | Hit at 10.2° |

Six of the eight K torus forecasts fell inside the estimated inner radius of 56% of outer radius. The table uses the first recorded feedback exposure from each [saved swim](Local/decision-compare-1). The scheduled gap compares the selected hull and paint directions. The learned gap compares the azimuth of `feedback.contact_m` with `sector_guidance.mark` rotated by the estimated angular velocity for `feedback.remaining_s`. These two forecasts use their respective arrival estimates. Only the final column uses the collision outcome. Neither a hard angle veto nor forcing every point onto the nearest surface is justified by these cases.

## 1. Run the forecast before launch without changing commands

* Factor the [observation builder](python/contact_telemetry.py) into a pure function. Evaluate the proposed command before setting `self.committed` in `ContactAim.guide`. Recheck the scheduled launch on its due tick even if the next normal three-tick planning update is later. Evaluate without modifying motor history, gaze, the existing plan or tracker memory.
* Use only rectified stereo, gaze, inertial motion, estimated current, calibrated motor response and past commands. Keep the learned weights, adaptive propulsion and eye controls frozen. No OpenCV. Use simulator poses, seeds, shape IDs, true rotation and collision callbacks only for scenario setup and offline scoring.
* First reproduce K's proposed launch, with its existing post-launch corrections, for the 16 development cases. Record the scheduled and learned arrival times separately. At each time compare paint and hull in the same target-centered coordinates. Record signed ring error, sphere angular separation, 3D position, surface validity, spread, observation age and remaining stopping margin.
* Add a replay marker at the last opportunity to wait. Show the current and competing plans, how much time is left to brake, and the measured result for the executed choice. Leave unexecuted outcomes unscored.

**Check.** With logging alone, reproduce the original commands and scores. Reproduce both the 160° miss and the 14.2° hit. Count invalid and missing predictions across successes, misses and timeouts.

## 2. Predict the earliest physical touch for each alternative

Keep the existing nine-second search capped by the remaining trial time. Use the cheap [schedule scan](python/rotating_contact.py) to shortlist immediate launch, the incumbent plan, the best reachable active hold and glide, and a distinct later paint pass if reachable. Refine only these finalists.

| Choice | Motion to simulate | What may go wrong |
|---|---|---|
| Launch now | Thrust, turn and adjust depth immediately | The fish may strike unpainted surface before reaching its aim |
| Wait | Brake toward zero speed, compensate for drift, then thrust | The moving object can hit the waiting fish |
| Glide | Cut propulsion, retain inertia, drag, current and steering limits, then thrust | Coasting can cross the surface or leave insufficient control |
| Later window | Keep a safe setup while the paint returns, then approach | The next pass may be too far away or too late |

1. Start each rollout from the same estimated pose, velocity, pending commands and actuator delay. Predict target translation, rotation, fish heading and hull motion together. Include the expected steering corrections during the approach. Keep reverse available for recovery and preserve collision and escape overrides.
2. Sweep the oriented hull throughout the entire trajectory, including braking and coasting. Score the **first** overlap even when it precedes the intended thrust. A free passage through the hole is no contact. Stop scoring a trajectory at its first unpainted touch.
3. Anchor each predicted point to a physical contact on that rollout. For a sphere, use an outward surface direction. For a torus, represent the angle around the ring and the angle around the tube. Keep distinct plausible contacts separate. Reject an unsupported point inside the hole and fall back to the swept estimate with wider uncertainty. A path with no crossing retains a no-contact outcome.
4. Use the revised binocular tracker before ranking torus candidates. If the predicted arrival changes, recompute target pose, hull intersection and paint at the new time. Propagate uncertainty in phase, center motion, timing and motor response together. Estimate the chance of **painted first touch**, including the possibility of no touch. The existing reach output estimates any contact.

**Check.** Test opposing sectors, angle wraparound, glancing contact, clean hole passage, moving targets crossing a hold, passive drift, delayed steering and unreachable windows. Verify that extra candidate evaluations leave the real controller state unchanged.

## 3. Learn what delaying a launch actually changes

The current network learned from committed approaches. A wait or glide changes the fish’s position and velocity by the time thrust begins. The delayed branches need separate validation.

* Start with **16 fresh matched cases × 3 choices = 48 development swims**. From the same prelaunch history, execute the immediate, best safe wait and best safe glide options in separate deterministic Unreal runs. Include later paint passes among the delayed choices. Record infeasible options explicitly and retain safety overrides. Check that images, sensors and commands match through the decision exposure.
* Compare measured first touch, time, heading and paint location against the forecasts. Use whole scenario blocks for splits. Score an early unpainted touch or timeout as a failure. Keep separate counts for missed targets and off-mark contacts.
* If delayed rollouts show systematic errors, expand to **64 cases × 3 choices = 192 swims total**, including the pilot. Train only a small correction conditioned on the proposed action, duration, expected launch state and subsequent steering. Mask impact labels on timeouts. Compare against the uncorrected physical forecast on held-out blocks. Keep the simpler version if the added model fails to improve prediction or calibration.

## 4. Choose and maintain a window

Rank safe options by estimated painted first-touch probability, then clearance, earlier contact and lower effort. Keep the incumbent when the estimated advantage is smaller than forecast uncertainty. Before launch, update estimates with each observation and re-evaluate on new evidence, shrinking stopping margin or the launch tick. Avoid switching repeatedly between similar windows.

If every option is weak, hold or glide only while safe and while another attempt remains possible. Preserve the last feasible approach and log forced launches separately. After commitment, keep adjusting aim. Reopen the schedule only if the planned touch becomes unreachable or unsafe and braking is still feasible. Do not extend the 16.75 s deadline.

**Check.** Log the winning reason, rejected alternatives, actual motor response, early touches, unnecessary delays and last-chance overrides. Show examples of each action the fish actually chose. Never force waiting or gliding to satisfy a usage quota.

## 5. Compare on new moving and rotating targets

Use four fresh blocks of horizontal and vertical spheres and toruses, with two standard and two varied motion and water regimes. Alternate controller order on one worker. Freeze all settings before the live test. Use the same post-launch steering in all four experimental arms.

| Configuration | Revised paint estimate before launch | Compare predicted contact across windows |
|---|:---:|:---:|
| K, existing post-launch tracker | No | No |
| Earlier tracking only | Yes | No |
| Contact comparison only | No | Yes |
| Both | Yes | Yes |

Add the frozen combined controller C as the independent reference. This gives **16 cases × 5 controllers = 80 live swims**. Keep all training, comparison and previously reserved validation blocks disjoint.

* Primary measure is the fraction of all attempts whose first physical touch lands within 25.71° of the rotating paint center. Report paired rescues and spoiled hits by shape, direction and water regime.
* Also report touches, timeouts, contact angle on shared touches, arrival and 3D position errors with coverage, invalid forecasts, premature contacts during waits or glides, window switches, and safety overrides. Separate genuine coasting and active station keeping from commanded modes.
* Profile observation receipt through motor issue, including ticks that rescore plans. Report pooled and per-swim p95, late decisions and planning time. K measured 79.76 ms pooled previously. Measure the full loop again against **85 ms p95**. Batch finalists and reuse shared forecasts if needed.
* Advance only a configuration that improves hits over both C and K, preserves contacts and per-shape hit counts, and meets the timing budget. Keep the existing default if evidence is inconclusive. For a qualifying candidate, use the [reserved 12-block panel](MOVING_MARK_PLAN.md#5-validate-speed-and-generalization-before-promotion) against timing-only L, then recheck stationary rotation, ordinary moving targets, pulses and reef collision avoidance before any promotion.

**First milestone.** Put the prelaunch prediction and alternatives in the replay. Establish whether the fish could have spotted the bad launch in time while preserving the successful course correction. Only live matched swims can show whether a different window actually wins.
