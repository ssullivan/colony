# Behind the Kelp · v59

[See the pebble disappear](https://ssullivan.github.io/colony/#sequence). Step forward, take the pebble and compare the fish's first few movements. Then choose **Erase on loss** and repeat. **Set up builders** takes the chosen controller into a fresh Combined sea. Nesting remains optional.

## What runs inside a fish?

The [main decision loop](pond.js) combines several pathways. These are the initial dimensions. Inherited networks can mutate.

| Path | Starting architecture | Role |
| --- | --- | --- |
| Ancestral | 12 → 5 recurrent → 5 | Movement and secretion |
| Deep | 12 → 24 features → 16 gated cells → 12 → 8 → 5 | Refines movement and secretion with body signals |
| [Temporal](temporal.js) | 12 → 24 features → 16 GRU cells alongside 32 selective SSM states → 24 fusion → 12 decisions → 5 | Keeps history at different timescales. Fusion also receives sensory features. |
| [Sparse](mushroom.js) | 48 → 512 → 26 active → 3 | Predicts food outcomes with private readouts |
| [Imagination](imagination.js) | Five sensations at 8, 40 and 120 ticks for each candidate maneuver | Forecasts the consequences of moving. [Personal forecasts](PERSONAL-WORLD.md) start in observation mode. |
| [Builder](builder.js) | 9 sensory features plus bias → 24 tanh units → 5 outputs per candidate | Scores objects and proposes turn, thrust, dive and grip. A separate logistic unit learns when to brace. |

The ordinary five outputs are turn, drive and three chemical channels. The deep pathway contributes 60% of its first blend with the ancestral network. The [temporal pathway](integrated.js) then contributes 28% of turn and drive and 30% of chemical output. Body feedback, other learners and reflexes can change the command again. A builder with a positive target score can replace movement commands. Pain, lateral line, warnings and ledge corrections still follow.

## Which rules moved?

The optional neural builder receives a candidate's bearing, absolute bearing, distance, relative height, vertical body velocity, distance to the mouth, carrying state, rim appearance and confidence. [Training](builder-train.cjs) uses 256,000 generated examples with an imitation target for short-range steering, a geometric grip target and a designed preference for reachable material or a delivery site. The 389 fitted parameters are [shared starting weights](builder-weights.js). Each swimmer privately adjusts grip calibration after actual attempts and learns a two-parameter brace predictor from actual holds and slips. Young start without their parents' memories.

The motor network runs at decision time. The previous scripted steering policy remains available as a control. Imitation can preserve the teacher's biases. The new weights do not yet evolve. We still program the observation filter, selection of the highest positive score, the distinction between opening and closing a loaded mouth, memory matching, hunger and danger vetoes, grip limits and shelter physics. A single end-to-end network does not run this fish.

## Object permanence

One object memory stores a relative displacement, broad shape and age. It updates displacement using the animal's movement, including crossings of the horizontal seam. The controller can score a remembered target without seeing the object. It cannot grip a hidden object. Memory ends on a clear miss, a competing choice, interruption or after 32 hidden strokes. A nearby matching shape can be a different object. The fish cannot read an object ID from memory. The simulator uses an index only to act on a currently visible piece.

The teaching shelf uses the same controller with a simplified body. In 96 combinations of starting time and heading, a fish recovered the pebble 96 times. With object memory erased it recovered zero. In matched theft trials, the motor commands agreed while the target was occluded in all 96 cases. Once the location was visible, all 96 fish dropped the empty location. Without another activity to move the control fish, this exercise strongly favors memory. These are deterministic checks of the programmed tracking mechanism. They do not demonstrate that a general concept of permanence emerged during training.

In the sea, a moving kelp sector obscures loose material beyond 21 units. Three of every seven pieces begin as pebbles. They sink faster than shells. Carrying one costs 0.019 energy per tick and scales stride by 0.71, compared with 0.014 and 0.78 for a shell. Both support a shelter. All arms have the same materials, surges and kelp.

| 12 matched seas × 900 ticks | Pickups | Placements | Brace attempts | Shelters | Founders alive | Young reaching 180 ticks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Neural builder | 1,957 | 1,609 | 1,188 | 389 | 613 | 200 |
| Erase object memory | 1,875 | 1,588 | 1,180 | 380 | 614 | 202 |
| Scripted builder | 1,829 | 1,563 | 1,144 | 440 | 606 | 185 |

Neural builders spent 7,731 strokes pursuing hidden targets. They matched a visible shape after a gap 280 times. The mean paired difference in shelters per sea was +0.75 against erased memory (descriptive 95% t interval −2.01 to +3.51) and −4.25 against scripted steering (−7.74 to −0.76). Differences in survival and maturing offspring were inconclusive. The scripted comparison also changes brace learning and grip control. It cannot isolate which decision caused the gap.

In a follow-up breakdown, 37 of the 51 missing shelters came from the 14 basins requiring only two pieces. Neural builders made 412 attempts and finished 180 shelters there, versus 376 and 217 for the scripted builder. A useful next test would swap just the brace predictor while preserving the same approach and grip network.

## Quantity across time

After [32 mixed-object lessons](SHELL-SCHOOL.md), a visual estimate teaches a [four-weight recurrent predictor](sequence.js) over 96 short transitions. It sees the prior estimate, a mouth release, and visual estimates for the same patch before and after a change. A later unobstructed view supplies the target. No tray contains more than four items at training time. The simulator supplies aligned patches and contact events. These are strong biases toward an additive solution.

The live school's fitted coefficients were 0.991 for prior state, 0.995 for contact, −0.986 for the old patch and 1.001 for the new patch. In the sea, the fish compares a remembered and a current partial image of the rim before its next delivery. It keeps unseen spots in memory, then marks where it felt its own deposit. Two items can overlap and a returning fish can mistake a moved item for a new one.

Each test used 64 separately trained models and final quantities 1 through 12. Scores count exact rounded answers out of 768. The shuffled control rotates the visual teaching targets by half the training set.

| Presentation | Learned | Erase between events | Shuffled training |
| --- | ---: | ---: | ---: |
| Starfish in one view | 768 | 768 | 34 |
| Successive minnows | 752 | 64 | 36 |
| Mouth contacts | 695 | 64 | 52 |
| Mixed events | 714 | 64 | 35 |
| Rearranged shells | 768 | 0 | 168 |
| Visible removal | 589 | 0 | 46 |
| Hidden removal | 130 | 64 | 79 |

The hidden removal conveys no signal. All 130 correct answers came from pre-existing underestimates. The fitted retention is slightly below one, so small errors compound on longer sequences.

In a separate set of 12 paired seas without the kelp mask, we kept the scripted movement and brace learner fixed. On 934 return visits in the recurrent arm, its estimates were exact 664 times. A shadow calculation using only the current view got 545, and the earlier occupied-spot map got 667. The paired advantage over one view was 12.47 percentage points (8.49 to 16.44). Against the map it was −0.41 points (−1.71 to 0.88). In independent runs those policies finished 434, 407 and 432 shelters respectively. This result supports remembering an earlier view. It gives little reason to prefer the new model over the map on these shelves.

## Reproduce

Run `node builder-train.cjs --check` to retrain and compare every weight. Run `node sequence-check.cjs` for the controller, theft, memory and save tests. Run `node sequence-report.cjs` and `node builder-study.cjs` to recompute tables from the [quantity](sequence-results.json) and [kelp](builder-results.json) records. The [browser check](sequence-browser.cjs) uses Playwright and Chromium. Both sea studies use Long lives, the food web and 93 founder grazers per sea. The unit of comparison is a seed containing all three basins.

```sh
dir=$(mktemp -d)
for i in $(seq 0 11)
do
  for mode in sequence instant map
  do
    node sequence-study.cjs "$i" "$mode" > "$dir/$i-$mode.json" || exit 1
  done
  for mode in builder blind pilot
  do
    node builder-study.cjs --one "$i" "$mode" > "$dir/$i-$mode.json" || exit 1
  done
done
node sequence-report.cjs "$dir"
node builder-study.cjs "$dir"
```
