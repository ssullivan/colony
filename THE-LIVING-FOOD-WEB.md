# The Living Food Web · v54

[Open the food web](https://ssullivan.github.io/colony/#food-web) · [Long lives baseline](A-LONGER-LIFE.md) · [Training pool handoff](TRAINING-POOL.md)

Can three basins feed their own populations for 100 days? The test follows the energy stored in organisms and debris. It also asks whether a grazer gets about as much time to learn as it did in v53.

## Results

**The food web stays optional.** All three diets passed the energy and lifespan requirements. Hunters disappeared at least once in four or five seas per diet. Grazers persisted throughout all 36 runs. Long lives with the original food draw remains the default.

| Diet and raw records | Both roles throughout | Hunters on day 100 | Mean of grazer medians, ticks | Adult young per grazer founder by day 30 |
| --- | ---: | ---: | ---: | ---: |
| [Prey only](web-hunt-results.json) | 8/12 | 12/12 | 1,063 | 0.746 |
| [Mixed diet](web-results.json) | 7/12 | 12/12 | 1,099 | 0.757 |
| [Larger meals](web-larger-results.json) | 8/12 | 11/12 | 1,050 | 0.730 |

The largest recorded energy discrepancy was 0.00000114 units rounded up, across 1,080,000 basin checks. The results above come from the same twelve seeds under each diet. On the matching v53 seas the mean of the founding grazer medians was 1,035 ticks and 0.872 direct offspring per founder reached adulthood by day 30. Compared with those seas the changes in median life averaged +28, +64 and +15 ticks respectively. All three paired 95% intervals include zero. [Recompute the comparisons](web-check.cjs).

In the prey-only run of `longwater-0`, the first absence occurred at tick 3,036. By tick 10,000 there were 32 hunters again. Offspring can switch roles at birth, so an end-of-run census can miss a break in the food web. The chart shows counts every 250 ticks and marks the first recorded absence at its exact tick.

## What we tested

The first 12 `longwater` seeds from [v53](longevity-results.json) each start with the same 93 grazer and 15 hunter founders across three connected basins. Long lives stays on. The runner uses the same three-basin Combined setup and local body map as the previous study. Each run lasts 10,000 ticks, or 100 days. Each sea counts once. We retain the first tick either role disappears, even if a descendant later switches roles.

Three requirements govern adoption.

1. Every basin must balance after every tick to within 0.00001 energy units. This is a floating-point tolerance on cumulative transfers of millions of units.
2. Every sea must have both grazers and hunters throughout the run. Individual basins can be empty.
3. The mean founding grazer median must lie within 10% of the v53 value of 1,045 ticks. We use the same ten-tick observation boundaries. The baseline is the complete 24-sea study, with a separate comparison against the matching first twelve seeds.

## How the loop works

* **Sunlight and water.** [Sea](sea.js) updates every eight ticks. The [food web](food-web.js) moves algae, dissolved nutrients, debris and oxygen between adjacent water cells. A transfer leaving one cell enters another or stays at an impermeable boundary. Debris sinks. Mineral nutrients circulate upward. Algae and kelp convert nutrients to organic stores using local light. Dense growth shades deeper layers.
* **Food.** Every cell has its own ripening phase. More algae advances that phase faster. At release, a cell pays 0.025 concentration units for a particle. The cell must still be able to pay after resolving ledge geometry. The initial food, vent particles and hand feeding also cost algae. Particles can drift and change their edible fraction. Uneaten food decays at its last location. A full basin holds ripe food in the algae until space opens.
* **Beds.** [Kelp](kelp.js) puts a fraction of its photosynthetic uptake into buds. [Filter feeders](orchards.js) store algae. [Silt](silt.js) caches organic debris that fin strokes can release. [Learning grounds](grounds.js), when enabled, hold already paid particles while a patch recovers. An optional anemone needs local algae to fund a positive meal.
* **Animals.** Reserve energy, structural tissue, unabsorbed meals and the developing brood all count. A 63-unit conception pays for 55 newborn reserves, six units of tissue and two units of heat. Birth transfers the brood into the new body. Death returns all remaining stores to local debris, with the swallowed share of a capture going to the hunter.
* **Gut and waste.** A particle contains 45 gross energy units. A bud contains 32.4. Only a fraction may be digestible. Each of the twelve absorption steps returns the unused portion to debris at the animal’s current location. Harmful food costs reserves and produces nausea. The fish has no access to a packet's gross or future value. Ordinary expenditure returns 8% as organic waste and 92% as heat, limited by what the swimmer actually had left.
* **Travel.** [Passage](passage.js) records both sides of every transfer of organic matter or animals through either strait, including a pregnant animal with partially digested food. Nothing in the ledger goes to the nervous system.

The quantities and rates are simulation choices. One unit of organic concentration represents 1,800 energy units. Dissolved minerals can be reused but carry no available energy. A separate conservation check includes those minerals as material. The model does not represent individual chemical elements or predict real metabolic rates.

For each basin the expected store is opening stock plus captured sunlight plus incoming transfers minus outgoing transfers and heat. An independent inventory sums algae, kelp and filter feeder reserves, food, animals, debris and caches. The audit never repairs a mismatch. The tests deliberately remove one particle and verify that the discrepancy equals its energy.

## Controls and limits

An early pilot checked cells from the surface down. The 280-particle limit gave shallow layers first claim on empty slots. At tick 750 on the Sunlit Reef of `delta`, algae persisted in all six layers, but the lowest two had no loose particles. We stopped that pilot after observing hunter extinction. In all three reported conditions, the first opportunity rotates through all cells in each eight-tick group. A one-vacancy test exercises every depth.

**Prey only** keeps the earlier diet. A capture pays at most 58 units, using the original formula and a new limit of 94% of actual prey energy. **Mixed diet** lets hungry hunters taste food already within 16 units of their mouths. They cannot do this with prey in reach for capture, a full gut, during digestion cooldown or while asleep. The trigger uses the existing hunger signal above 0.65. The regular taste, rejection and delayed gut rules still apply. This rule was written by hand. It adds no sight, steering targets or knowledge of a food’s value.

A seed determines starting conditions. Different choices feed back into births, encounters and future generations. Paired counts describe the whole population response. The totals for offspring are measured at fixed times. A late birth has less time to reach age 180. The charts use archived Node runs. A live replay can diverge across JavaScript runtimes.

**Larger meals** changes only the physical transfer on capture in the prey-only web. The hunter swallows 80% of the animal’s total organic stores, subject to a cap of 85 energy units. The rest returns to local debris. Gut storage, digestion delay and steering stay the same. This third condition was motivated by the failures of the first two. It is an exploratory comparison on the same seeds.

## What a larger meal can and cannot fix

The [diagnostic replay](web-captures.cjs) follows hunters, counts their captures and measures energy transferred into their stomachs before digestion. The first two examples were selected after a population disappeared. They illustrate possible mechanisms and cannot estimate how often a change helps.

| Seed and cutoff | Food other than prey | Usual → larger captures | Mean energy per capture | Hunters at cutoff |
| --- | --- | ---: | ---: | ---: |
| longwater-0, tick 4,000 | None | 33 → 43 | 48.8 → 69.9 | 0 → 2 |
| longwater-3, tick 2,000 | Contact feeding in both runs | 16 → 29 | 46.1 → 65.6 | 0 → 6 |
| longwater-5, tick 2,000 | None | 29 → 21 | 44.6 → 57.5 | 4 → 0 |

On `longwater-0`, 21 of 33 original meals met the old 58-unit cap. Hunters swallowed 1,611 units out of 4,279 carried by prey. The larger share helped this sea through tick 4,000. The `longwater-3` diagnostic combines both interventions and is separate from the three archived trials.

On `longwater-5`, larger meals coincided with fewer captures, less total energy entering hunters’ stomachs (1,208 versus 1,292) and a first absence at tick 1,831. Ten of the 21 hunters that died with larger meals had never made a capture. Changes in birth timing, prey density and encounters can all affect this result. The next test should distinguish failure to encounter prey, failure to catch visible prey and failure to survive until absorption.

## Reproduction

The short checks need Node. The browser test also requires Playwright and Chromium. A served URL exercises the archive controls. The study uses six local workers by default. Set `WEB_WORKERS` for a different limit, and give `WEB_CACHE` a new directory when changing the model. The original prey-only run predates the extra feeding counters in the mixed-diet run. Rerunning it adds those counters without changing the decisions.

```sh
node food-web.cjs
node web-check.cjs
node web-report.cjs
node web-report.cjs ./web-hunt-results.json
node web-report.cjs ./web-larger-results.json
node web-captures.cjs longwater-0 hunt 4000
node web-captures.cjs longwater-0 hunt 4000 larger
node web-captures.cjs longwater-3 contact 2000
node web-captures.cjs longwater-3 contact 2000 larger
node web-captures.cjs longwater-5 hunt 2000
node web-captures.cjs longwater-5 hunt 2000 larger
node web-browser.cjs
WEB_DIET=hunt node web-study.cjs > prey.json
node web-study.cjs > mixed.json
WEB_DIET=larger node web-study.cjs > larger.json
node web-report.cjs ./prey.json
node web-report.cjs ./mixed.json
node web-report.cjs ./larger.json
```
