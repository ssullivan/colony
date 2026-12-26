# Imagination and evolved motivation · Local experiments

[Architecture review and integration plan](UNIFIED-BRAIN-PLAN.md) · [Results by seed](future-results.json)

These are historical v114–115 trials. The [live ocean](https://ssullivan.github.io/colony/?ocean=1) now runs the [unified controller](UNIFIED.md). In **Brains**, the highlighted column shows the executed proposal. The scores determine probabilities through an inherited temperature neuron. The largest score can lose the draw. The observations describe a swimmer's internal model. Only the executed movement receives real feedback.

## Which experiment is running?

| Query value | Behavior |
| --- | --- |
| world | v113 retained as the single-action control |
| imagine | v114 samples among three neural commands using an inherited evaluator |
| scrambled | Each command receives the next command's forecast |
| motivation | v115 adds private value learning driven by an evolving internal reward |
| noReward | Computes the reward at the same cost and disables the value update |
| inherited | v115 with independent copies of movement weights from the first breeding pool |

These are opt-in research modes. The default aquarium keeps its Combined controller. The v112+ policy bypasses earlier movement logic and some earlier memory pathways. Sleep and contact rules, candidate filtering, visibility, food energy and reproduction remain in the simulator.

## Can the model distinguish alternative strokes?

Three inherited neural projections read the same sensory and recurrent state. Each produces continuous turn, thrust, dive, pitch and bank. The v113 Transformer still learns on the executed command at four horizons. A separate one-stroke change head learns 32 sensory differences from executed movements by recursive least squares. A shared signed gain learns how turns affect both retinal axes. The evaluator sees predicted changes and recurrent state. This implementation compares one stroke and has no multi-step imagined rollouts.

In the diagnostic, a neutral random draw over the proposals supplies experience. At strokes 160, 240 and 320, clone a basin three times per fish. Change only that fish's command, preserving its signal and initial brain. Compare all three pairwise differences between forecasts with differences in the next 32 real readings. Skip incomplete and sleeping triplets. The original world never receives the fork outcomes.

After development pilots, 12 fresh basins yielded 206 complete triplets. The pooled sums of squared errors were 29.882 for the original one-stroke readout, 6.041 for predicting zero difference, 5.320 for the new change head and 7.462 for rotating its forecasts. The new head beat zero difference in 12 of 12 basins and rotation in 11. The reduction versus zero difference was 11.9%. This tests short-term sensory effects under random exploration. It cannot establish that a choice improves fitness.

## What evolves?

A small inherited network takes the next sensations, absolute sensory forecast errors, internal state and recent Transformer context. Its scalar output trains a private nine-weight value adjustment using a temporal difference. The reward network itself changes through mutation and reproduction. Eating, escaping and cooperating have no explicit reward terms in this update. The system still has an engineered learning algorithm, body and environment.

## Two environments, two different results

The reduced pool uses the same neural controllers, costs for reflection and comparisons, and mutation code. It has simplified bodies, up to six swimmers, 120 consumable particles, currents, and 240 strokes per generation. One remaining energy unit builds one offspring. A uniform draw limits the surviving clutch. Parents retire, offspring hatch with empty memories and each generation gets a new crop. No replacements are made after extinction. Both runs per mode reached 200 generations. The pool is a breeding assay without hunters, detailed digestion or the full ecology.

In a separate trial, each controller started with the same eight founding bodies in the first basin of each of four seeded oceans. Run the full pond step for 900 strokes or until extinction. No inter-basin exchange. Living counts include descendants. Meals count observed swallowing events.

| Controller | Pool offspring before culling, runs 1 / 2 | Basin meals | Births | Alive at 900 |
| --- | ---: | ---: | ---: | ---: |
| v113 | 4,360 / 3,500 | 18 | 0 | 3 |
| v114 | 3,855 / 5,110 | 28 | 1 | 8 |
| Rotated | 4,281 / 4,357 | 8 | 0 | 3 |
| v115 | 4,260 / 5,180 | 32 | 2 | 10 |
| Reinforcement off | 3,763 / 4,994 | 28 | 1 | 9 |
| Pool movement genes | — | 18 | 0 | 4 |

The pool-born condition uses the movement projections of one unranked juvenile from the first v115 pool at generation 200. The rest of the brain is freshly initialized. No learned memory, adapted weights, teacher or reward network was copied. This transfer produced no births. The sample is small, the habitats differ, and separating motor genes from their co-evolved context may matter. We have no firm evidence for a reproductive advantage, curiosity, cooperation or language.

## Reproduction

- Run `node plastic-mind-check.cjs` and `node futures-check.cjs`. With Playwright installed, serve this directory and run `node plastic-mind-browser.cjs http://127.0.0.1:8745/`.
- Run `node future-forks.cjs transfer114-0` through `transfer114-11`. For each mode, run `TICKS=900 node motivation-evolution.cjs motivation selection-0` through `selection-3`, substituting the query value for the mode. Omitting TICKS follows the population to extinction or the target lineage depth.
- Run `node breeding-pool.cjs motivation 1 200` and repeat with run 2 for each mode except inherited. Each history row gives school size, contacts, contacts in the last 80 strokes and offspring before culling. To regenerate the starting genes, run `SAVE_MOTOR=/tmp/motor115.json node breeding-pool.cjs motivation 1 200`, then `node motor-starter.cjs /tmp/motor115.json > swimming-genes.js`.
- For a separate headless checkpoint trial set STARTER to a JSON file containing row-major motor (16 × 81), fins (5 or 19 × 17) and optional branches (10 × 17). Bias is last in each row. Only five movement rows of fins are copied. A school checkpoint needs matching feature semantics and output scaling. The current Compass network has a different shape.
