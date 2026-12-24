# Swallow or spit?

[Try a taste](https://ssullivan.github.io/colony/#sample) in a paused copy of a grazer. On a phone, the menu below the title switches between labs. Select a recent sample, then vary its bitterness. The recorded choice stays fixed. The replay uses the same hunger and pre-contact forecast with the grazer’s **current** taste memory. A new fish can try a hypothetical meal before it finds food.

## What reaches the animal

The [food oracle](FOOD-ORACLE.md) identified a large benefit from knowing nutritional value. That code stays outside the live page. The additional sensory pathway in [tasting.js](tasting.js) gets one noisy, five-level reading at contact. Surface chemistry follows the local bloom with a time constant of 9, 14 or 22 ticks, depending on food type. The core still changes more slowly with temperature and travel. The two use separate tables. Some safe foods are bitter. The sensor adds the difference between two independent uniform draws scaled by 0.38 before rounding to one of five levels. It has a private random stream.

The existing visual system still recognizes the three food classes. Visibility, prior experience, stomach capacity and sleep still decide whether a contact is possible. Ordinary plankton, amber and pearl are eligible. The mouth bypasses hand feeding, freshly sifted food, kelp, vent food and prey. A positive approach forecast above 0.65 bypasses the paid test. Otherwise the test costs 0.45 energy. The decision happens within that tick. This version models no extra handling time.

Each bitterness level starts with 1.5 observations’ worth of prior belief, from +1 at the mild end to −1 at the bitter end. The starting aversion is a design choice. The response blends 75% of the taste estimate with 25% of the forecast that brought the fish to the food. Hunger lowers the acceptance threshold from −0.06 toward −0.32. The threshold and mixing weights are fixed. Earlier networks, including the sparse readout, still influence approach and the forecast.

Rejection leaves the food available and spends no patch stock. A short jet displaces loose food six units along the fish’s heading, subject to rock collisions. A fish ignores that whole flavor for 24 ticks after rejection. For both accepted and rejected food, the last contact score for that flavor biases attention with diminishing influence over 100 ticks. There is no particle identifier. A fish can avoid a harmless lookalike or chase a harmful one.

Only swallowed food can train the five responses. Each associated trace keeps its bitterness level. Later, the gut apportions a signed sensation among remembered bites by order and timing. Each response accumulates the credited signal and the corresponding weight. A spit produces no training label. This introduces a selection bias, since a consistently rejected taste has few chances to teach the fish anything. Children start with the same prior and no lessons.

## Matched seas

Run these commands from Colony with Node.js. The first run launches up to six workers. The probe uses two. The browser check uses Playwright and a Chromium executable set via `CHROMIUM`.

```sh
node tasting.cjs
node tasting-study.cjs > tasting-results.json
node tasting-probe.cjs > tasting-probe.json
node tasting-report.cjs
node tasting-browser.cjs
```

The [study](tasting-results.json) compares four policies over 600 ticks in each of 12 new paired seeds. All grazers in both basins share the treatment, including descendants. Measures follow the original founder grazers across migrations and stop at death. Each seed gets equal weight. Intervals use paired seed differences and a two-sided 95% Student t interval. These exploratory comparisons have no adjustment for multiple outcomes.

* **v33** keeps the existing sparse brain and automatic ingestion on eligible contact.
* **Scrambled** substitutes the coating of a random eligible particle in that basin at each sample. It can select the original food. Sampling fees, noise and learning are unchanged.
* **Fixed** keeps real coatings, the innate aversion and short flavor memory. Only the five learned responses are frozen.
* **Learned** is the combined controller with all five responses updated from delayed digestion.

Net energy is the change in balance through death or tick 600 plus 55 per conception. A dead fish stops paying costs. Retained energy additionally accounts for undigested meals in survivors and discards balances and gut contents at death. Distress is the share of observed founder ticks with respiratory distress above 0.12. The report checks energy conservation across absorbed food and remaining gut contents.

## Would a second taste help?

The [probe](tasting-probe.json) repeats the first six learned runs. At each sampled contact it checks whether moving the reading up or down by one level would change the decision. If so, an isolated copy takes the next noise draw from the same surface, averages the two scores and pays a second fee. The observer scores potential food energy at that instant less fees. Rejection earns zero food energy. Only the original choice affects the fish. Paths, hunger and all later experiences are identical. The report checks every replay against the founder totals of the original run.

The uncertainty bars in the viewer include rejected food. These are counts from a separate experiment. They describe the food these grazers encountered and chose to test, which can differ from the distribution of all food in the sea.

## What changed

Each policy followed the same 1,128 starting grazers across the 12 seeds. Values are per founder except for percentages. Distress is a percentage of founder time.

| Policy | Harmful bites | Other bites | Net energy | Still in gut | Retained | Survival | Distress |
|---|---:|---:|---:|---:|---:|---:|---:|
| v33 | 1.312 | 4.671 | −6.09 | 4.95 | −12.52 | 48.05% | 3.55% |
| Scrambled | 1.172 | 4.130 | −14.63 | 6.46 | −20.11 | 44.41% | 3.36% |
| Fixed | 0.690 | 4.689 | −2.17 | 8.00 | −7.69 | 52.04% | 3.40% |
| Learned | 0.672 | 4.646 | −3.67 | 8.04 | −8.97 | 51.95% | 3.34% |

Compared with v33, learned tasting reduced harmful bites in every seed, with a mean difference of −0.64 [−0.73, −0.55]. Other bites changed by −0.025 [−0.224, +0.175]. Survival increased by 3.90 percentage points [+0.12, +7.68]. The change in net energy of +2.42 [−1.99, +6.82] remains uncertain. Compared with scrambled readings, learned tasting improved net energy in every seed by an average of 10.96 [8.41, 13.52].

**The sensory cue did most of the work.** The learned policy rejected 1,929 of 5,348 samples. Of these, 1,718 would have caused harm. Just 36 decisions differed from applying the starting reflex with that same hunger and approach forecast. Relative to fixed tasting, survival changed by −0.09 percentage points [−1.73, +1.55] and net energy by −1.50 [−3.24, +0.24]. The measurements give little evidence that the learned response improves this task. They leave open whether a different pattern of exposure would favor learning.

The six-seed replay recorded 2,566 samples. At bitterness 2/4, 226 of 710 were harmful. Even at 3/4, 89 of 579 would have been safe. A second sample on 1,276 close calls reversed 197 decisions. Of those changes, 132 corrected the sign of the decision and 65 introduced an error. After fees, the potential benefit per recheck averaged +0.072 [−0.175, +0.318] energy. We left the second sample out of live behavior.

A useful next test would vary how surface chemistry relates to food quality between habitats. A grazer would have to decide when to trust its own limited experience over a familiar reflex. That test should keep the same noisy receptors, account for never trying a rejected food, and evaluate on unseen seas.
