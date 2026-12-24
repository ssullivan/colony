# The First Hunt · v55

[Compare two childhoods](https://ssullivan.github.io/colony/#food-web) · [See a copepod](https://ssullivan.github.io/colony/#copepods) · [Research on fish food webs](FISH-ECOLOGY.md)

How does a fish survive until it is big enough to hunt? In Long lives all the founders enter at age zero. Every grazer is protected until age 180. In later generations a newborn hunter might find adult grazers immediately.

## The 100-day result

**Plankton first remains experimental.** The energy ledger balanced across 360,000 basin checks with maximum error below 0.00000117 units. The mean founding grazer median was 1,045 ticks. Both roles lasted continuously in eight of twelve seas, as in the prey-only web. Hunters disappeared at least once in seeds 3, 4, 5 and 11, then returned through offspring switching roles. All twelve finished with hunters.

Under the original food draw both roles persisted in 11 of 12 seas. In `longwater-3`, the first hunter gap began at tick 4,328. Over the 120,000 ticks of observation across those seas, 853 ticks had no hunters, compared with 5,717 in Plankton first. The original draw and the web also differ in nutrient cycling, currents of organic matter and the distribution of food. These figures cannot isolate which difference mattered.

| Founding hunter at tick 1,000 | Prey only | Plankton first |
| --- | ---: | ---: |
| Died before maturity | 0 | 3 |
| Died without seeing eligible prey while ready | 39 | 37 |
| Saw prey but died without reaching it | 48 | 43 |
| Reached prey but died without a catch | 5 | 8 |
| Died after at least one catch | 19 | 21 |
| Alive | 69 | 68 |

The groups differed early in life but had nearly identical survival at tick 1,000. Most hunters that died had never secured a fish. A sighting requires a visible, eligible grazer and room to feed. A remembered location does not count. Reaching prey means having an eligible victim in mouth range at the hunting decision. Escape, withdrawal, a blocked strike or another hunter taking the prey can prevent a catch. These are recorded events, not inferred intentions.

## The first 500 ticks

| Feeding rule | Reached maturity | Caught fish | Began absorbing a fish | Alive at 500 |
| --- | ---: | ---: | ---: | ---: |
| Prey only | 180 | 74 | 66 | 175 |
| Plankton first | 177 | 80 | 69 | 142 |
| Overlap | 177 | 79 | 66 | 141 |

All groups started with the same 180 hunters. Juveniles on Plankton first swallowed 326 meals. Of these, 149 were harmful. Survivors averaged 50.0 units of reserves at age 180, compared with 54.6 under prey only. Counting a death as zero remaining energy, the paired difference was −5.44 units with a descriptive 95% interval of −8.06 to −2.81. By tick 500 the survival difference was −18.3 percentage points [−24.4, −12.3]. The estimate for absorbing a captured fish was +1.7 points [−7.2, +10.5].

The overlap changed little. Only 13 founders ate plankton in the additional window, taking 14 bites between them. Net digestive intake per 100 grazer ticks averaged 16.59 for prey only, 16.81 for Plankton first and 16.82 for overlap.

### Was the problem the change in diet or the harmful meals?

Two [follow-up runs](diagnostic-results.json) used the same seeds. In the first, the observer changed every negative juvenile plankton payload to zero **after** the hunter chose to swallow. The packet still took up space, went through digestion and returned all its energy as waste. It supplied no benefit and caused no nausea. Later behavior could change because the animal no longer experienced that harm.

This control raised survival at tick 500 from 142 to 176 of 180, a difference of +18.9 percentage points [13.5, 24.3]. In the control 83 began absorbing a captured fish, compared with 69 under Plankton first. That difference was less clear, +7.8 points [−0.5, +16.0]. The control suggests that harmful meals explain much of the early survival loss. It does not establish that eating safe plankton beats starting with the original reserves. Prey only had 175 survivors.

With living copepods in place of some plankton, 142 survived and 72 began absorbing a fish. Copepods retained the same local chemistry as plankton. Changing the animal’s motion, growth and reproduction by itself did little to help young hunters through the first 500 ticks.

## Three comparisons

**The 100-day trial** uses the [same 12 seas as v54](THE-LIVING-FOOD-WEB.md). Each starts with 93 grazers and 15 hunters in three connected basins. We compare the [prey-only web](web-hunt-results.json) with [Plankton first](web-fry-results.json). The only intervention is a change in what a hunter can seek and swallow before maturity. The [original food draw](hunter-draw-results.json) is a separate reference for population gaps. It has no conservation ledger.

In Plankton first, hunters aged 0–179 can target small loose plankton using their usual food inputs. At age 180 they switch to eligible fish. They keep unfinished meals, learned tastes, places and recurrent state. All three hunting styles keep their steering, swimming costs and defenses. A bad bite can still hurt. The policy has no access to future meal values or the observer’s records. The age cutoffs are model choices. Real diet transitions can depend on size, habitat and what prey is available.

The experiment uses the original adoption criteria. We check every basin on every tick for an absolute energy discrepancy below 0.00001. Neither role can disappear from any connected sea, even briefly. We average the twelve founding grazer medians rounded up to ten ticks, using the same observation schedule as v53. This average must stay within 10% of 1,045 ticks. Role counts include juveniles. A hunter born to a grazer can restore a role after an absence.

**The 500-tick transition trial** compares those two diets with [a third group](transition-results.json) that keeps eating small plankton at mouth contact from age 180 through 279. During this overlap, steering follows fish and a fish in reach takes priority. The observer marks each captured meal and counts its first positive absorption. Any hunter that dies before absorption stays in the denominator. We also track net digestive energy per 100 grazer ticks. The overlap is an experiment in Node only.

**The 15-day copepod trial** compares Plankton first with [a separate sea containing small animals](copepod-results.json). The first 16 eligible plankton particles in each basin become copepods with the same starting positions and energy. If fewer are available, the model uses only those present. The replacement changes the life cycle of part of the food supply. It does not add a food subsidy. Copepods and ordinary food compete for the same 280 loose food slots.

## A tiny animal without a neural network

Across twelve 15-day seas, all 36 basins still held copepods at the end. The count balanced exactly. There were 576 founders and 9,251 births. Grazers ate 1,543, young hunters ate 101, and 3,880 died uneaten. The remaining 4,303 included descendants as far as generation eight. Copepods were numerous enough to occupy about 43% of the nominal loose food capacity by day 15. A longer run could expose crowding or collapse. The worst basin energy discrepancy was below 0.00000045 units.

By day 15, adding copepods to Plankton first changed the mean number of grazers from 66.8 to 66.2 and hunters from 7.75 to 5.83. The paired hunter difference was −1.92 [−4.17, +0.34]. This comparison gives no clear evidence that adding this prey species helped hunters.

* A copepod drifts with the current. Every 23 ticks it turns, then kicks for five ticks. Each one has a phase, heading, energy reserve, age and reproductive cycle. Its path needs no target map, extra random stream or trained controller.
* Every eight ticks it grazes local algae. It can store up to 72 energy units and returns 20% of its meal to debris. Respiration uses up to 0.46 units. The [ledger](food-web.js) tracks a copepod’s changing mass in the food pool.
* A parent with at least 60 units and an available slot can spend 26 after 96 ticks. Its offspring starts with 24 and two leave as heat. A further 96 ticks must pass before the next birth. Founders have staggered lifetimes and offspring live at most 480 ticks. Uneaten remains become debris. There is no rescue spawn.
* Young hunters and grazers meet them through the existing plankton channel. The edible portion depends on local chemistry and cannot exceed the animal’s energy. A swallowed copepod goes into the gut, and unused material eventually returns as waste. Cyan colouring and the [close-up mesh](forage.js) are for human observers.

This is a simplified consumer in the simulation. Its development, food chemistry, lifespan and movement are assumptions. The short trial tests population and energy accounting. It cannot establish long-term coexistence or a benefit from learning.

## Reading the comparisons

The paired life chart follows the same founding ID through tick 1,000 in both seas. It shows death and first fish capture. The two lives diverge as soon as the diet affects movement or food availability. Swimmers alter one another’s future opportunities, so the unit of comparison is a sea. Intervals use paired differences across the twelve seeds with 11 degrees of freedom. They are exploratory and cover several outcomes on seeds already used for development.

The 100-day histories record grazer count, hunter count, surviving founding grazers and their direct young reaching 180 every 250 ticks. The copepod histories insert living copepods after hunter count. In the paired founder records, the first entry always uses prey only, the second uses Plankton first. A missing event means it had not happened within the observation window. A missing reserve means death before the maturity census.

## Reproduce the studies

Use a new cache directory after changing the simulation. The runner saves complete seas and checkpoints the long runs every 1,000 ticks. A retry with the same directory resumes the study. A directory should contain only your own runs. Optional arguments after the worker count select one or more of `draw`, `early`, `fry`, `overlap`, `diagnostic` and `pods`.

```sh
node first-hunt.cjs
node food-web.cjs
node hunter-batch.cjs /tmp/first-hunt 4 draw early fry overlap diagnostic pods
node hunter-report.cjs /tmp/first-hunt draw > hunter-draw-results.json
node hunter-report.cjs /tmp/first-hunt fry > web-fry-results.json
node short-studies.cjs /tmp/first-hunt overlap
node short-studies.cjs /tmp/first-hunt pods
node short-studies.cjs /tmp/first-hunt diagnostic
node hunter-report.cjs
node short-studies.cjs
node web-browser.cjs
```

The last three commands read the checked-in results or exercise the browser. The browser check requires Playwright and Chromium. Give it a served site URL to test the archived comparisons. The [instrumented runner](hunter-study.cjs) records events after migration and keeps the observer separate from the animals. The [transition runner](transition-study.cjs) follows individual meals through absorption.
