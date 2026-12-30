# Learning to plan with Colony's existing world model

The [visual steering follow-up](VISUAL_STEERING_RESULTS.md) tests the first learned turn head with direct detector measurements.

The experimental code covers phases 0 through 5. See the [run guide](python/autonomous/README.md), [baseline results](PHASE0_RESULTS.md), [training instructions](python/autonomous/TRAINING.md), [first student results](PHASE1_RESULTS.md), [independent experiments](python/autonomous/EXPERIMENTS.md) and [live comparison](AUTONOMOUS_RESULTS.md). The trials did not establish reliable autonomous control. The existing controller remains the default.

## Objective

Teach the fish to choose its approach, steering, speed, timing and commitment from experience. Start with painted first contact in open water. A successful autonomous swim must still work with the route generator, launch scheduler, candidate search and handwritten scoring disabled. Keep the simulation, sensors, physical limits, low-level motor control and independent scorer. Measure any emergency intervention separately.

**First milestone.** Replay a real swim through the frozen World, reproduce the teacher's inputs and requests, and run a recurrent student in shadow mode. This establishes the data needed for every subsequent experiment without changing the default fish.

## Starting point

- [rotate.cmd](rotate.cmd) and [propulsion_trial.py](python/propulsion_trial.py) assemble a specific set of checkpoints. Capture the actual resolved world, optics, motor weights, controller flags, code revision plus local changes and worker build. Use the default rotating controller for fixed centers and the matched incumbent for moving panels. Keep the two baselines separate.
- [World.encode and World.imagine](python/world.py#L105) already provide a 64-dimensional observation encoding and an action-conditioned GRU rollout. The GRU advances hypothetical commands from a fresh encoding. It does not carry a belief across real camera frames. The default horizon is 12 ticks, extended to 24 with Lead. At 50 ms per tick that covers 0.6 or 1.2 seconds. [One recorded hold](ROTATION_RESULTS.md) lasted 4.35 seconds. Learn long-term value and persistent memory before extending the rollout.
- [World.plan](python/world.py#L156) builds heading offsets and drive schedules, scores progress and events, applies route and interception adjustments and returns the first request. Its collision and arrival logits are trained with positive class weights. Neither is a calibrated painted first-touch probability.
- [Fish.look](python/school.py#L254) already calls strategic guidance before [swim](python/eval_fovea.py#L46) calls plan. [Pilot.command](python/pilot.py#L27) can also consume a future route for motor delay compensation. Replacing only the final action selector would leave the planner in control through both paths.
- The [relative advantage study](ADVANTAGE_RESULTS.md) rescued three hits and spoiled five. [Better motor forecasts](DELAY_MOTION_RESULTS.md) changed one decision in 28. Train on whole approaches and promote on live outcomes. Forecast accuracy alone cannot demonstrate better decisions.

## Target control loop

At each exposure, encode the observation once using the deployed World. Update persistent memory with that encoding, previous executed action and observed actuator response. A recurrent actor proposes movement. A critic predicts expected return. The world model supplies action-conditioned forecasts for training and optionally a small live comparison of actor proposals. Issue one request through the existing pilot and observe the result.

| Component | Initial implementation | Later responsibility |
|---|---|---|
| World | Load the exact hybrid weights and reuse cached embeddings with the same eye pose, projection and Lead settings | Fine-tune a copy on student trajectories with the original prediction losses retained |
| Belief | Start with a 128-unit GRU across observations, reset per swim | Remember occluded objects, motor delay, motion and earlier commitments |
| Actor | Imitate absolute pitch and yaw rates, requested speed and a separate glide bit | Generate its own continuous requests and short plans from memory |
| Critic | Learn state value from actual episode returns | Evaluate future reward under the current policy and bootstrap short imagined sequences |
| Predictive heads | Preserve the existing 38 outputs and optional Lead supervision | Predict first-touch class, termination, reward and the next belief |
| Pilot | Freeze body, surge, course holding and actuator adaptation | Execute requests within the existing physical envelope |

Keep state value V(b) distinct from action value Q(b,a). A single V of the current observation cannot rank candidate actions. Train a separate Q only on actions with observed outcomes, or compare predicted returns plus V of each predicted future belief. Keep a separate success probability head for calibration if rewards include costs.

## Implementation sequence

### 0. Establish the baseline and isolate decision ownership

1. Add an opt-in controller mode to [open_water.py](python/open_water.py) and pass it through the trial configuration. Preserve the existing path when absent. Start with teacher, shadow and student modes. Save a versioned run manifest and a baseline replay.
2. Separate measurement updates from calls that modify aim, costs, routing, timing and allowed actions in Fish.look. Audit interception, passage, pursuit, escape, eye control and the pilot's route preview. Record which module owns each output per tick.
3. Introduce one request adapter at the boundary before escape and motor execution in swim. World takes [pitch, yaw, speed]. Pilot takes [speed, roll, pitch, yaw] in m/s and rad/s plus glide. Initially hold roll at zero. Brake requests zero speed under feedback. Glide explicitly cuts thrust. Keep them distinct in data, forecasts and tests.
4. Keep teacher scores available for escape direction only while the teacher owns that decision. Before independent runs, decouple escape from the planner's score indices. Use a declared emergency reflex driven by sensors, log every override and score unassisted swims separately.

**Exit test.** With student output ignored, replay identical observations through both paths. Compare requests, gaze, fins and motor commands tick by tick, check resets and confirm shadow execution cannot mutate teacher state or random streams. Run paired live smoke tests and measure overhead separately from deployment.

### 1. Collect causal experience and train the first student

Create a sequence dataset from fresh teacher swims. Audit archived traces for missing inputs before reuse. Store whole episodes, including misses, long holds, reversals, occlusion and timeouts.

| Record | Contents |
|---|---|
| Before decision | Episode, tick, exposure and acknowledgment, eyes or reproducible frozen embeddings, sensor and eye pose inputs, previous action, task cue and available time |
| Decision labels | Teacher request before override, glide flag, route preview, fallback reason, final request, sent motors and fins |
| After step | Next observation, actual actuator response, reward, terminal reason and first-contact label |
| Audit only | Simulator truth, target transform, contact geometry, seed, future observations, teacher scores and proposed schedules |

Maintain an explicit input allowlist. Never feed current teacher actions, future labels, simulator position or true spin to the actor. Treat sensor-derived tracks as optional, logged scaffolding. Retain raw eyes for any encoder retraining. Split by scenario family and seed before slicing sequences. Keep variants of the same swim together. Exclude reserved validation blocks and previous test cases from training.

Train the belief and actor with masked regression on rates and speed plus a binary glide loss. Mask teacher overrides from imitation. Train V on realized returns and report success calibration separately. Start with complete swims or contiguous windows with recurrent warm-up long enough to include multi-second occlusions. Never carry state between episodes. Compare against the same actor without memory.

**Exit test.** Verify temporal alignment by perturbing future frames and checking earlier predictions. Beat a repeat-last-command baseline on held-out action changes. Report brake versus glide confusion, turn error, success calibration and shadow inference time. Advance to controlled live trials even if the teacher remains stronger.

### 2. Transfer one decision at a time

Use separate experiment flags. Run each step against both the previous accepted student and the original teacher. Keep a recorded switch back to the last accepted checkpoint.

| Step | Student owns | Teacher still owns | Required check |
|---|---|---|---|
| 2A | Speed and glide throughout the approach | Heading, tracking and gaze | Vary thrust lag and drag. Confirm that no later scheduler rewrites the requested drive |
| 2B | Speed, glide, pitch and yaw | Tracking and gaze | Bypass route profiles, strategic timing, launch locks, world scoring and passage adjustments in the command path. Supply actor preview or no route to Pilot |
| 2C | Multi-step action proposals and continued commitment | Sensor-derived tracking and gaze only | Compare direct actor, actor plus short learned lookahead and teacher. Remove fixed offsets, drive menus and manual commitment thresholds |
| 2D | Tracking through occlusion and gaze, in separate trials | Low-level motor stabilization | Mask each engineered input at training time, then remove its producer and rerun live |

For 2A, train on teacher headings paired with the student's actual drive history. Check for inconsistent teacher assumptions about speed. If the split creates conflicting maneuvers, test the joint actor early. For 2B onward, use a test double that raises on any bypassed planner call. Run with teacher modules unloaded. In assisted training only, query a separate teacher on student-visited states, aggregate corrections and retrain. Keep teacher state synchronized to actual executed actions. Never count assisted runs as autonomous performance.

**Exit test.** Demonstrate causal control by changing one actor output and tracing it through the pilot. Report raw student outcomes, overrides and the number of teacher calls. Require zero teacher calls for the decisions claimed as transferred.

### 3. Learn from independent swims

Start with recurrent PPO on fresh student trajectories. Reuse the clipped objective and advantage calculation ideas in [brain.py](python/brain.py), replacing its four-motor distribution with bounded movement requests and a Bernoulli glide choice. Preserve sequence order, reset masks, action log probabilities and the actual sampling policy. Exclude forced actions from the actor loss. Keep their consequences in the value targets. Use teacher data for a separate imitation loss that decays toward zero.

Start with +1 for a painted first touch and 0 for an unpainted first touch or timeout. End the episode at the first physical touch. Use an undiscounted episodic success objective initially so a successful wait is worth as much as an immediate hit. Treat a real deadline as terminal and bootstrap only artificial training cutoffs. Track energy and speed separately. Introduce auxiliary costs only after checking their impact on patient interception. Never reward a named maneuver.

Progress from visible stationary targets to crossing motion, brief occlusion, fixed-center rotation, moving rotation and finally obstructed approaches. Mix earlier tasks into each batch and use each task's actual success definition. Randomize phase, axis, shape, motor response, water and visibility. Collect difficult cases where teacher and student disagree, including student wins. Retain a representative evaluation distribution.

**Exit test.** Compare imitation alone, imitation plus corrections and independent RL on matched unseen swims. Require evidence of recovery from student mistakes and compare across training seeds. Keep an imitation checkpoint if RL regresses.

### 4. Teach World to support longer decisions

Start collecting the data for this work in phase 1. Implement short predictions before enabling learned lookahead in 2C. Independent actor training can proceed without waiting for imagined training.

1. Expose rollout hidden states from the existing World recurrence without changing the legacy output contract. Test both inference and gradient paths against the old predictions. Store new heads in a separate versioned checkpoint. Preserve the existing restore path.
2. Add action conditioning for glide and measured motor history. The old three-number command cannot distinguish an active stop from passive coasting. Learn a residual initialized to zero and test matched brake and glide sequences. Train on the action actually executed after overrides.
3. Learn a transition from current belief and World rollout features to predicted next belief. Supervise against the next real encoded memory with a detached target. Do not feed a World rollout hidden vector directly to a critic trained on observation memory. Train event heads for no contact, painted and unpainted first contact, plus deadlines. Derive reward from those events initially to avoid double counting.
4. Check one-step and multi-step errors at 1, 4, 8, 12 and, where supported, 24 ticks. Break results down by delay, glide, reversals, lost targets and shape. Use held-out real trajectories and matched interventions. A recorded trajectory supplies no labels for an unexecuted action.
5. Start imagined training at four ticks from real replay states. Sample actor actions, predict rewards and termination, and add the critic's remaining value only for surviving trajectories. Train with a separate model-based objective. Never insert imagined samples into real on-policy PPO batches. Keep real experience in every training cycle. Shorten or disable imagination where forecast reliability degrades.
6. Compare training-only imagination with optional batched online lookahead. Prefer direct actor inference when live success is equivalent. Expand horizon or add stochastic dynamics only if measured errors justify the cost.

**Exit test.** Require a live comparison against the identical actor trained without imagination. Track predicted versus realized success on student trajectories. If predicted value rises while actual hits fall, stop imagined updates, collect the failure cases and retrain the dynamics.

### 5. Remove engineered memory and extend to navigation

Distill visible bearings, motion and confidence into auxiliary prediction heads. Remove teacher-derived track inputs one group at a time, including Lead injection into World.encode, not just explicit actor inputs. Test hidden-mark returns, changed rotation, false detections and reacquisition. Compare memory enabled, reset and masked. Train gaze separately after stable body control. Evaluate obstacle avoidance on live reef panels before retiring passage steering. Keep physical limits and independent scoring.

**Completion test.** Run with no teacher, programmed target extrapolator, scheduler, hand-scored candidates or future route preview. Document remaining deterministic dependencies, including any gaze, map, emergency and motor logic. Demonstrate performance on novel combinations of motion, shape, occlusion and water with the same model and no task-specific tactical rules.

## Engineering requirements for every phase

### Speed comes first

The simulation advances 50 ms per tick. The project's current p95 control ceiling is 85 ms, which can still fall behind real time. Treat 85 ms as a regression ceiling, not the target. Aim for p95 under 50 ms for the full deployed controller on the existing machine, with a provisional 5 ms p95 budget for the new actor, memory and critic together. Skip the critic at deployment if only the actor is needed. Report actual end-to-end throughput separately. These are proposed targets, not measured results.

- Benchmark the incumbent first on the same machine, checkpoint, Python and Torch versions, thread counts and worker configuration. Measure cold start separately. Time observation-ready to command-issued and full worker round trip. Report median, p95, p99, worst tick, ticks per second and fraction over 50 and 85 ms. Include acquisition, launch and recovery ticks. Report repeated runs and per-scenario tails.
- Use two benchmarks. Replay a fixed sensor sequence to isolate code cost. Run closed-loop Unreal swims to catch changed paths, timing spikes and synchronization effects. Compare optimized and reference outputs on identical inputs, then compare outcomes live. See [stable training](STABLE_TRAINING.md) for why tiny numerical differences matter.
- Encode once per frame. Reuse the existing visual embedding with its original preprocessing. Cache frozen features for training with a checkpoint and optics fingerprint. Batch candidate forecasts. Avoid per-candidate Python loops, repeated device transfers, synchronous disk writes and duplicated teacher work on the deployment path. Use inference mode for deployment. Bound telemetry buffers and count dropped records.
- Start with a small recurrent actor and one forward pass per tick. Run imagination, teacher queries and expensive diagnostics offline by default. Profile before adding native kernels, compilation, quantization or concurrency. Accept an optimization only with a repeatable speedup, numerical parity tests and no live performance regression. Keep a clear reference implementation for optimized math.
- Track training throughput in environment steps per second, sequences per second and wall time to a fixed success level. Profile collection separately from learner updates. Use the existing single-worker setup until isolation and reproducibility of multiple workers are verified.

### Readable code and comments for newcomers

Keep training code outside the live controller. Give each module one responsibility and use a small, explicit interface. A reader should be able to follow one tick from observation through memory and action to the motor request without reading a training script.

| Proposed file under python/autonomous/ | Responsibility |
|---|---|
| contracts.py | Named observations, movement requests, units and conversion to pilot order |
| controller.py | Reset and one live decision, with no training or file I/O |
| policy.py | Recurrent memory, actor and value heads |
| sequences.py | Episode storage, causal alignment, masks and splits |
| imitation.py and reinforce.py | Teacher training and real-experience updates |
| foresight.py | World extensions and imagined training |
| benchmark.py and evaluate.py | Fixed-input timings and paired live comparisons |

Create each file only when needed. Start with a short README showing one tick, the units, what each network learns and how to replay one case. Use descriptive names such as requested_speed_mps, yaw_rate_rad_s and previous_applied_action. Define abbreviations on first use. Document tensor shapes and time indices at boundaries. Keep units and conversion logic in one place. Avoid generic framework layers and duplicated state.

Every non-obvious decision needs a plain-language explanation of why it exists, what physical or learning problem it solves and what would break if removed. Explain the idea before the equation. Give numerical constants names, units and a rationale. For an optimized path, explain the bottleneck, the invariant that makes it safe and where to find its reference test. Example comments for the request adapter and sequence builder follow.

~~~python
# A stopped propeller and a stopped fish are different things. In a glide
# the fish keeps moving through the water. Asking for zero speed instead
# lets the pilot apply reverse thrust, which changes when contact occurs.
if request.glide:
    thrust = 0.0

# The camera saw this frame before we issued the next command. Feeding
# that command back now would give the student the answer during training,
# even though the answer is unavailable when the fish swims on its own.
memory_input = combine(observation, previous_applied_action)
~~~

Review each change for a readable single-tick path, comments explaining timing and physical meaning, a test for the failure described in each critical comment, and before/after measurements. Keep performance-sensitive tensors compact internally. Use named fields at boundaries so readability does not require allocating objects in inner loops.

## Evaluation and release decisions

Use independent training, tuning and sealed evaluation scenarios. Keep the existing reserved 12 blocks untouched. Predeclare a new balanced comparison across sphere and torus, both motion axes and standard and varied conditions. Report fixed-center and moving panels separately. Use the same seeds in alternating controller order. Keep extra stress cases separate from the balanced score.

For moving painted targets use the established 16.75 s allowance and 25.71 degree first-touch criterion. Report paired wins, spoiled hits, ties, timeouts, off-mark contacts, obstacle impacts, intervention rate, control latency and per-group results. Measure autonomous success with assisted hits counted separately. For each candidate, include representative failure replays and the first tick where its requests diverge from the baseline.

**Proposed release rule.** Before opening the sealed panel, set a sample size using pilot disagreement rates. Require the lower 95% paired confidence bound on the success difference to exceed minus 3 percentage points, no increase in observed obstacle impact rate, no hidden teacher calls and p95 within 85 ms with no reproducible slowdown versus the incumbent. Resample by independent scenario block. Prefer the faster controller when success is equivalent. Require a positive lower bound to claim improved success. An inconclusive small panel keeps the existing default. Investigate subgroup regressions before promotion. Keep the previous manifest and checkpoint available for rollback.

## First implementation batch

- [x] Capture the current working tree and baseline configuration without changing existing experiments. Record fixed-input and live timings.
- [x] Add request conversion and tests for axis order, units, glide versus brake, reset and override behavior.
- [x] Add the passive recorder, feature allowlist and whole-episode split checks. Verify one successful hold, one miss and one timeout.
- [x] Implement the frozen World adapter and shadow student. Prove output parity with recording disabled and enabled.
- [x] Train the first imitation and value models. Publish a short replay, latency breakdown and memory ablation.
- [x] Run the paired Phase 2A speed and glide pilot before expanding control authority.
