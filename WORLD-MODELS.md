# Can a swimmer predict how a movement will feel?

Research note · 24 December 2026 · Before v31

See the [implementation plan and experiments](WORLD-MODEL-PLAN.md) and [v31 results](README.md#the-imagining-mind--v31) for the follow-up.

A swimmer working hard to breathe could consider easing off, trying to rise or continuing its current stroke. Can it predict which option will leave it breathing more easily? How much food might it miss?

Colony already [learns a one-step forecast](plasticity.js), [projects movement toward a target](cognition.js) and [predicts changes in water flow](undertow.js). The missing link is a comparison of how **different motor choices will affect the animal’s own sensations over time**.

## Ideas worth testing

The closest precedent is [Learning to Act by Predicting the Future](https://arxiv.org/abs/1611.01779), revised in 2017. It uses future measurements for control. Five recent preprints suggest refinements. The Colony applications below are proposals.

| Paper | Principle | Possible adaptation |
| --- | --- | --- |
| [Decouple to Plan, Recouple to Control](https://arxiv.org/abs/2612.37544), revised Dec 23 | Generate routes separately from local action selection and check how much of a route is reachable. | Later, test whether a remembered route to kelp is feasible against the current. |
| [JEPA-TTT](https://arxiv.org/abs/2610.00722), revised Dec 15 | Adapt the dynamics predictor while preserving the learned sensory representation. | Keep the inherited encoder stable. Update a small predictor from the swimmer’s own experience after a tide change. |
| [Te-LAWM](https://arxiv.org/abs/2612.20272), Dec 12 | Learn a single transition for a sequence of actions. | Begin with three predefined eight-tick maneuvers. Learning the maneuvers themselves is a separate experiment. |
| [Bilinear World Models](https://arxiv.org/abs/2609.36305), revised Oct 27 | Give latent dynamics a structured dependence on the action. | Use one small matrix per maneuver. Each maps the current sensations and memory to expected changes. |
| [Direct Prediction World Model](https://arxiv.org/abs/2608.07420), Aug 7 | Predict a distant outcome directly to limit errors from repeated one-step forecasts. | Predict at 8, 40 and 120 ticks. Here, later actions would follow the ordinary policy, so distant forecasts would include its effects. |

## A preliminary check in Colony

The [earlier test of three water forecasts](README.md#does-learning-from-payoff-help) found a payoff spread under 0.01 in all 52 completed decisions. So before training a new network, we checked whether changing the **movement** produces a signal large enough to learn.

At day 3 we copied both basins, including the animals, memories and random streams. We followed one awake grazer per seed in three futures. One continued as usual, one used 35% of its usual forward thrust and one subtracted 0.75 from its dive command, bounded at full ascent. The intervention lasted up to eight ticks. Sleep, evasion, a nearby threat or acute respiratory distress cancelled it. Each animal then continued independently. None of these copies train the live pond.

We measured the range across the three copies for each of hunger, breathing effort, distress, nausea and sensed danger. A difference means at least one range exceeded 0.05 on its 0–1 scale. This is an exploratory cutoff. We also added pressure as a separate check on movement after seeing the first sample.

| Selection at day 3 | Tick 8 | Tick 40 | Tick 120 |
| --- | ---: | ---: | ---: |
| Lowest eligible ID, 12 seeds | 2/12 | 2/12 | 1/9 |
| Highest breathing effort, 12 other seeds | 0/1 | 1/1 | 1/1 |

Each denominator counts decisions where all three copies completed the maneuver and survived to the measurement. In the first sample, only breathing effort crossed the threshold at ticks 8 and 40. Three swimmers died in all three futures before tick 120. Pressure alone crossed the threshold for 0/12, 2/12 and 4/9 respectively. A movement can change where a swimmer ends up while barely changing its immediate needs.

The second sample was an exploratory follow-up with a different selection rule and different seeds. **Waiting until breathing effort peaked left little room to act.** Ten interventions were cancelled immediately and one after six ticks under the interruption rules. With one completed comparison, we cannot estimate a benefit. Neither sample showed a change in survival status between copies by tick 120.

Reproduce the [observations](maneuver-results.json) with `node maneuver-study.cjs > maneuver-results.json` or run a single seed with `node maneuver-study.cjs tide`. The [script](maneuver-study.cjs) runs each seed in a separate Node process and modifies steering only in the copies. These trials test whether the inputs to a future learner are informative. No new network was trained.

## What I would test next

**Start when breathing effort begins to rise.** Before an emergency, score the three movements from a stable set of 12 features including a bias, body sensations, recent changes and local cues. Preserve the reflexes. Estimate changes in five sensations at three horizons with one linear readout per movement. That takes 540 weights per animal, about 2.1 KiB with 32-bit floats before buffers or training state. This is a design estimate. Phone timing still needs measurement.

Train only on the outcome of the action actually attempted. Keep track of interruptions separately. A death leaves missing future sensations and belongs in the survival analysis. Never give the learner the alternate branches, actual oxygen, coordinates, calories or a look ahead at the tide.

Use the same held-out seeds and changing currents for the current combined brain, a predictor running without steering, steering with only the short forecast and steering with all three horizons. Score predictions against a baseline that assumes no change. Check how often the choice is better than ordinary swimming in independent forks. Report eligibility, interruptions, birth and death counts, time in distress, and the 95th percentile of tick time on a phone. A smaller prediction error alone would leave the question of better decisions open.
