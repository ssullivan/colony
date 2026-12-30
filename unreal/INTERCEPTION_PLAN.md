# Interception improvement plan

## Goal and baseline

Improve physical first-touch timing and moving-target interception without sacrificing reef clearance or the 80 ms p95 control budget. Preserve the previous and multi-opening checkpoints. Use the multi-opening fish as the next baseline. Keep motor adaptation enabled. This is a proposal for the next experiments.

The new fish cleared all 80 ridges without a recorded coral impact. Across six moving conditions it caught 27/48 targets, compared with 15/48 previously. The same eight reefs recur. Rectangular paths regressed from 3/8 to 2/8. The fish touched 14/24 pulsating targets and timed 0/24 correctly. The previous fish timed 1/24. These fish were trained for proximity. Timing was only a scoring rule.

## 1. Improve the measurements first

* Save timestamped, per-eye candidate centers, contours, identity confidence, disparity uncertainty, measured gaze and estimated body motion. Preserve capture and command timestamps separately. Use the calibrated warped projection. Separate eye rotation and body translation from apparent target motion.
* Fuse left and right bearings with confidence-weighted stereo range into a 3D track in the local map. With weak disparity keep a distribution over depth along the ray. Replace the fixed 6.8 m plane when stereo or parallax provides a reliable estimate. Downweight implausible jumps, maintain alternative identities during occlusion and reacquire by appearance plus predicted bearing. A predicted location must never become its own measurement.
* Estimate physical outer radius separately from distance using angular extent and stereo range. Track the torus rim independently of its hole. Inflation at fixed range must not imply approach. Test with stationary pulses, rigid targets approaching the camera, gaze shifts and negative examples.
* Report observation coverage, false locks, transverse and range errors, and uncertainty calibration before evaluating future motion. Use simulator positions, actual radii, contact logs and route masks only for offline labels or scoring. Split by reef, trajectory and appearance before fitting.

## 2. Estimate an approximate movement vector

Every control step publish position, estimated 3D velocity in m/s, speed, direction, covariance, update age and identity confidence. Fit velocity robustly over several recent time-stamped observations. If depth is uncertain, give the planner an angular movement vector with a range interval. If speed is below its uncertainty, report unresolved direction. During visual loss propagate uncertainty and shorten the reliable horizon.

## 3. Predict multiple futures

Use a small interacting multiple-model filter with shared position and velocity coordinates. Update hypothesis probabilities from the likelihood of each new observation under predicted measurement uncertainty. Keep a small probability of switching modes. Compare against stationary, last-vector and existing 300 ms lead baselines.

| Hypothesis | Expected behavior |
|---|---|
| Steady | Propagate at approximately constant velocity, including near-zero speed. |
| Acceleration | Increase speed along the movement vector with a bounded rate. |
| Deceleration | Reduce speed and clamp at zero. Require new evidence before reversing. |
| Turn or abrupt change | Separate perpendicular acceleration from speed change. Allow a new vector after a corner or reversal. |

Return separate trajectories and uncertainty at 0.1, 0.3, 0.6 and 1.2 seconds. Keep distinct paths through turns so averaging cannot create a fictitious route through coral. The offline prototype in `python/motion_bank.py` performed worse than the current lead at 300 ms in all six conditions. Retain it for diagnostics only. Require improved prediction and useful observation coverage on held-out swims before integration.

## 4. Give the planner an optional timing objective

Proposed options are `--objective pursuit` (default), `--objective touch` and `--objective timed-touch --size minimum|medium`. Medium accepts both growing and shrinking crossings unless a task specifies a direction. The desired event is a task instruction. The controller never receives the actual period, phase, upcoming path or time of contact.

1. Infer pulse period, phase, extrema and uncertainty from a rolling history of estimated physical radius. Predict the next two valid windows and update them on every reliable observation. For long periods, maintain this event schedule beyond the short motor rollout.
2. Roll out the fish's learned dynamics with simultaneous turns, depth, sideways motion, thrust, braking and reverse. Account for measured actuator delay, currents, perception latency, hull extent and the goal surface. For the torus, entering the hole alone does not count.
3. Estimate the probability of first surface contact in each window. Reject unsafe paths first. Then maximize timely contact and penalize early touches, missed windows, excess effort and lost visibility. Brake or wait at a safe distance when early. If late, aim for the next cycle. If uncertain, gather another observation before committing.
4. Train with a continuous timing error signal and increasingly narrow windows, for example ±250, ±100 and ±50 ms. Preserve the strict simulator first-touch metric at every stage. Record early, late, missed, correctly timed and coral-contact outcomes separately. Never reward remaining in contact.

## 5. Test each change independently

1. Freeze both fish and replay the same sensor recordings. Compare present localization, movement vector, predicted positions and time-to-contact error. Include missed observations. Test the four prediction modes individually and as a mixture.
2. Compare improved localization alone, then motion prediction, then travel-time planning, then optional timing. Use paired seeds and identical budgets. Train on straight, accelerating, braking and turning examples with randomized visibility, phase and pulse periods. Hold out abrupt corners, mixed movements and unfamiliar periods.
3. Repeat the eight original reefs for regression. Then use at least 30 new reefs, both shapes on each reef and multiple initial phases. Randomize trial order and report paired intervals clustered by reef. Compare rigid and pulsating targets with both objectives to isolate timing from physical reachability.
4. Benchmark CPU and GPU on identical recorded stereo batches of one. Record warm p50/p95/p99, deadline misses, GPU synchronization and transfer cost, memory, power and sensor-to-command latency. Test GPU-resident preprocessing and inference separately from CPU planning. Validate numerical agreement and follow up with live swims on the intended robot hardware. The present PyTorch build is CPU-only. Unreal uses the RTX 3070 for rendering. The current pulse runs already exceed 80 ms p95, so profile before adding compute.
5. Promote only after paired tests show better interception and timing with no increase in coral contacts or loss of clearance, and p95 within 80 ms per condition. Report negative results and keep rollback checkpoints.

## 2026-12-28 experiment

The [stereo interception pilot](STEREO_INTERCEPTION.md) implemented the optional controller and measured it over 76 paired trials. Keep the prior controller as the reference. The candidate missed the timing and latency gates. The pilot used a shared motion state, learned center and radius estimates, one representative aim and synthetic first-contact supervision. Full contour segmentation, multi-identity tracking, independent motion filters, per-component closed-loop ablations and testing on real robot hardware remain follow-ups. See the [control performance plan](CONTROL_PERFORMANCE_PLAN.md) for accuracy and safety checks.
