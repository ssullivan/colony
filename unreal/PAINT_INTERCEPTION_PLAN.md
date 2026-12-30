# Learning where to touch a moving sphere

Proposed experiments for the autonomous fish. Keep the normal launch path unchanged.

**First question.** When the fish is about to miss, could a small turn put its first contact on paint at the same requested speed? Test this before changing how the fish accelerates or waits.

The [pursuit fish](PURSUIT_RESULTS.md) reached eight of eight moving spheres and hit five marks. Its misses were 25.88°, 28.64° and 37.87° against a 25.71° limit. The sample is small. It motivates testing finer steering, but the angles alone cannot tell us whether timing, aim or both caused a miss.

## Establish the comparison

- Freeze the pursuit configuration and weights from the [reproduction guide](python/autonomous/EXPERIMENTS.md#learn-to-intercept-a-moving-sphere). Replay the published swims to check compatibility. Use those cases only for diagnosis.
- Keep the current assumptions of open water, known sphere radius, centered eyes, level start at rest and lateral or vertical motion at fixed forward depth. Keep the pilot, motor delays, emergency checks and independent first-contact scorer.
- At runtime use only camera history, measured body state and previous commands. Keep simulator geometry, motion parameters, future observations and contact labels outside the actor. No teacher, route search or candidate scoring during a swim.
- Split by scenario family before generating variants. Keep reversed spins, opposite starting phases and all branches from one approach together. Reserve separate training, development and untouched confirmation families.

## 1. Predict first contact in shadow mode

**Deliverable.** A replay report showing what the fish could predict 2, 1, 0.5 and 0.25 seconds before contact, and how often it predicted contact on swims that timed out.

1. Audit [capture](python/autonomous/capture.py) and [trial scoring](python/autonomous/pursuit_trial.py) for synchronized exposure, request, executed command and physical contact times. Verify which body part touched first. If logs lack the surface point or paint direction at contact, add scorer-only telemetry and collect new swims.
2. Label each observed prefix with contact by the deadline, remaining time to touch, and the unit vectors from sphere center to first touch and to paint center at that instant. Express both in the same stabilized frame. Mask time and geometry losses on timeouts. Keep timeout examples for contact classification.
3. Train a small predictor using the [pursuit forecast](python/autonomous/pursuit.py), [paint history](python/autonomous/paint.py), body motion and current request. Predict outcomes assuming the frozen fish continues swimming. A prediction from this dataset cannot establish what a different command would do.
4. Compare against constant closing speed and a center-directed approach using the existing timing forecast where applicable. Report absolute timing error, angular error for each vector, signed horizontal and vertical miss, and calibration of predicted hit probability. Weight swims equally.

**Gate.** Replaying with prediction enabled must preserve every command. Require better held-out contact-direction estimates than the center-directed baseline at both 1 and 0.5 seconds before using them for steering. If estimates fail, isolate paint tracking, range and body drift separately.

## 2. Steer toward the moving paint

**Hypothesis.** The fish can shift its contact point sideways or vertically while the existing [timing network](python/autonomous/timing.py) continues to choose speed.

1. Forecast the paint's radial direction at the same future times as the sphere center. Combine center plus radius times direction to locate the moving patch. Train through gaps in visibility and camera turns. Record uncertainty and whether the patch faces the approach.
2. Collect matched training swims that perturb pitch or yaw briefly in either direction, plus an unchanged control. Replay the same prefix and verify matched state before branching. Run each branch through first touch or timeout. A path to the far side that clips unpainted surface first is a miss.
3. Train a bounded correction to [Pursuit.rates](python/autonomous/pursuit.py) from those outcomes. Begin at zero correction. Reduce authority when the forecast is uncertain and preserve existing reacquisition when observations disappear. Keep the speed model frozen and log actual speed changes caused by steering.
4. Compare unchanged pursuit, correction with center and body inputs alone, and correction with paint forecasts. Add the contact predictor as a separate ablation. Hide only the correction's paint inputs so the original speed controller retains its measurements.

**Gate.** Advance if the full fish gains more paired hits than it loses on moving development cases without increasing timeouts or reducing fixed-target hits. Inspect rescued and spoiled swims side by side. If accuracy improves only offline, check whether corrections changed the first-touch point.

## 3. Learn the final strike

Freeze the best steering policy. Start with the last second of predicted travel. Collect matched short bursts, speed reductions and unchanged requests at several approach speeds. Include both motor delay stages at 20 Hz. Use estimated time remaining to activate the learned adjustment, never the recorded future contact time.

Train for painted first touch. Use angular distance to distinguish near misses during training and track effort and elapsed time separately. Compare steering alone against steering plus speed adjustment. Measure premature hull contacts, overshoots, late reversals and timeouts. Retain the strike only if it passes the phase 2 live gate. Refresh contact calibration on the new policy's trajectories.

## 4. Learn when to ambush or reposition

Select training cases where the next visible pass is difficult but another pass fits within the deadline. Compare direct pursuit with three demonstrated alternatives.

| Behavior | What to test |
|---|---|
| Ambush | Reach a future crossing point early and slow down outside the collision envelope. |
| Shadow | Match the center's sideways motion before closing the remaining gap. |
| Reposition | Arc toward the side where paint will emerge or let a poor pass go by. |

Train a recurrent actor to choose from observed outcomes. Log when it commits, changes its mind or loses sight of the target. Compare against the best direct approach on both difficult cases and an unfiltered panel. Reject gains that depend on extra time or repeated aborted approaches.

## Live evaluation and release

Proposed starting sizes are 48 moving and 16 fixed development families, then 96 moving and 32 fixed fresh families for confirmation. Balance movement axis, spin direction, familiar and unfamiliar periods, and initial visibility. Alternate controller order under identical target and water settings. Lock checkpoints and the panel before confirmation.

- **Primary outcome** — unassisted painted first touch within 25.71° and 16.75 seconds, counting every assigned swim. Report moving and fixed results separately, including paired gains, losses and a 95% interval for the hit-rate difference resampled by family.
- **Guardrails** — report reach rate, timeouts, overrides, contact angle, time to touch, effort and control latency. Target p95 below the 50 ms tick and report every overrun. Verify deterministic replay, reset isolation and absence of privileged inputs.
- **Decision** — keep the candidate experimental if the moving improvement remains uncertain, fixed hits decline, timeouts rise or checks fail. Compare the final candidate with both frozen pursuit and the strongest simpler variant. Any change to the normal controller needs a separate comparison against that controller.

**First work item.** Reconstruct one hit, one near miss, one wider miss and one historical timeout. Produce a time-aligned table of predicted center, observed paint, requested motion, actual first contact and missing fields. Use that audit to decide which new recordings phase 1 needs.
