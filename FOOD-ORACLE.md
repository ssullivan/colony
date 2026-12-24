# How valuable is better information in Colony?

[Compare policies in the browser](https://ssullivan.github.io/colony/oracle.html) · [World model plan](WORLD-MODEL-PLAN.md) · [v32 simulator](https://github.com/ssullivan/colony/tree/16424516b8a8274eaeabd1e09cb2e20e4f711170)

A swimmer should be able to profit from a lesson before we spend time teaching it. We gave a small group of grazers privileged information and measured what they could do with it. All experiments run outside the live simulation. No new behavior is inherited.

## Findings

**The fish gained most when they knew both where to go and what to avoid.** In the combined controller, knowing food value alone added 35.78 units of net energy per founder over the local rule. A map alone added 15.69. Giving both added 99.39. The gain beyond adding the two effects was 47.92 units, with a paired 95% interval from 29.43 to 66.41.

The map brought the combined grazer to more meals, including more harmful meals. It averaged 8.10 bites with the map and 5.68 under the local rule. Harmful bites rose from 1.28 to 2.00. Exact value at the mouth allowed a grazer to refuse every harmful bite. That is an optimistic test of the value of tasting. Real receptors can be wrong, and investigating food should have a cost.

| Controller and information | Net energy | Harmful bites | Distress | Alive | In surviving stomachs |
|---|---:|---:|---:|---:|---:|
| Native v32 | −15.18 | 1.48 | 4.15% | 46.35% | 3.20 |
| Combined · local | −11.18 | 1.28 | 3.20% | 46.35% | 2.26 |
| Combined · value | 24.61 | 0 | 3.06% | 55.73% | 7.50 |
| Combined · location | 4.51 | 2.00 | 4.69% | 45.31% | 4.70 |
| Combined · both | 88.22 | 0 | 5.37% | 67.19% | 14.73 |
| Combined · shuffled local | −30.55 | 0.92 | 4.10% | 38.02% | 2.43 |
| Combined · shuffled map | −28.18 | 1.61 | 3.66% | 36.98% | 2.09 |
| Combined · planned arrival | 92.43 | 0 | 4.43% | 68.23% | 17.99 |
| Direct · local | 4.83 | 1.94 | 3.38% | 47.40% | 5.79 |
| Direct · value | 57.23 | 0 | 3.76% | 63.54% | 9.41 |
| Direct · location | 50.45 | 2.72 | 6.23% | 50.52% | 6.04 |
| Direct · both | 186.93 | 0 | 7.55% | 79.17% | 28.73 |
| Direct · shuffled local | −9.11 | 1.38 | 4.17% | 48.96% | 1.67 |
| Direct · shuffled map | 5.49 | 2.52 | 8.29% | 49.48% | 4.01 |
| Direct · planned arrival | 188.87 | 0 | 6.46% | 79.17% | 27.29 |

Net energy, harmful bites and stomach contents are per starting founder. [Inspect all seeds and switch outcomes](https://ssullivan.github.io/colony/oracle.html). The paired results below use differences in unrounded measurements.

- **Information mattered.** With the map, assigning the right values beat shuffled values in all 24 seeds under both controllers. The advantage was 116.39 energy for combined steering (95% interval 103.65 to 129.14) and 181.44 for direct steering (164.06 to 198.83). Shuffling local values leaves solitary visible food unchanged.
- **Steering mattered too.** With exactly the same information rules for both map and value, direct steering gained 98.72 more energy (82.95 to 114.48), winning in all 24 seeds. Survival rose by 11.98 percentage points (4.60 to 19.36). Distress rose by 2.18 points on average, with an interval spanning zero (−0.51 to 4.86). Direct steering with both signals also beat direct local steering by 182.11 energy, at a cost of 4.17 more distress points (1.31 to 7.04).
- **Predicting future chemistry offered a smaller opportunity.** Planned arrival added 4.22 energy over exact current values under combined steering (−7.08 to 15.51) and 1.93 under direct steering (−8.03 to 11.90). Both intervals span zero. In the independent fixed-path check, 479 of 12,646 delayed bites changed sign. Hindsight was worth 0.40 energy per delayed bite over perfect sensing at first sight. That is a conditional calculation on the meals the native fish reached.

**The next experiment should let a grazer taste a food particle, remember it and steer back toward it.** The map test leaves room for a more selective pursuit controller. A useful test would give the animal a noisy sample with a small cost, hide the particle for a while, then ask whether it can reach it before a competitor. Keep a separate measure of respiratory cost. The sweep pilot below found much weaker evidence for choosing when to disturb sand under the body.

## The comparison

For each of 24 new seeds, `offshore-01` to `offshore-24`, we selected four of the original grazers in each basin by a separate seeded shuffle. The same eight founders get the same treatment together in each copy, starting at birth. All 108 original residents, their descendants, the food, predators, currents, sediment and chemical changes run normally. Each seed has 15 worlds, giving 360 runs of 600 ticks, 192 focal founders and 2,880 measured lifetimes including survivors. A fish can die early, move between basins, lose a target to a competitor or reproduce. No replacement joins the study group.

The two steering systems receive seven feeds each. An additional **native** world runs the original v32 policy. Changing the way the targets are ranked can affect results all by itself. Compare a feed with **local** for the information effect and local with native to see how much the test apparatus matters.

| Feed | Available food | Value used to rank and accept it |
|---|---|---|
| Local | Visible | Learned taste |
| Value | Visible | Exact current nutritional value |
| Location | All exposed particles in this basin | Learned taste locally, one common prior at a distance |
| Both | All exposed particles in this basin | Exact current nutritional value |
| Shuffled local | Visible | Current values permuted among those particles |
| Shuffled map | All exposed particles in this basin | Same permutation procedure over the basin |
| Planned arrival | All exposed particles in this basin | Exact particle evolution for the estimated travel time, conditional on availability |

Visible means within that swimmer’s normal range and line of sight. The map reports food positions even on the other side of a reef. It excludes hidden caches, unspawned food and the other basin. This distinction matters for the separate sediment pilot below.

For each shuffled feed, each fish uses its own random circular ordering of particles and assigns each the next particle’s value. An object keeps its random key while it remains in the world. Adding one item changes one existing pairing. This preserves the distribution on each decision. A single visible particle always keeps its label. Two items with identical values can trade labels without any effect. The private random stream never advances the simulation’s generators.

### Steering and contact

All experimental feeds use a common chooser. Estimate food energy as 16 plus 16 times learned taste locally, with the ordinary learned aversion cutoff below −0.34 unless hunger reaches 0.87. Unseen mapped items get 16 when their quality is unknown. Discard negative estimates. Rank the remainder by estimated energy less 0.18 per travel tick. This cost is a fixed heuristic. The real body pays the usual cost of its movements.

The combined controller receives the selected target in the ordinary motor planner. Its evolved steering blend, schooling, memory, sleep and reflexes retain their usual roles. Direct steering turns toward the same kind of target, uses speed according to alignment and distance, and corrects depth using vertical velocity. Motor limits are unchanged. Safety conditions take priority and the eight-tick movement layer still runs. Both groups continue using their ordinary brains to perform other tasks.

A fish can only take the closest accepted particle within the normal 16-unit contact radius, with clear sight, room in its stomach and an awake controller. A refused particle stays in the water. Perfect current value prevents harmful bites by construction. It also changes which items the fish pursues. This comparison combines targeting and admission at the mouth. It does not isolate the price of a new taste action.

### Energy, risk and reproduction

- **Net energy** is final balance less starting balance plus 55 per conception. A conception takes 63 from the parent, so the eight-unit expense remains a cost. The 55 measures committed investment even if the parent dies before delivery. Net energy stops at death using the last measured balance. A predator can end the life of a well-fed grazer.
- **Retained energy** counts the same investment, gives dead fish zero remaining reserves, and includes the signed unabsorbed portion of food in surviving stomachs. Pending food may include future harm. The raw records include the packet count and signed remainder at death too. Each swimmer’s absorbed energy plus its remainder must match everything swallowed.
- **Harmful bites** count negative meals at ingestion. **Distress** is the share of observed fish ticks above 0.12 respiratory distress, up to and including the last tick. **Survival** is the share alive at 600 ticks. We keep these outcomes separate because a swimmer can trade safety for calories.

For each policy, calculate one mean per seed over its eight founders. For distress, use the fraction of that seed’s observed fish ticks. Subtract matched means, then give every starting seed equal weight. Intervals use the paired mean ± 2.069 standard errors with 23 degrees of freedom. These are exploratory estimates across many comparisons. The eight fish interact, and diverging populations change the entire subsequent ecosystem. The results describe these particular policies and worlds.

### Sensing, prediction and hindsight

The projected feed estimates contact time from horizontal and vertical distance, allowing 12 and 10 units of contact range respectively. It uses the larger travel time at the fish’s forward and vertical speeds, rounded up. At contact the delay is zero. It evolves an isolated copy of each food particle through the true future tide, regional changes, temperature, drift and conditioning rules. It sees no future fish movements. A turning delay, blocked route, rest, missed opportunity or interception can make the prediction wrong.

A second measurement uses **actual** arrival times. Replay each unchanged native world. For every swallowed particle, record its value on first awake sight, its projected value at planned arrival and its value on the tick of ingestion. Check the projection again with the actual elapsed time. A discrepancy above 0.00000001 aborts the run. Compare three accept-or-refuse rules on exactly the same routes and offers. Accept a meal when the corresponding value is nonnegative. Foregone harmful meals count as zero. This separates the value of perfect timing on known trips from the harder problem of deciding which trip to attempt.

This last measurement is conditional on observed bites. It omits food overlooked or lost to others, and keeps routes and later opportunities fixed even when a rule would refuse a meal. It cannot tell us how an omniscient free-swimming planner would change the ecosystem.

## Matching bites for brain experiments

The [reference data guide](BITE-DATA.md) gives the join keys, field definitions, exact timing controls and a single-seed reproduction command for [all 16,181 bites](oracle-bites.json).

## Short pilot on v32

The pilot used 12 separate seeds. Over 800 ticks there were 929 grazer deaths. The median age among those deaths was 390 ticks with a median of three bites and a mean of 3.93. Another 858 grazers were alive at cutoff. These include later births. Early deaths are overrepresented, so this is not a lifespan estimate. Of 10,614 natural grazer bites, 2,414 were harmful.

- At 24 sweeping opportunities we ran both a sweep and a nonsweep for 120 ticks. Fourteen patches held food. Eleven released a particle, nine were eaten by the sweeper and one by another animal. Knowing the cache state beat a blind policy with the same expected sweep count by 0.81 absorbed energy less sweep fees, with a paired interval from −3.13 to +4.74. The decision was local. No grazer could use the cheat to find a distant cache.
- On the first eligible bite per seed we tracked one grazer for 360 ticks. Rejecting negative food gained 41.67 on that same partial energy measure, with an interval from −3.51 to +86.85. Choosing the best-valued item from the existing attention targets gained only 0.47 over choosing the nearest, with an interval from −22.66 to +23.61. The pilot omits metabolic costs and pending digestion from its score. It motivated the longer experiment.

## Reproduction

Use Node.js with the v32 simulator and the experiment files in this repository. The main study can resume using an empty checkpoint directory dedicated to this exact experiment version. Change the worker count to fit the available CPU and memory.

```sh
node oracle-check.cjs
COLONY_WORKERS=8 COLONY_CHECKPOINTS=./offshore-run node oracle-study.cjs > oracle-results.json
node oracle-bites.cjs > oracle-bites.json
node oracle-report.cjs
node oracle-report.cjs --json > oracle-summary.json
```

For a repeat comparison using the current combined brain, retain the original log for each policy. The `log` field in the swimmer records covers only meals that were previously or simultaneously selected as a target under an experimental feed. Each entry is a five-item array of elapsed ticks, true value when first targeted, true value swallowed, estimated travel ticks and the score supplied before travel cost at first targeting. The separate ordinary bite file uses first sight instead.

For the earlier pilot run the following separately.

```sh
node food-oracle.cjs > food-oracle.json
node food-focus.cjs > food-focus.json
node food-report.cjs
```
