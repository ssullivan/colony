# Plan for rotating and pulsating target interception

## Status after phase 3

The combined controller is now the rotating-target default by user choice. The active p95 control budget is 85 ms. The original plan and its proposed promotion criteria below document the earlier experiment. See [live results and commands](ROTATION_RESULTS.md).

## Goal and baseline

Improve the first physical contact while preserving the hybrid fish's moving-target performance. Freeze the [hybrid checkpoint](python/runs/school-1798556952534389800/latest.pt) and its [selector](python/runs/hybrid-2/selector.json) as the main control. Keep the earlier full-resolution fish as a secondary reference. Keep the current default unchanged during the study.

The [last comparison](HYBRID_RESULTS.md) recorded 14/16 moving catches, 0/8 rotating marks and 0/6 correctly timed pulses for the hybrid. It touched four rotating spheres and five pulses. It had zero obstacle impacts. Control p95 was 76.44 ms overall and 80.54 ms on moving trials. The moving result needs a fresh-seed check.

Use only the two eyes, measured gaze, estimated body motion, command history, onboard timing and the requested task. Keep adaptive propulsion, currents, gliding and the existing full-resolution acquisition handoff. Keep OpenCV out. Reserve Unreal geometry, motion parameters, impact points, true pose and seed identifiers for offline labels, verification and scoring.

## 1. Reconstruct the misses before changing the controller

Use the existing V and H recordings in `Local/hybrid-spin-1` and `Local/hybrid-pulse-1`, plus logged decisions in the open and reef blocks. Trace the final four seconds before first touch and the closest approach on timeouts. Align camera exposures, the applied motor command, estimated control delay, physics updates and the first collision event. Preserve the physical scoring in [Swimmer.cpp](Source/Colony/Swimmer.cpp).

* Display both eyes, accepted and rejected outlines, estimated patch direction or pulse radius, uncertainty, last sighting, stopping distance, predicted contact point and selected launch window. Draw simulator truth only in the offline viewer.
* Separate errors in perception, rotation or pulse prediction, body trajectory, and first contact. Log why guidance ended. [SurfaceAim](python/surface_aim.py) checks center age separately from patch age. Its history clears after a gap over five ticks when a new sighting arrives. The 2.5 s extrapolation ceiling is only one possible loss mechanism.
* Verify two failure cases with deterministic tests. When an action changes to wait, recompute its trajectory, arrival time and aim. When a sphere grows into a coasting fish, the first crossing may precede the intended touch even if the fish has not reached the requested radius.
* Profile perception, planning and actuation separately. Establish timing on the same hardware with no concurrent training. Skip redundant computations and reuse rollout arrays only after measuring them.

**Deliverable** — a replay timeline for each miss, tests reproducing stale arrival times and early surface crossings, and a baseline timing breakdown. Replays can check estimates along a recorded path. Changed actions require new live swims.

## 2. Predict through loss of sight

Start with the rotating mark. Median direction error fell to 8.78 degrees on accepted fixes, yet the last fix preceded contact by a median 3.025 s. Three of the four hybrid touches had no active patch guidance at impact.

1. Keep separate estimates for sphere center and mark direction. Fit a rotation axis, angular rate and phase from timestamped stereo fixes in a common stabilized frame. Track a small set of plausible rotations when an arc is ambiguous. Include a stationary or unknown-motion case.
2. Weight updates by binocular agreement, contour reliability and consistency with recent motion. Propagate uncertainty through occlusion and odometry drift. Predict visibility and the next appearance on the near side. Reacquire against the predicted region, widen search when predictions fail, and reset on convincing evidence of a new target.
3. Compare the existing tracker, a longer fixed timeout alone, and uncertainty-aware memory. Replay masked arcs lasting 0.25, 1, 2.5, 3.5 and 5 s. Include dropped frames, deceptive edges and rate or direction changes. Score forecast error at several horizons, time to reacquire, false fixes and how often a confident prediction misses the mark.

**Gate** — advance a memory model only if it improves held-out predictions through long gaps without increasing confident mistakes. Keep uncertain memory available for search even when it cannot justify launching.

## 3. Choose a reachable contact window

Use the existing nine-second prediction horizon, limited by time left in the swim. Compare immediate thrust, delayed launch, glide, brake, reverse and lateral repositioning. Include simultaneous steering and depth changes. Forecast body motion, delay, current, stopping distance and coral clearance. Reuse the existing planner options wherever possible.

* Predict the earliest hull contact along each candidate path. For rotation, compare the predicted surface normal at that point with the predicted mark at the same time. Score the probability of landing inside the 25.71-degree cap. The current direction from sphere center to fish is only an approximation to the eventual impact direction.
* When a safe hit is unlikely, brake before reaching the estimated stopping boundary. Hold a safe viewing distance, deliberately reacquire, or reposition for the next pass. Penalize timeouts and indefinite waiting. If a collision is already unavoidable, choose the safest attainable trajectory.
* Keep a feasible launch time while updating aim each step. Replan if the window becomes unreachable, uncertainty grows too large or a safer route is needed. After any action change, regenerate the associated arrival time and contact point. Log wait duration, cancellations and the final reason for launch.
* Run a four-way comparison with the same frozen weights and seeds. Test the current hybrid, memory alone, contact planning alone, and both together. Include a regression check on ordinary moving targets.

## 4. Apply first-contact prediction to pulses

Estimate center, changing radius, phase, amplitude, period and uncertainty from stereo observations. Predict apparent size changes due to the fish's own approach separately from physical expansion. Use the radius forecast at every simulated step in [the timing planner](python/capable_planner.py). Reject a path if the expanding surface touches the fish before the selected window.

Test minimum radius first (20 cm), followed by medium (31.25 cm), including the expanding and shrinking crossings. In training vary phase, period, distance, drag and delay. Verify which size windows are physically attainable at the simulator's update cadence before using randomized cases for exact scoring. Keep the original evaluation tolerance of 0.001 cm and the first-touch rule. Report signed early or late error, near misses and no-touch trials separately. A later or nearly correct touch earns no success.

## 5. Train selectively and verify live

First test the planner with frozen weights. If the replay and live diagnostics show a systematic timing bias, collect new sensor-only approaches and train a small residual arrival-time or contact-probability head. Include early collisions, missed launches and timeouts. Keep the vision, body and selector frozen. Isolate any further world-model updates in a separate comparison. Split data by complete trajectory and reef seed, keeping both eyes and all correlated frames together.

Use the original 30 pairs for regression only. For confirmation, reserve three fresh matched panels of 16 moving, 8 rotating and 6 pulsating cases each. Alternate arm order. Match geometry, target paths and water conditions within each pair. Keep deadlines of 10.75 s for moving and pulse tests and 16.75 s for rotation. Retain both axes and spin directions, sphere and torus paths, open water and coral. Run additional variable-motion stress tests separately.

**Proposed promotion criteria**

* More exact rotating hits and more exact pulse contacts than the frozen hybrid across fresh panels, with gains repeated in at least two panels per objective. Show minimum and medium separately.
* Preserve paired moving catches and collision avoidance. Report gains, losses, timeouts and obstacle impacts by case. Treat small or inconsistent differences as inconclusive.
* Meet 80 ms control p95 in each task family as well as overall. Report the fraction over 80 ms. Reject a faster candidate if physical outcomes regress.
* Keep the default unchanged until the checks pass. Save every candidate separately with parent hashes, training seeds, test commands, replay data and paired results.

**First implementation milestone** — finish phases 1 and 2, then run the rotating four-way comparison in phase 3 before training a decision head or changing the default.
