# Interception improvement plan

## Objective and evidence

Increase first physical touches in the same 215-step open-water window while keeping gap-only memory, adaptive motor control, glide and a control p95 below 80 ms. Keep the timing fish as the default during development. Freeze the two expert controllers and the visual and motor networks for the initial comparisons.

In the [52-pair trial](OPTIMIZED_REPLAN_RESULTS.md), timing won on spheres (20/30 versus 12/30) and replanning won on toruses (16/22 versus 9/22). Both scored 3/6 on accelerating spheres. Replanning gained all four extra accelerating touches on toruses (4/6 versus 0/6). Looping spheres reversed between the two prior runs, so motion type alone is a weak starting rule.

Choosing timing on true spheres and replanning on true toruses would retrospectively give 36/52. This is a post hoc calculation using labels, not a measured policy or an upper bound on all strategies. Actual decisions must use the fish's estimates. Simulator labels, seed, path ID and exact shape stay out of policy inputs.

## 1. Diagnose the misses and verify the selector inputs

- Join the two previous paired archives by seed within each run. Keep correlated frames, mirrored repeats and identical target paths together when splitting data. Reserve new trajectories for final testing.
- For each miss, review the last two seconds before closest approach. Score stereo loss, wrong surface selection, target forecast error, fish trajectory error, early or late arrival and lateral miss. Count horizon-limit selections and changes of aim. Allow ambiguous and overlapping causes.
- Plot detection confidence and ring score from the two eyes against time to first reliable shape estimate. Measure how often shape switches near contact. Separate false ring estimates from missed rings.
- Check that parallel drive prediction preserves both controllers' outputs on recorded sequences. Use the same scheduling and speed implementation for every live arm.

## 2. Build a low-cost visual selector

- Accumulate binocular ring evidence only on accepted stereo fixes. Weight by confidence, reject strongly disagreeing eyes and require persistent evidence before switching. Hold the last reliable choice during brief gaps and reset when the track expires. Fall back to timing for unfamiliar or ambiguous shapes.
- Maintain causal histories for both planners, including previously issued goals. Evaluate only the chosen self-motion correction. Keep all safety, gaze and gap-only memory behavior common. Record choice, confidence, switches and control time.
- Replay the selector on archived observations to measure reliability, switch frequency and cost. A replay cannot score a new controller's physical touches. Test transitions, occlusion, stale evidence, episode reset and independence from privileged metadata.
- Run paired live development swims against both frozen controllers with matched seeds and randomized order. Include accelerating toruses, accelerating spheres, looping spheres and zigzags. Use these swims to detect harmful switching and decide whether a more complex selector is worth testing.

## 3. Improve the final approach

- If the simple selector leaves substantial misses, use the phase 1 diagnostics to choose a targeted change. For early or late arrivals, score surface clearance over a short time window around the predicted encounter. Include relative velocity, heading, acceleration, turn limits, braking distance, coast and uncertainty. Penalize plans that repeatedly defer contact to the end of the horizon.
- For steering misses, compare planned and attainable turns. For tracking losses, evaluate fixation and reacquisition separately. Change one component per experiment.
- If the preferred planner varies reliably within a shape, train a small selector on paired outcomes from development swims. Use pre-choice sensor history from a shared initial policy, including short-term acceleration, bearing change, closing speed, estimated range and uncertainty. Collect matched branches for later choices rather than labeling divergent states as interchangeable. Freeze the experts. Compare against the simple selector on separate development cases. Retain the simpler approach if tied.

## 4. Confirm and promote

- Lock one candidate and the evaluation criteria before testing. Use 120 new paired cases as a proposed starting panel, 12 per shape and movement combination. Vary phase, speed, direction, distance and zigzag geometry. Verify distinct actual trajectories before scoring. Use the same weak current and trajectory for both fish, alternate order, and exclude development cases.
- Score first physical contact, paired gains and losses, time to touch, closest surface clearance, tracking gaps and control p50/p95/p99 plus fraction over 80 ms. Report balanced results, both shapes, accelerating targets, looping spheres and zigzags. Give a paired confidence interval for the overall change. Keep failed swims in the denominator.
- Proposed promotion gate: at least five percentage points higher overall contact rate with a paired 95% interval excluding zero, no lower observed rate for either shape, accelerating targets or looping spheres, and p95 below 80 ms. Treat an inconclusive result as a reason to keep the current default. Verify regression tests and repeat on a new panel before wider reef use. Reef collision avoidance requires its own evaluation.

## Deliverables

Produce a miss breakdown, matched replay examples, a reproducible trial manifest, per-case contacts, latency report and explicit default decision. No policy or checkpoint changes are part of this planning step.
