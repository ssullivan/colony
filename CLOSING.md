# Reading the Current · v73

[Try the two swimmers](https://ssullivan.github.io/colony/#current). Each copy has the same body and 40 strokes of practice in empty water. Both see a patch of algae. One also remembers how fast it appears to approach compared with the flow past its skin. Switch **Flow** from **Straight** to **Bend around rock** and replay the last few strokes. You can also reverse the estimate, change the current or try another body.

**Set up a grazing reef** previews a new Combined food-web sea. Choose **Watch the reef** for this controller. It stays optional, and older saves retain their settings. In a running reef sea, copy a grazer into the lane to try its own motor calibration with a fresh visual track.

## Two kinds of motion

The [swimming learner](PRACTICE.md) knows how its own effort tends to feel. That sensation is relative to the surrounding water. A fish can feel the same pressure as it swims toward the same rock in two different currents and still reach it at different speeds.

The grazer now compares two estimates of travel over up to 12 strokes. One comes from the shrinking visual range, rounded to four units. The other comes from the filtered forward pressure, rounded to 1/64. It estimates the last stroke's water-relative motion from the change in sensor response. It then fits a line through the accumulated difference between the two travel estimates. The slope is a short-term estimate of drift toward the target. A positive slope reduces effort. A negative slope increases it.

Each fish needs nine consistent views before adjusting its request inside the last 28 units. The short track is cleared on a lost view, a sharp change in alignment, a collision or a basin crossing. It can still confuse similar patches or mistake a turn for a current. There are no patch identifiers, true velocities or current readings in [the estimator](closing.js). The rule for using drift is hand-designed. Each animal learns its own baseline from swimming and contact. The short track can run while those learned weights are frozen.

In the practice lane, suspended particles follow the same local flow field as the swimmer. In the main aquarium, both renderers sample the water at two heights in each kelp stand. The tips of edible algae bend along the local rock face. These are visual responses. They leave the food contact points, physical field and energy ledger unchanged.

## What a forgiving rock changes

Twelve new schools of eight bodies each faced two rock shapes, three incident flows and two flow models. Each had 72 ticks. The comparison holds each body's learned calibration fixed, then repeats the approach while ignoring drift or reversing the sign of the inferred correction. The reversed copy still sees the consequences of its own strokes. The straight channel is a stress test that lets water pass through the wall. The second channel uses the sea's [local approximation](relief.js), which weakens normal flow and accelerates tangential flow near a rock.

| Flow | Watch | Ignore drift | Reverse estimate |
| --- | ---: | ---: | ---: |
| Straight, opposing | 179 | 0 | 0 |
| Straight, still | 192 | 192 | 192 |
| Straight, following | 149 | 0 | 0 |
| Bent, opposing | 192 | 177 | 122 |
| Bent, still | 192 | 192 | 192 |
| Bent, following | 192 | 192 | 165 |

Entries are meals out of 192. Moving water starts at ±0.55 units per tick. The still conditions are identical checks. Each flow model has 576 approaches per method.

The gain over ignoring drift was **56.94 percentage points** in straight flow (paired 95% interval 54.28 to 59.61) and **2.60 points** in bent flow (0.90 to 4.31). Every extra meal in bent water came from swimming against the current. In a following current the watchful fish took about three ticks longer on average, with less peak snout pain (0.172 versus 0.217). The simpler straight channel greatly exaggerated the feeding advantage.

## What happened in the sea

We ran the same 12 seeds as [v72](practice-seas.json) for 600 ticks in all five basins at width 1440. The first archived control was replayed with identical results. Each world started with 93 grazers and 15 hunters. The full policy and its control retain the existing motor and contact learning. World trajectories can diverge after the first changed stroke.

| Outcome | Watch | Ignore drift | Mean paired change per world, 95% interval |
| --- | ---: | ---: | ---: |
| Reef meals | 234 | 228 | +0.50 (−1.57 to +2.57) |
| Scattered patches | 49 | 38 | +0.92 (−0.11 to +1.95) |
| Founding grazers alive | 851 | 834 | +1.42 (−0.20 to +3.03) |

Of 1,116 founding grazers, 424 began an approach. Just 171 held a suitable view long enough to get an estimate near the film. Of those, 166 changed their requested thrust by more than one percentage point at least once. The estimate changed 3,845 requests by that amount. Later steering and safety reflexes can still modify the applied thrust. The meals and scatter counts include descendants. The food ledger balanced in every world.

All intervals use paired differences across 12 seeds and a t multiplier with 11 degrees of freedom. They are exploratory and unadjusted for multiple comparisons. There is no clear open-water advantage. Better tests would ask whether the fish can keep track of a patch through a brief turn and tell a new patch from one it just lost.

## Reproduce

The first group checks behavior and summarizes the saved [approaches](closing-study.json) and [worlds](closing-seas.json). The browser check needs Playwright and Chromium. The tensor check compares the working memory and physical trajectory on 32 approaches using JavaScript motor commands and rounded views.

```sh
node closing-check.cjs
node closing-study.cjs
node closing-seas.cjs
node grazing-browser.cjs --current
python python/check_closing.py
```

The following commands rebuild both archives. Each lane row stores meal, scattering, elapsed ticks and peak snout pain. The nesting order is school, fish, flow model, incident flow, rock face and policy.

```sh
set -e
node closing-study.cjs --run
out=$(mktemp -d)
for i in $(seq 0 11)
do
  node closing-seas.cjs --one "$i" > "$out/$i.json"
done
node closing-seas.cjs "$out"
```
