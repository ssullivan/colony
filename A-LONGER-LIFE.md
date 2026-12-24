# A Longer Life · v53

[Explore the paired seas](https://ssullivan.github.io/colony/#lifespan) · [Founder records and population counts](longevity-results.json)

The question is whether a grazer can survive long enough to have more experiences while the sea still supports its predators. A 12-sea pilot from Claude on v49 suggested three changes to the energy budget and life cycle. We tested the combination on 24 new seas. All three changes are rules we set for the simulation.

## Results

**Long lives is the default for fresh Combined seas.** The median rose in all 24 pairs. With the pilot’s ten-tick sampling, the mean of the medians rose by 390 ticks, or 59.6%. All 48 schools reached their medians before the study ended.

| Decision measure | Original | Long lives | Result | Target |
| --- | ---: | ---: | ---: | ---: |
| Mean of the founding grazer medians | 654.6 ticks | 1,045.0 ticks | 1.596× | ≥ 1.50× |
| Mean grazers, days 12 through 30 | 92.1 | 93.7 | +1.8% | Within 20% |
| Seas with hunters on day 30 | 23 | 24 | 24 of 24 | ≥ 22 of 24 |

The paired 95% interval for the lifetime ratio was **1.477 to 1.728**. The observed ratio passed. The interval includes effects a little below the target. Measuring at the exact death tick instead gives 649.3 and 1,039.8 ticks, a ratio of 1.601.

**The timing of the census matters.** The interval for the ratio of the seven-census grazer averages was 0.914 to 1.137. At the final census alone there were 90.4 versus 109.3 grazers, **20.9% more** (interval +9.1% to +35.0%). A day-30-only population test would have failed. The longer runs planned for the food web need to check whether this difference persists.

| Other measurements | Original | Long lives | Paired difference, 95% interval |
| --- | ---: | ---: | ---: |
| Founding grazers alive on day 18 | 12.3% | 35.1% | +19.9 to +25.8 percentage points |
| Founding grazers alive on day 30 | 2.8% | 23.3% | +18.1 to +22.7 percentage points |
| Meals per founding grazer | 10.73 | 18.31 | +6.86 to +8.28 |
| Adult young per founding grazer by day 30 | 1.043 | 0.899 | −0.217 to −0.074 |
| Grazer births by day 21 | 222.0 | 101.5 | −135.4 to −105.5 |
| Peak generation | 6.13 | 4.29 | −2.21 to −1.46 |
| Mean hunters, days 12 through 30 | 7.17 | 7.10 | −1.15 to +0.99 |

Meals per founder increased in all 24 seas. Only five seas had more adult young per founder. For an individual example, choose `longwater-2` and grazer #2 in the lab. It lived 854 ticks and had one adult offspring under Original. Its twin lived 2,577 ticks, ate 18 meals and had no adult offspring by day 30. A longer window for learning comes with slower turnover.

Energy depletion accounted for 79.3% of recorded grazer deaths under Original and 67.1% with Long lives. The experiment changed three rules together, so these pairs cannot attribute the gain to any one of them.

## What changed

Start a new **Combined** sea and choose a **Life history**. You can replay the same seed with **108 · Original** and **108 · Long lives**. A new school starts with the same animals, food and weather under both rules. Saved populations keep their rules.

| Rule | Original | Long lives |
| --- | ---: | ---: |
| Founders per basin | 31 grazers, 5 hunters | 31 grazers, 5 hunters |
| Minimum age for capture | 35 | 180 |
| Ordinary body cost | 100% | 60% |
| Earliest grazer conception | 180 | 400 |
| Minimum grazer energy for conception | 118 | 170 |
| Wait after delivery before next grazer conception | 0 | 500 |
| Gestation | 75 | 75 |
| Energy charged at conception | 63 | 63 |
| Age limit | 6,000 | 6,000 |

A tick is one simulation step. A displayed day is 100 ticks. Body maturation remains at 180. The original nursery lagoon already protects juveniles up to that age. Caves remain refuges. Protection prevents capture. A hungry juvenile can still run out of energy.

The [new setting](nursery.js) changes only one line of the body budget for both roles. The [simulation](pond.js) scales the ordinary metabolism charge after its existing hunting, resting and sleep adjustments. The costs of neural activity, breathing, fin movement, signaling and defense stay the same. The original charge for a brood reserves 55 energy for a newborn and spends eight more. The parent must survive until delivery. The new wait starts **at delivery**, so consecutive grazer births must be at least 575 ticks apart. Hunters retain their original reproductive rules.

The earlier options for smaller schools, 100 ticks of protection and 240 ticks of recovery remain available. This release leaves the food supply, world physics, brains and senses unchanged.

## How to read the experiment

Each of the 24 seeds from `longwater-0` to `longwater-23` ran twice for 3,000 ticks. The three connected basins share one seed and count as one replicate. Every arm started with 93 grazer founders and 15 hunters, for 2,232 matched grazer pairs. The [runner](longevity-study.cjs) uses the original three-basin Combined setup with the local body map. The two populations evolve independently after initialization. The founder selector in the lab compares starting twins. Neither individual is a control for the other's later food supply or neighbors.

The decision to change the default uses three tests fixed before inspecting the new runs. All three must pass.

1. **Lifetime.** For each sea, find the first ten-tick boundary at which at most half its founding grazers are still alive. Average those 24 medians within each arm. Long lives must reach at least 1.5 times the original average. With 93 founders, the exact median is the tick of the 47th death. All animals enter at tick zero. Those still alive at the end have an unknown lifespan beyond 3,000. As in the pilot, an unreached median contributes the study horizon to the decision statistic.
2. **Grazer population.** Count all living grazers, including descendants, at 1,200, 1,500, 1,800, 2,100, 2,400, 2,700 and 3,000 ticks. Average within each sea and then across seeds. The ratio of these averages must be between 0.8 and 1.2 inclusive. The final census alone can tell a different story, so it is shown separately.
3. **Hunter persistence.** At least 22 of the 24 Long lives seas must still have a hunter at tick 3,000. One hunter anywhere in the three basins is enough. This is a snapshot. A role change at birth can bring hunters back into a sea.

The [shared scoring code](longevity.js) checks that all pairs are present and matched. The [report](longevity-report.cjs) resamples whole pairs 20,000 times for descriptive 95% percentile intervals. The thresholds use the measured ratios and counts. The intervals express uncertainty across seeds.

## Interpreting the other measurements

* **Meals** count packets that start absorption before the founder leaves the study. Several arrivals can share a digestive sensation. Each meal need not provide an unambiguous lesson.
* **Births** use the pilot's window. Count grazer offspring of all generations born by tick 2,100, including those that later died. A later birth would have less than 900 ticks of follow-up.
* **Adult young** count direct offspring of founding grazers observed alive at age 180, including offspring that switch to hunting. They can outlive their parent. Divide by all 93 grazer founders, including those that died without reproducing. Late births have less follow-up. A fixed-time count favors faster reproduction.
* **Peak generation** is the deepest generation reached by any swimmer, including hunters, during the run. Later generations can disappear before tick 3,000.
* **Energy depletion** includes starvation, harmful meals and all other routes to zero reserves. This figure uses grazer deaths across all generations. The 6,000-tick age cap cannot end a life in this trial. The other recorded cause is capture.
* **Live counters** start with a fresh Combined sea. A census follows movement, captures and migration. It counts each founder once and records the exact tick when half have died. Older saves lack this history. Opening the lab does not infer who was alive in the past.

Longer lives can create more chances to learn. Measuring how much the fish benefit from learning requires a separate intervention on memory. Reproduction should also be compared by generation when the rules change the time needed to raise young.

## Replay checks

The first v49 pilot seed, `elder-0`, reproduced both sets of population counts, founder medians, meal counts, grazer deaths by cause and births. No pilot seed contributes to the decision.

The records use Node.js 22.23.2. A browser can follow the same rules and still diverge. On `longwater-0` with Long lives, the starting positions, orientations, energy and body traits matched. After one tick, four pitch angles in Chromium 153 differed from Node at floating-point precision. Both runs reached the exact median at tick 1,088 and retained 25 founders and three hunters at tick 3,000. At that point Chromium counted 147 grazers and Node counted 142. Repeating this sea in Node with the browser’s steering blend, passive personal model and live census produced the exact same study record as the original Node run. The lab always draws its comparison from the archived data.

## What comes after the lifetime test

The remaining food web experiments are proposals. New senses are on hold until the single decision rule passes its test.

* **Energy cycle.** Track each basin’s light input, heat loss and transfers between basins. Recycle carcasses, waste and leftover food through debris, nutrients, algae and plankton. Require algae to pay for each new plankton particle. The ledger must balance to rounding error. In 12 seas over 10,000 ticks, both roles must persist and median grazer life must stay within 10% of the step 1 baseline.
* **Living food.** Start with a swarm that rises at night, then a slow-growing snail population. Vary each habit across seas. Test each in isolation by giving a few grazers perfect knowledge of the habit. Continue only when that knowledge is worth at least 10 energy per grazer. Apply the same test to shellfish, scavengers and hunter routes.
* **One decision.** Let each fish compare expected benefits, harm, travel and breathing costs for all visible targets. Keep urgent breathing and danger responses. Require a gain in net energy over the current steering blend across 24 seas, with no increase in harmful bites or decline in survival.
* **Memory.** Compare a lifetime with the animal’s own memories, a same-sea transplant, an opposite-sea transplant and erased memories. Then test brain architectures with each fish learning independently. Count offspring reaching adulthood and report follow-up time by generation.

## Reproduce

The report reads the committed records. Running the full study uses six worker processes by default. Set `LONGEVITY_WORKERS` to choose a different count. An optional `LONGEVITY_CACHE` directory stores each completed run separately. Use a fresh directory if the implementation changes. Playwright with Chromium is needed only for the browser check. Pass a served URL to check the interactive charts.

```sh
node longevity.cjs
node longevity-report.cjs
node longevity-browser.cjs
node longevity-study.cjs > rerun.json
node -e "require('./longevity-report.cjs').report(require('./rerun.json'))"
```
