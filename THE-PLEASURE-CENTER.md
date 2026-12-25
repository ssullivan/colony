# The Pleasure Center · v63

[Try a preference](https://ssullivan.github.io/colony/#pleasure). Start with a fish that had four good reactions to amber. Reduce hunger, put amber farther away, or swap the associations. Try a bad amber meal and watch the prediction error. In this demonstration the reactions are controlled inputs, 160 ticks apart at 85% hunger. The test uses a neutral attention query and a sight range of 70. The diagram displays attention. The swimming experiment below tests contact.

New Combined seas start with the pleasure center enabled. Existing saves keep their settings. The setup form also offers **Sensation alone** and **Off**. Inspect a fish to see the current signals. The lab shows its latest digestive response even after the pulse fades.

## What goes into the brain?

Each [swimmer](pleasure.js) inherits 24 mutable connections and three sensitivities. Its state and six food estimates start fresh. This is a computational reward model. The experiment tests preference learning and cannot establish subjective experience.

* **Pleasure** rises with a positive gut reaction, easing respiratory distress and release of sleep pressure. It retains 88% of its level each tick. Continuing to breathe comfortably supplies no new pulse. Only the digestive component trains food preferences.
* **Appetite** scales a food response by (0.15 + 0.85 × hunger) × (1 − 0.74 × habituation). Positive food reactions build habituation, which retains 98.6% per tick. A harmful reaction supplies zero food pleasure. The existing pain and taste systems handle aversion.
* **Prediction error** is the food pleasure received less the pleasure predicted for that appetite. The [digestion learner](digestion.js) distributes credit among remembered bites using its estimate of the delay. Each estimate changes by 0.55 × its share × the error and stays between zero and one. If the learner finds no candidate, the animal can experience the pulse without updating a food estimate. The pleasure system has no access to energy, food payloads, true packet identity or an arrival timer.
* **Anticipation** uses learned desirability scaled by current appetite. A visible ordinary food can gain up to 1.6 in its [attention score](cognition.js). This acts after normal rejection and visibility checks. The strongest proximity-weighted anticipation, current pleasure and the positive and negative parts of prediction error project into the [deep network and hybrid temporal brain](pond.js). No energy is created by these signals. Sensation alone keeps the primary reactions and removes the new food predictions and prediction errors.

The effect on attention is designed. Its strength for a particular food is learned. An animal can learn the wrong association after overlapping meals. Only ordinary visible food uses the new attention bias. Other digestive experiences still affect the body.

## Moving a preference between fish

In each of 12 new seeds we drew 16 founder grazers from the first basin. An isolated donor copy digested four amber meals, each with 24 energy and a 160-tick interval, at fixed hunger 0.85. Only the six new learned estimates moved into a fresh copy. It retained its own neural weights and naive taste memories. The swapped control exchanged amber and pearl estimates. The erased control started with zeros.

The [swimming test](pleasure-study.cjs) used the Combined decision, body, temporal update and movement learner for up to 30 ticks. It started with a calibrated motion estimate, exploration off, no peers or current and two stationary foods. They began 24 units forward and 16 to either side. The second course moved amber three units farther forward. We required both foods in sight on both mirrored starts. That retained 187 of 192 founders on the equal course and 183 on the offset course. The endpoint was first mouth contact, before tasting.

| Copy | Amber first, equal | Amber first, offset |
| --- | ---: | ---: |
| Hungry, trained | 374 / 374 | 288 / 366 |
| Hungry, swapped | 0 / 374 | 0 / 366 |
| Hungry, erased | 187 / 374 | 2 / 366 |
| Nearly full, trained | 372 / 374 | 8 / 366 |
| Nearly full, erased | 187 / 374 | 0 / 366 |

Equal distances created a ceiling. We added the second course after seeing that result. At hunger 0.85 on the offset course, transferring the weights increased amber contacts by 77.4 percentage points per seed (descriptive paired 95% interval 69.2 to 85.5). At hunger 0.05 the increase was 2.1 points (−0.03 to 4.2). One hungry trained start reached neither food. The [individual results](pleasure-results.json) include first turn and attention share. Mirrored starts are paired observations of the same body.

## Does it help in the sea?

We used the same 12 seas as [v62](THE-PRICE-OF-TIME.md) with both timing predictions enabled, the original motion model and roll disabled. The [free-swimming results](pleasure-seas.json) span 900 ticks per sea. Each started with 93 founding grazers. The original [control](tempo-results.json) comes from the same seeds. Both studies use paired sea differences and a t multiplier of 2.201 without multiple comparison adjustment.

| Pleasure | Living founders | Young reaching 180 | Shelters |
| --- | ---: | ---: | ---: |
| Off | 610 | 195 | 329 |
| Sensation alone | 666 | 198 | 320 |
| Sensation and preferences | 623 | 201 | 308 |

The full system registered 9,885 gut reactions and 9,871 assigned lessons. It changed the number of young reaching age 180 by +0.50 per sea versus off (−2.03 to +3.03) and +0.25 versus sensation alone (−1.63 to +2.13). We found no clear reproductive benefit. The most promising exploratory result was sensation alone, with 4.67 more surviving founders per sea versus off (+1.30 to +8.03). That needs replication.

## Reproduce

Run these from the repository root. Playwright and Chromium are needed only for the browser check. Remove `--run` to read saved swimming trials.

```sh
node pleasure-check.cjs
node pleasure-study.cjs --run
node pleasure-seas.cjs
node pleasure-browser.cjs
```

To rerun the two new conditions against the v62 controls and regenerate the free-swimming data, use the following commands.

```sh
out=$(mktemp -d)
for i in $(seq 0 11); do
  for mode in full feel; do
    node pleasure-seas.cjs --one "$i" "$mode" > "$out/$i-$mode.json" || exit 1
  done
done
node pleasure-seas.cjs "$out"
```
