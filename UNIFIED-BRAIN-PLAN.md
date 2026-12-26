# Colony · One cumulative brain

[Implemented controller and verification](UNIFIED.md) · This document records the earlier audit and longer-term research goals.

**Decision.** Restore integration before adding another memory system. A single swimmer must be able to use the looped Transformer, GRU, selective SSM, sparse mushroom body, learned world model and evolved motivation together. Keep experimental releases available as controls. New capabilities must enter the same live controller and its headless, school and worker paths.

## What runs in the current build

This review covers the v113 checkout at `c694a23` and the local v114–115 experiments. The default aquarium still runs the earlier Combined controller. A version number on the page does not identify the brain operating a saved fish.

| Structure | What reaches the experimental motor policy today | Required connection |
| --- | --- | --- |
| Sensory attention, evolvable activations, deep cortex | Computed before the new path. The final policy overwrites earlier turn, thrust and secretion. | Project learned features and gated state into the bus. Retain evolving gain, bias, wiring and activation genes. |
| GRU and selective SSM | [Integrated](integrated.js) advances both and charges their cost. Their motor blend is overwritten. | Read 16 GRU cells and 32 SSM states separately, with learned fusion. Expose oscillator and retention outputs. |
| Sparse associations | The 2,048-cell circuit can run upstream. Its learned outputs lack a direct input to [PlasticMind](plastic-mind.js). | Keep 104 active cells. Send private association predictions, confidence and freshness. Verify availability in hunters as well as grazers. |
| Neural bus and workspace | [LifeHistory](life-history.js) allocates the v109–111 workspace and the v112+ controller in different modes. Eight recurrent sensory groups in the latter serve a different purpose from eight shared slots attending across sources. | Bring the masked bus, learned slot queries, write, retain and read gates into the same path as the plastic block. |
| Looped Transformer | Active. Four heads at width 32 with rank-two plastic adapters, one to four passes every fourth stroke. The result reaches a later stroke. | Share the block with the workspace. Return predicted consequences and uncertainty for another pass before committing the selected move. |
| World model and imagination | Four heads predict at 1, 4, 16 and 64 strokes. A separate learned change head compares three commands one stroke ahead. | Reuse the same latent scene across alternatives. Test action effects at each horizon before allowing deeper rollouts. |
| Motivation | An inherited network generates a private scalar from sensations, prediction errors and internal state. It adjusts nine value weights during life. | Route credit into learned option selection, memory writing, attention and signal decisions. Keep sensory prediction self-supervised. |
| Space, clock and sleep | The clock affects sleep. The plastic branch skips ordinary place recall. Legacy dream updates still run. | Supply body phase, time since experience, estimated places, working memory and uncertainty as tokens. Teach the actual online model during sleep. |
| Body, objects and social behavior | The policy sees 32 readings, including one visible contact and 12 chemical, acoustic and light levels. Much of the body map, caller direction, trust, multiple objects and shell manipulation does not reach this path. | Add sensory and associative features plus continuous actuator outputs. Eliminate prescribed maneuvers and labels. |

**Evidence.** In [the local audit](futures-check.cjs), one awake grazer was copied after 64 strokes. Changing either temporal state changed its internal result but left all five movement commands identical. Changing the plastic recurrent state or Transformer context changed the commands. One stroke does not measure lifetime utility. The missing input paths are visible in [the early return in Pond.decide](pond.js) and the feature list in `PlasticMind.sense`. Legacy sleep, contact and filtering logic still affects behavior. A claim that all behavior is already neural would be premature.

**Input contract.** Today's zero-based positions 0–3 are one visual contact, 4–5 peer channels, 6–8 whiskers, 9 light, 10–13 odor, 14–19 chemical signals, 20–22 sound, 23–25 flashes, and 26–31 hunger, breath, distress, pressure, fullness and nausea. Keep that prefix stable for trained weights. Generate the JS and Python layouts from the same versioned schema. The current vision collector prefilters possible prey and peers by role. Hiding the label after filtering still leaks information.

## Proposed controller

```text
body and external receptors   internal clock   sensed motion
                ↓                   ↓                ↓
        masked sensory bus and object attention
                ↓
      deep features + GRU 16 + selective SSM 32
      sparse associations 2,048 → 104 active
      place cells + social memory + retrieved episodes
                ↓
       shared workspace · 8 slots × 32 channels
                ↕
       plastic looped Transformer · 4 heads
                ↓                                ↑
       neural proposals → world model → evaluation
                ↓                     ↖ evolved motivation
       sampled motor, manipulation and signal outputs
                ↓
       physics → real sensations → prediction error
                ↓
       private updates, eligibility and consolidation
```

### First integration milestone · Demonstrate one connected decision

1. **Separate sensing from steering.** Refactor `Integrated.plan` to expose features and next temporal state without blending in a movement instruction. Reuse the feature computation in `cortex.js`, `temporal.js`, `fanout.js` and the live sparse readouts. Compute each state once. Retain a fast neural path from sensation to the motor network on every stroke.
2. **Restore the shared workspace.** Generalize `SharedMind.senses` to produce masked feature tokens for one brain. Include recent outcomes and uncertainty. Remove policy logits, assigned prey categories and teacher directions from its legacy sources. Project to 32 channels, read the eight shared slots, and feed their output and the fast features to both the action generator and world model. Avoid charging for duplicate networks.
3. **Make reflection actionable.** Reuse one plastic block. For each decision, read the same prior state, propose continuous controls, forecast each branch, evaluate, and feed back the candidate, consequences and uncertainty until the learned gate stops or the budget is exhausted. Retain a cross-stroke thought state. On intermediate strokes the shared state remains available to the fast policy. Commit only the executed stroke and compare its prediction with sensed movement. Never train on an imagined outcome as if it happened.
4. **Make the neural policy authoritative.** Physics enforces forces, collisions, mouth geometry, energy, oxygen and contact. The brain chooses orientation, signed thrust including stopping and reversing, dive, pitch, roll, jaw, lure, grip, release, nudge, rest and signals. Remove automatic prey targeting, threat direction, scripted withdrawal and inherited action overrides from the unified mode. Model involuntary effects such as fatigue as actuator limits. Test that duplicate costs and unused legacy learners are gone.
5. **Expose the wiring.** Add a live panel showing the actual controller, readable source masks, GRU gates, SSM timescales, sparse winners, slot attention, reflection count, candidate probabilities, estimated consequences, intrinsic reward and post-stroke error. A diagnostic clone can silence each source independently. Keep the original fish, energy and random stream identical.

### Reconnect the senses and learning tasks

- **Body and time.** Use localized skin pressure, pain and touch, respiratory effort, hunger, fullness, temperature change, current and slip, estimated depth change, ambient light, fatigue, sleep pressure, body clock, event recency and oscillatory state. Keep direct world coordinates, true depth, precise energy balances, schedules and opponent sizes out of neural inputs.
- **Objects and places.** Attend to multiple unlabeled silhouettes, color, apparent span, disparity, motion, partial occlusion and contact. Reuse 160 private place cells with motion-based estimates and correction when stuck. Support persistent object tracks, quantity, causal effects of nudging, shell arrangements, occupied nests and estimated patch timing. Test object permanence and transfer to unfamiliar materials. Give no count, glyph dictionary or nest template.
- **Learning grounds.** Add sparse readouts for taste, delayed digestion, healthy and harmful contacts, pain anticipation, good waiting places, empty searches and rival outcomes. Distinguish a failed strike from a poor location. Test two histories, a reversal and swapped weights. The [hunting grounds study](HUNTING-GROUNDS-PLAN.md) remains an ecology experiment.
- **Social learning.** Represent chemical gradients, sounds, flashes, relative direction, caller features, history of trust, family familiarity and visible shell patterns. Include a communication projection with recurrent and selective memory, attention over recent calls and prediction of receiver responses. Let signal production, following, hiding, guarding, hunting, avoiding and ignoring emerge from the same network. Test silence, playback, shuffled calls, false alarms, caller swaps and isolation.
- **Learning how to learn.** Retain evolvable nonlinearities, learning rates, attention, forgetting, prediction uncertainty and adaptive computation. Permit curiosity and pleasure through learned changes in the reward network. Avoid explicit bonuses for eating, exploration, cooperation or any other named outcome. Test specialist routing as an optional mixture of experts only after the complete baseline works.

### Subsequent milestones

| Release | Work | Decisive test |
| --- | --- | --- |
| Integration before v116 | All required pathways above in the same live fish. Preserve v113 and v115 controls. | Replace each signal with a matched shuffled one. Trace changes in activations, choice probabilities and actual movement. |
| v116 · Episodic memory | Start with 32 private compressed key/value associations. Learn writing, retrieval and replacement. Store persistent content as plastic weights. | One experience changes a delayed choice. Erasure or transfer isolates the learned component. |
| v117 · Dreaming | Replay real episodes during sleep and separately rehearse counterfactuals without inventing teaching labels. Budget replay and charge its cost. | Same lesson, then dreams, sleep without replay, or waking. Compare retention and generalization after waking. |
| v118 · Architecture evolution | Evolve 1–8 compatible attention heads, 2–16 slots, 1–8 passes, rank 0–8, 0–64 episodes, continuous rates and imagination depth 0–8. Support variable widths or explicit head projections. | Compare survival and offspring reaching adulthood per compute budget over multiple independent lineages. |

## Birth, training and promotion

Keep three distinct starting conditions. Use random instincts, movement genes evolved in the simplified pool, and a separately labeled school checkpoint when available. The school imitation condition may encode preferences from its demonstrations. Keep it out of the unshaped motivation experiment. Compass uses a different architecture, feature layout and output space. Treat it as a separate transfer experiment. Validate tensor shapes, order and normalization against a common input fixture before importing anything. Each founder gets private copies. Descendants inherit mutated genes, with empty recurrent state, private adapters, trust, spatial and episodic weights. Never copy another fish's lifetime history.

**Connection is necessary but insufficient.** At fixed seeds and random draws, perturb each source across an awake sequence long enough for attention and delayed credit to act. Record whether information reached the workspace, the actor, the executed motor commands and later learning. Pair this with skill-specific tests. A disconnected module fails the integration check. A connected module with no measurable benefit is a scientific result. Keep the full reference configuration available even if an ablation wins.

Use the same controller in the browser, worker, headless pool and school. Test save/reload, births, migration, sleep, memory erasure, frozen learning, energy conservation and mobile frame pacing. Compare full, silenced and shuffled variants against v108.1 Combined, v111 Reflect, v113 World and the local v115 experiments. Grade immediate calls, two meals, reversal, blocked routes, tide race, rival recognition and hunting failures. Use practice seeds only during development.

Run at least 24 fresh matched seas with ten hunters, 30 grazers, unchanged food and predation. Track energy, feeding, distress, survival, births, offspring reaching adulthood, maximum generation, extinction, CPU and memory. Analyze by seed. A short breeding pool can demonstrate inheritance. Only sustained reproduction in the actual ecosystem supports a claim of ecological viability. Do not promote a default on forecast accuracy alone.
