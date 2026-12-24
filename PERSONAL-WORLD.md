# The personal world model · v41

[Look eight strokes ahead](https://ssullivan.github.io/colony/#future) or [try different movements](https://ssullivan.github.io/colony/#imagine).

**The fish became better at forecasting their sensations. Better steering remains an open question.** Each animal learns from its own life. New Combined worlds run the model in **Forecast only** mode. Swimmers keep their existing steering, including the long-range planner. Existing saves can add the model from the lab. The **v40 · original** setting omits it on a fresh start.

## Follow one forecast

Pick an animal and choose **Test on a copy**. The lab clones all three basins and waits up to 16 ticks for a forecast. Each check follows that swimmer even if it migrates. **Next forecast** continues the same copy, including predictions already underway. **Back to live readings** discards it. The original pond stays paused.

The amber dot is the prediction issued before the movement. The diamond shows the later sensation. The band uses recent root mean squared error plus a small allowance for an unfamiliar action. It is a heuristic and has no guaranteed coverage. Each animal remembers six recent checks, its largest miss and five recent meal reactions. Choose **When two plans disagree** on the hosted page to inspect all 24 recorded choices. The initial example is the largest improvement. Two other examples favored the old policy.

The [Four futures lab](https://ssullivan.github.io/colony/#imagine) also shows the personal predictions in new comparisons. Its older plots use measurements taken after movement. The new model observes the next decision boundary, including signals that arrived since movement. The two measurement schedules can disagree.

## What changed in the brain

The [model](personal.js) is a small online predictor in the existing Combined brain. A fish inherits the imagination system’s learning rate and sensitivity to breathing effort. Its own forecasts, errors, taste updates and remembered experiences start empty. Sensory history and learned weights travel with it across the straits.

1. **Observe.** The swimmer senses hunger, gill effort, respiratory distress, nausea, nearby danger, skin discomfort, pressure, grit, fullness and relief. Additional inputs include pressure change, intended movement, pitch, the apparent proximity of visible kelp, a visible target’s strength and estimated taste, the optional contact warning and two body-clock signals. The learner receives no absolute positions, chemical values, hidden food stores, predator identities or simulation branches.
2. **Predict.** For hunger, gill effort, distress and pressure, extrapolate the recent trend conservatively. Estimate how fast nausea, soreness and relief fade from successive observations. Start other forecasts at the current reading. A shared 22-input linear model learns the remaining change. Each of four maneuvers has a six-input correction. The swimmer adjusts the influence of these corrections separately for each outcome using earlier prediction errors. It also issues occasional ordinary-swim predictions to learn between maneuvers.
3. **Choose.** The older planner still proposes continuing, easing off, rising or sweeping where possible. Optional personal steering favors low hunger, effort, distress, nausea, danger and skin discomfort. It gives some credit for fullness and relief, and penalizes uncertainty. It retains the original proposal unless a move improves the score by more than 0.006. Exploratory choices and safety responses retain priority. The shuffled control changes to a deterministic random alternative on the same eligibility rule. It can choose the same move as the model. Once trajectories diverge, the intervention counts can differ.
4. **Check.** Eight ticks later the fish compares its prediction with felt outcomes before fitting the weights. Danger means a direct predator sighting at any of the next eight decisions. The other targets use the last reading. The window stays open if a reflex interrupts the maneuver. This estimates what follows an attempted move, including retreat. Sleep, disabled controls and deaths discard missing outcomes. No animal learns from an observer’s copy.
5. **Digest.** At swallowing, another small readout estimates a later signed gut reaction using flavor, pressure, four scent receptors, the earlier taste estimate and a mouth sample when available. The revised version also uses the fish’s own history of gut responses. Learning uses the existing fallible assignment of reactions to remembered bites. Several physical meals can contribute to one sensation. The new gut readout never decides which meal to accept.

## Two rounds of tests

Each round used eight seeded seas for 400 ticks with the standard 108 founders, predators, ordinary drift, the v38 body map and no optional v40 anticipatory steering. Forecasting, personal steering and shuffled steering started from matching worlds. Offspring participated. Histories overlap, so each sea has equal weight in the averages. Intervals below resample paired seas 10,000 times. These small experiments do not estimate lifetime fitness.

The [first round](personal-results.json) extrapolated a trend for most sensations and started danger forecasts at zero. Its mean squared error was 0.008736 against 0.010407 for trend alone and 0.006979 for holding the current reading. The model beat the weaker comparison and lost to the stronger one. Its personal choice improved immediate cost three times, tied 17 and worsened it four times. Many ties came from switching to Continue on nearly equal predictions. [Free-swimming results](personal-live.json) also showed no clear population benefit.

We revised the starting predictions and retained the old policy on close calls. [Eight fresh seeds](personal-fresh.json) tested those changes together. Comparisons within this second round use identical observations. Differences between rounds also reflect different seeds.

| Error across ten outcomes | Hold current | Trend | Revised starting prediction | Full personal model |
|---|---:|---:|---:|---:|
| All 35,936 completed forecasts | 0.007800 | 0.011225 | 0.007232 | 0.007061 |
| 12,825 planned maneuvers | 0.008441 | 0.009328 | 0.007700 | 0.007410 |
| 644 interrupted maneuvers with later readings | 0.040858 | 0.041505 | 0.040337 | 0.032955 |

The full model reduced error from holding the current reading by about **9.5%**, with a paired absolute reduction of 0.000738 (95% interval 0.000639 to 0.000851). It beat holding and trend on all eight seeds. The learned corrections improved on the revised starting prediction by 0.000171 (0.000078 to 0.000275), winning on seven seeds. Most of the improvement over holding came from how the model starts its predictions.

Of 37,935 issued forecasts, 914 crossed sleep, 206 were lost with the swimmer and 879 were still pending when observation ended. Of 671 interrupted forecasts, 644 got later readings. Those included 235 danger events. Across all observed forecasts, 1,483 included danger and 2,432 ended with a skin signal. Danger error fell from 0.016660 to 0.014789 compared with holding. For grains, holding was slightly better.

**Meal prediction got worse.** Across 2,916 units of assigned gut feedback the prior estimate scored 0.402155 and the new readout scored 0.429547. Error increased by 0.027393 (0.019354 to 0.034982). These are predictions of the assigned sensation, which can be misattributed. The feeding policy remains unchanged.

## Did the moves help?

For each forecast-only sea, take the first three eligible disagreements among distinct grazers starting at tick 120, separated by at least 80 ticks. Recreate the exact starting world for each intervention and force one move. Compare realized discomfort using the same cost as the planner without the uncertainty penalty. Regret is the excess over the cheapest available outcome. Costs do not reward a depth change by itself.

Across 76 copies for 24 decisions, 14 maneuvers were interrupted. Every copy survived through measurement. The new choice won four times, tied 18 times and lost twice. In 12 ties, the two fish felt different pressure. Mean regret was 0.078046 with original steering and 0.073737 with personal steering. The 95% paired interval for the improvement spans −0.084525 to 0.093903. The 16 cases with no interruption yielded two wins and 14 ties. Excluding interruptions also excludes several of the costliest encounters.

[Free-swimming results](personal-fresh-live.json) show means across the eight fresh seas. Each condition includes all residents, including hunters and descendants.

| Outcome | Forecast only | Use forecasts | Shuffled alternatives |
|---|---:|---:|---:|
| Living at tick 400 | 116.38 | 116.00 | 116.25 |
| Births | 33.00 | 32.13 | 32.38 |
| Harmful meals | 90.50 | 91.50 | 93.63 |
| Mean respiratory distress | 0.00423 | 0.00402 | 0.00387 |
| Mean skin discomfort | 0.00720 | 0.00694 | 0.00692 |
| Absorbed energy per living tick | 0.17155 | 0.16847 | 0.17074 |

The estimated population difference between personal and original steering was −0.375 residents (−1.50 to 0.75). The shuffled control also reduced average discomfort. Steering and nutritional decisions need separate evidence before promotion.

## Cost and reproduction

On one shared desktop, a Node benchmark alternated which copy advanced first. After 60 warm-up ticks, median time across 180 ticks was 39.06 ms for v40 and 41.34 ms with personal records. The 95th percentiles were 55.43 and 61.79 ms. At 98 residents, records added about 10,860 serialized bytes per animal. The two states agreed exactly after stripping the new records. Timing includes all three basins and excludes browser rendering. A physical phone was not tested.

Browser checks require Playwright and Chromium. Study scripts write JSON to standard output and progress to standard error.

```sh
node personal.cjs
node personal-browser.cjs
node personal-bench.cjs
node personal-study.cjs > personal-results.json
node personal-study.cjs live > personal-live.json
node personal-study.cjs new > personal-fresh.json
node personal-study.cjs newlive > personal-fresh-live.json
node personal-report.cjs --pilot
node personal-report.cjs
```
