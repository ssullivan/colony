# Learning to recover and intercept rotating paint

## What counts as success

Maximize the probability that the **first physical contact** lands on the
paint. Among controllers with comparable accuracy, choose the faster one.
Keep Glimpse as the reference and current default until a candidate earns
promotion. Run each learned actor without help for its reported score.
Report any guarded hybrid separately.

The [first recurrent comparison](INTERCEPTION_MODELS.md#learning-high-level-steering-and-speed-together)
found lower recorded command errors with three memories, yet both networks
scored 0/10 on the same valid live starts where Glimpse scored 10/10.
The split model's mean one-second paint error of 46.4° exceeds the
25.71° painted half-angle. Fast cubes also expose failures of Glimpse
itself, so matching the teacher is an intermediate objective.

## What the fast cube trials change

Use the [stereo fitting trials](cube-stereo-fit.csv) as diagnostics. At
0.7 seconds per turn, two chosen paths predicted misses of 28.5° and
30.5°. Both predictions were within half a degree of the actual angle.
Start recovery earlier in such cases. Test braking and a return on the
next rotation against immediate steering, using Glimpse's corrective
commands on the learner's own observations. Record which interventions
actually improve first contact before using them as positive examples.

In contrast, seed 1135402058 hit 217 ms early. Train the rotation head
at several candidate contact times and predict a distribution over time
to first contact. Compare the same recurrent actor with and without
stereo fit features, including fit age and validity. Hide future contact
labels at inference and mask missing fits during training. Check the
first-contact score and time separately for each failure type before
reinforcement learning and capacity changes. Reserve fresh start
families for evaluation.

For the fastest cubes, compare the cost and live hit rate of searching
512 paths against a learned proposal network that selects 128. Use the
wider search to generate candidate commands on training families only.
Keep the physical first-contact check, score all interventions against
the same 85 ms budget and report deadline misses. Test an earlier
decision point for cases where even the wider search cannot reach paint.

## 1. Teach recovery on the learner's own trajectories

1. Start with the split GRUs (64 target, 64 paint, 32 body) and retain
   the single GRU as a control. Freeze vision and the motor pilot.
   Check live versus recorded features, reset memory at each swim and
   verify command replay before adding a recording to the dataset.
2. Audit the existing 20 scored mentor-labelled swims (14,678 ticks,
   nine timeouts). They come from earlier evaluation starts at 1.1, 6.8
   and 22.1 s per turn. Keep them as diagnostics under the current split.
   Five more scored swims lack mentor labels. Exclude these and all
   geometry-rejected panels from recovery supervision.
3. Generate fresh training starts on all five shapes at training periods.
   Run Glimpse in parallel on the learner's observations. Save its
   bounded proposal before the learner overrides it, its hold decision,
   the actual action, escape mask, timing, tracking confidence and
   prefix observations. Teacher commands are targets only. Verify the
   teacher can correct representative deviations by handing it control
   in separate recovery trials.
4. Use dataset aggregation (DAgger). Begin with short learner-controlled
   segments during approach, braking and final steering. Extend to full
   swims as recovery improves. Include slow waits, overshoot, target loss,
   reappearance and premature acceleration. Mix clean demonstrations with
   recovery windows and retain enough prehistory to warm the GRUs.
   Mask escape commands and unavailable contact labels. Do not downweight
   a valid corrective command just because the learner later failed.
5. Compare imitation alone, recovery training, and a guarded fallback.
   Track reacquisition time, speed disagreement during holds, timeout
   rate, first-touch hits and teacher interventions. Review synchronized
   eye views, heading, speed requests, measured speed and visibility.

**Proposed gate** — On identical unseen starts, halve the original
timeout rate and reduce premature acceleration during teacher holds.
Require more unassisted painted hits than the imitation baseline, including
on slow rotations. Repeat across three training seeds before scaling up.

## 2. Predict the paint at first contact

1. Separate translation of the object from rotation of the mark in an
   ego-motion-compensated frame. Use the stereo track, inertial measurements,
   observed normal or ring azimuth, axis, signed angular velocity,
   time since last sighting and uncertainty. Test super-resolution cues
   only as a paired input ablation with measured latency.
2. Compare direct vector prediction with an analytic rotation of the last
   reliable mark plus a learned phase correction. Encode phase with sine
   and cosine. Predict uncertainty through occlusion and update it when
   paint reappears. Represent the torus sector around its tube separately.
3. Predict time to first touch for advance, wait and glide choices.
   Evaluate the mark and predicted hull contact direction at each candidate
   time, including intervening cube corners, spikes and rims. Use realized
   contact time only for training and diagnostics. Score counterfactual
   actions only after a separate rollout or in a validated simulator.
4. Report median and 90th-percentile angular error at 0.25, 0.5 and 1 s
   and at predicted contact. Separate timing error from rotation error
   with an offline comparison at the actual touch time. Check probability
   calibration by predicted confidence, shape and blackout length.

**Proposed gate** — Beat both the direct prediction head and constant-rate
forecast on held-out contact-angle error. Target median error below 12°
and 90th percentile below 25.71°. Require better live accuracy without
increasing slow-target timeouts. An accurate mark forecast alone cannot
guarantee that the hull reaches it.

## 3. Optimize first touch and elapsed time

1. Initialize recurrent PPO from the recovery checkpoint. Keep the auxiliary
   forecasts and a decaying teacher loss. Train GPU batches on a surrogate
   validated against Unreal contact geometry, motor delay and occlusion.
   If its policy rankings disagree with Unreal, use actual simulator
   rollouts for policy optimization and recalibrate the surrogate.
2. Stop at the first physical touch or timeout. Start with +1 for paint,
   −1 for a miss, collision or timeout. After accuracy stabilizes, charge
   up to 0.1 for elapsed time on successful swims, normalized by the
   episode budget. Use undiscounted episodic returns so waiting for a
   slow mark stays preferable to an early miss. No credit for later touches.
3. Compare pure imitation, PPO with accuracy only, and PPO with time cost.
   Track time on mutually successful starts, timeouts and failure-penalized
   time on all starts. Check for immediate collisions, waiting forever
   and gains that disappear with real motor latency.

**Proposed gate** — Improve unassisted hit rate over the recovery checkpoint
on matched validation swims. Accept a time optimization only when hit rate
is preserved and paired time improves. Inspect regressions per shape.

## 4. Test capacity after recovery improves

Compare the original split model with 96/96/48 and 128/128/64 GRUs,
using 192 and 256 fusion units respectively. Include a shared GRU with
similar parameter count. Keep training examples, updates, splits, seeds
and reward schedules matched. Log parameter count, GPU time, memory and
end-to-end control latency on the deployment machine. Keep the smallest
model that sustains the gain within the measured control budget.

## Validation and promotion

- Reserve entire starting families (including shape offsets), rotation
  periods and blackout patterns before training. Never select a checkpoint
  on the final test. Prior evaluation starts used for design are regressions.
- Cross torus, spiky sphere, cube, octahedron and cylinder with both spin
  signs, horizontal and vertical translation, randomized phase and tilt.
  Include very fast, ordinary and very slow turns, unseen periods and
  prolonged blackouts. Use 0.1 s period increments supported by the worker.
  For slow turns allow at least three full rotations plus approach time.
  Verify the worker, pilot and scorer all use the same horizon.
- Start with a 60-swim screen per actor (five shapes × three periods ×
  four balanced starts). Expand finalists to at least 1,000 new paired
  swims, with at least 100 per shape and dedicated speed and occlusion
  breakdowns. Count all valid timeouts. Publish rejected counts and reasons
  separately, preserve geometry tolerances and rerun invalid groups after
  investigating the cause. Verify exact motor replay.
- Proposed deployment target is at least 99% painted first touches overall
  and 95% in each predeclared shape, speed and occlusion group. Report
  confidence intervals clustered by starting family and paired differences
  against Glimpse. Require no material accuracy regression in any group.
  Expand undersampled groups before claiming reliability. Promote the
  winner as the default and publish paired successes and failures with
  stereo cameras, forecast uncertainty and movement graphs.
