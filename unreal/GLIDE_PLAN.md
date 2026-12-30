# Learning when to glide

## 1. Enable and verify [done]

Joint stereo passage planners now include glide by default in training and evaluation, including resumed checkpoints. Use --no-glide to reproduce an experiment without it. The two historical factorial scripts explicitly freeze that earlier condition. Recorded replays use the original setting. The normal planner chooses freely among cruise, slow, glide, brake and reverse. Emergency recovery takes precedence.

All 230 tests passed. Two Unreal medium-pulse runs without a glide flag selected glide for 2 sphere ticks and 7 torus ticks. These runs verify availability only.

## 2. Collect approaches

On training reefs, vary entry speed, heading, weak current, target size and time until contact. Pair sphere and torus runs on looping, decelerating and pulsing tasks. Use seeded repeats with short randomized drive choices on background fish. Keep one visible fish free of exploration noise. Log commanded mode, measured motor response, estimated speed, gaze, steering, clearance, escape overrides and timestamps. Keep missed approaches as well as successful ones.

## 3. Learn from the consequences

Start with the existing stereo-only timing checkpoint. Freeze perception, body control and navigation weights. Fit a five-action timing head that explicitly distinguishes zero thrust from zero requested speed. Predict contact probability, time to approach and obstacle risk for each choice using observation history. Train on executed actions, mask forced recovery, and treat missed contacts as censored outcomes. Use simulator truth only for offline labels. Keep the current geometric clearance check and mandatory motor adaptation. Compare against the existing interpolation of four learned costs.

## 4. Add human examples

Follow HUMAN_PILOT_PLAN.md. Make released triggers request glide, B brake and left trigger reverse. Record sensor-view demonstrations and corrections, keeping pilots and reefs separated across splits. Evaluate the additional value of demonstrations separately.

## 5. Benchmark

Proposed first comparison uses 30 new reefs with both shapes, one moving and one timed case per shape per reef. Balance loops versus deceleration and minimum versus normal and slow medium pulses. Rotate controller order across reefs. Compare glide disabled, current glide and learned glide on the same frozen checkpoint and cases. This gives 360 swims before the human-data arm.

Report obstacle-free interceptions, exact first touches, misses, shared-contact timing error, obstacle contacts, glide duration, mode changes and p95 control latency against 80 ms. Pair results by reef and report uncertainty. Retain glide by default. Promote new timing weights only after demonstrated gains without sacrificing safety or the control budget.
