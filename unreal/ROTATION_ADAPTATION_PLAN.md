# Learning unfamiliar rotation speeds

See the [implementation, pilot results and reproduction commands](ROTATION_ADAPTATION_RESULTS.md).

Can the independent fish hit a rotating mark more often after seeing an unfamiliar spin, and does that improvement survive a restart? Test these questions separately. Keep the experiment opt-in and leave the default planner and original checkpoints unchanged.

## 1. Measure what the frozen fish already does

Start from the [pursuit comparison](PURSUIT_RESULTS.md) with the same steering, pursuit and timing weights. Record checkpoint hashes and timing architecture. [Arrival](python/autonomous/timing.py) already refreshes 29 alignment predictions every decision using seven seconds of history. Only the optional Sweep branch explicitly estimates phase and rate. Check the loaded branch before designing a correction.

Add a test-only spin schedule to [SpinTarget](Source/Colony/SpinTarget.h). Integrate signed angular speed so a speed change preserves the current paint position. Use the same orientation for rendering and contact scoring. Leave center motion independent. Verify that an omitted schedule reproduces existing poses and scores. Keep schedule, seed and true pose out of policy inputs.

| Panel | Seconds per revolution | Question |
|---|---|---|
| Familiar | 3, 6 | Does previous performance hold? |
| Within randomized training range | 4.8, 5.6, 6.4, 7.2 | How well does the current fish interpolate? |
| Outside training support | 2, 4, 10 | What fails on fast, intermediate and slow turns? |
| Mid-swim change | 6 to 4 and 4 to 6 at 2.5 s | How quickly does it recover in either direction? |

Run fixed spheres first, then moving spheres. Pair controllers on identical scenarios. Balance spin direction, tilt, starting phase, water and motion axis. Reserve disjoint seed families for training, development and final scoring. Hold back 2.5 and 8.5 seconds entirely from updates to test transfer. Start with eight development cases per condition to check instrumentation. Freeze the final sample size before evaluation using the pilot's paired disagreement rate.

## 2. Learn from prediction errors during a swim

1. Save timestamped forecasts before seeing later frames. Match predictions to later [paint measurements](python/autonomous/paint.py) at the correct simulated time and in the same reference frame. Start with 0.5, 1 and 2 seconds. Test timestamp alignment on synthetic arcs.
2. Compare predicted alignment with the observed facing component reconstructed from the two transverse components only when the sign is unambiguous. Reject poor detections. A missing mark is unknown. Log usable observation counts and gaps. Visible samples favor front-facing paint, so evaluate full-cycle accuracy separately using simulator truth offline.
3. Fit a small bounded correction to phase and rate from recent residuals, keeping network weights frozen. For a direct forecast head, fit a time shift and stretch inside the available curve instead. Require multiple consistent observations across an arc. Reduce confidence after conflicting evidence or long gaps and fall back to the original forecast when uncertain. Clear corrections on reset or target change.
4. Feed the corrected curve to the existing speed head. Keep pursuit, steering and motors fixed. Compare against the frozen fish on identical recordings first, then in live swims where speed changes the observations. Check that disabling correction reproduces baseline commands.

Report recovery time from the change and from the first usable sighting afterward. Count swims ending before recovery separately. For slow spins, run longer observation-only trials to distinguish insufficient evidence from a poor estimate. Keep the live contact deadline unchanged.

## 3. Retain learning between encounters

After each training block, update a separate small timing adapter offline using recorded observations and delayed prediction errors. Mix familiar and unfamiliar swims, include misses, and balance by swim so long timeouts cannot dominate. Save versioned weights, parent hash, data split and validation scores. Never write over the baseline.

Compare frozen, within-swim correction only, saved adapter only, and both together. Restart the process and clear all history before testing fresh targets at previously encountered speeds. Score the initial approach separately to see whether saved learning helps before new corrections accumulate. Then evaluate the reserved speeds with updates disabled. If forecasts improve but contact does not, test retraining the speed head as a separate experiment.

## 4. Decide whether to keep the change

Use first physical touch within 25.71 degrees of the mark by 16.75 seconds as the primary outcome. Count timeouts as misses. Report paired hit differences with 95% intervals resampled by scenario family, contact angle, timeouts, arrival time, forecast error by horizon, overrides and control latency. Report fixed and moving results separately.

Proposed acceptance criteria for the experimental checkpoint

- Improve unfamiliar-speed hits by at least 10 percentage points over frozen control with the paired interval above zero.
- Demonstrate retention after restart against the same controller without saved learning. Report transfer to reserved speeds separately.
- Keep familiar-speed losses within 5 percentage points and 95th percentile control time below the 50 ms tick budget. Expand testing if the familiar-speed interval cannot rule out a larger loss.
- Verify deterministic replay, reset isolation and rollback to the original checkpoint. Keep inconclusive candidates experimental.

First deliverable is a reproducible baseline report with per-speed results, visibility coverage and replay tests. Use it to decide whether the first limitation is sensing, motion prediction or speed selection before training new weights.
