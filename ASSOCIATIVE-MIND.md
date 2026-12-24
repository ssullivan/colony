# Can a scent warn a fish?

[Run the twin test](https://ssullivan.github.io/colony/#twins) · [Explore the feeding grounds](https://ssullivan.github.io/colony/#grounds)

One pairing was enough to change a swimmer’s first turn when the same scent returned in safe water. Transplanting two memories transferred the response. The test isolates a learned association in a circuit we designed. It does not establish subjective pain, spontaneous discovery of the circuit or improved survival.

## The twin experiment · v40

Three copies of a single hybrid swimmer start from the same brain and body, with empty contact predictors. All receive the same two four-tick odor presentations. One gets a flank impact at the end of A, another receives no impact and the third gets the same impact at the end of B. The third copy controls for a lingering general reaction to being struck.

[The assay](twins.js) holds the fish in place and clamps its four smell receptors to two distinct patterns with a third background pattern in between. The tap goes through the ordinary contact pathway. The deep and hybrid networks, their recurrent states, awake forecast updates and new contact learners run during conditioning. Free movement, feeding, sleep and the rest of the ecology are suspended. After 160 background ticks we clear residual soreness and pulse levels in every copy. All receive the same test water. Each odor probe reads one decision with learning frozen. No skin input, obstacle signal or withdrawal is allowed at test time.

[The study](twins-results.json) uses eight founding grazers in each of 12 seeds. It balances the order of presentation and the side of the tap within each seed. The browser presents A first and lets you choose the side. Individual responses vary. Each turn lies between −1 and 1. Sign the turn so positive is away from the tapped flank. Subtract the neutral twin’s turn on A from the paired twin’s turn on A. Then subtract that same difference on B. This removes the ordinary preference for one odor and the tendency to turn after an impact regardless of odor.

| Intervention at recall | Mean cue-specific change in turn |
|---|---:|
| Intact | 0.84404 |
| Clear 32 SSM states, preserving 16 GRU cells | 0.84436 |
| Clear the sleep replay buffer | 0.84404 |
| Clear contact events | 0.35190 |
| Clear generalized odor associations | 0.49559 |
| Clear both contact events and odor associations | 0.00002 |
| Clear those two stores, SSM, replay and routing statistics | 0.00002 |
| Give the neutral twin the paired twin’s events and odor associations | 0.84413 |

For intact copies, the difference on A was 0.84425 and on B was 0.00021. Pairing the tap with B instead yielded 0.84384 in the opposite comparison. The contact memories were sufficient to reproduce almost all of this response in a neutral copy. The two memory stores share the same training pulse, so their effects need not add up.

Sleep replay held eight entries in each founder copy. Its entries predict food availability and the awake controller does not consult them directly. Deleting them immediately before one awake decision cannot test the long-term role of sleep. Likewise, deleting SSM state at recall leaves earlier effects of that state in other parts of the brain. A tiny residual after erasure could travel through other recurrent states.

## A small mixture of experts

Each predictor forecasts six directional skin signals on the next stroke. These are strengths on a zero-to-one scale. They are not probabilities.

* **Proximity** uses coarse water displacement from nearby surfaces within 16 units. Six body-relative readings leave short traces. Coincident contact strengthens the matching channel.
* **Scent** learns a generalized response around up to eight four-receptor patterns. Safe exposure to similar scents weakens it.
* **Episode** retrieves up to eight recent contacts using scent, pressure and the apparent shape and range of the nearest visible kelp. When no canopy is visible, the absence of that cue is itself shared by many locations.

The [gate](associations.js) uses past errors in open water and near surfaces separately. Its three weights sum to one. The calibrated option also fits a response scale from the correlation between previous predictions and new pulses. It starts at zero, so one unfamiliar tap alone cannot turn on a calibrated response. The lab defaults to the unscaled adaptive mixture so you can isolate the associations after one tap.

Predictions reach the same sensory currents as local contact, at reduced gain. A programmed motor response can turn, change fin effort, brake or accelerate. Sleep, alarms, escape and respiratory distress can prevent it. Only fresh contact during movement trains these predictors. Defended attacks happen later in the step. Gut and gill reactions retain their own pathways, including the [delayed association between meal scent and gut response](plumes.js). No rock ID, coordinates, hidden food values or predicted future events enter the learners.

### Do the predictions help?

[Six pilot seas](experts-results.json) produced 214,312 awake strokes, including 1,399 with a fresh, quantized contact. The adaptive mixture steered. Every expert made its own forecast before the same action and the same outcome. Equal weighting scored 480.60, adaptive weighting 322.75 and scent alone 286.06. Always predicting zero scored 90.10. The initial mixture overreacted in safe water.

We then added calibration and tested [six fresh seas](scale-results.json) with the same adaptive steering. Scores are mean squared errors per skin region multiplied by one million, averaged equally over seas. Lower is better.

| Forecast | All 215,371 strokes | Only the 1,053 impact strokes |
|---|---:|---:|
| Proximity | 1,217.20 | 68,031.00 |
| Scent | 243.24 | 12,706.31 |
| Episode | 412.95 | 14,058.72 |
| Equal mixture | 415.76 | 18,561.57 |
| Adaptive mixture | 284.73 | 13,331.20 |
| Always zero | 74.11 | 16,213.90 |
| Calibrated adaptive mixture | 66.28 | 14,368.45 |

Calibration beat silence overall in all six seas. It also weakened forecasts on actual impacts relative to the unscaled mixture. The impact subset is selected using the outcome and cannot rank models by itself. These are on-policy observations. Avoiding a correctly anticipated impact can make a forecast look like a false alarm.

### Does mixing still help after calibrating each expert?

In [six more seas](matched-results.json), the **calibrated** adaptive mixture controlled the fish. Each expert and the equal blend got its own matching online calibration using exactly the same strokes. A separate observer reproduced the adaptive controller’s scale at each prediction before seeing the outcome. Across 221,767 awake strokes, including 1,092 impacts, we found the following mean errors.

| Calibrated readout | All strokes | Impact strokes only |
|---|---:|---:|
| Proximity | 85.84 | 16,550.36 |
| Scent | 85.88 | 17,318.89 |
| Episode | 86.28 | 17,324.96 |
| Equal mixture | 84.95 | 16,685.70 |
| Adaptive mixture | 84.68 | 16,981.11 |
| Always zero | 91.23 | 19,205.00 |

The adaptive mixture beat the calibrated equal blend on five of six seeds. Its mean advantage was only 0.27 units. An individual expert had the lowest error on three seeds. These samples support keeping calibration and testing the mixture further. A larger network and a more sophisticated router would need stronger evidence. Do not compare absolute errors across these three studies as a controlled intervention. Each used different seeds and the third also changed steering.

### Do they hit fewer rocks?

A separate [12-seed pilot](warning-results.json) compared the original body map, learned proximity alone and an always-cautious proximity response for 600 ticks. Each sea began with 108 animals. Counts follow founders including hunters. Impacts include defended attacks, while the learner trains only on movement contacts. Rapid and late repeats count ticks with a strike within eight ticks or more than 32 ticks after the animal’s previous strike. The obstacle may differ.

| Measure | Body map | Learned proximity | Fixed caution |
|---|---:|---:|---:|
| Impacts per 1,000 living ticks | 6.91 | 5.72 | 4.99 |
| Rapid repeats per 1,000 | 4.99 | 3.94 | 3.81 |
| Late repeats per 1,000 | 0.42 | 0.51 | 0.26 |
| Survival at tick 600 | 56.94% | 57.33% | 58.18% |

The learned version had more late repeats in nine of 12 seas. It also had fewer total impacts on average, with substantial variation between seas. There is no convincing evidence here of superior navigation from learned proximity. This experiment did not compare the full mixture against fixed caution.

## The Learning Grounds · v39

Each basin has 18 optional feeding grounds. Every region has one bed per ordinary flavor. A bed can hold one newly spawned loose particle of the same flavor in that region. The next window comes every 82, 90 or 98 ticks. If the slot is empty, nothing appears. A particle that would expire before the window remains loose. The stored particle keeps its initial food value, coating and expiry deadline, counts toward the ordinary cap and rejoins the ordinary chemistry updates upon release. The original local stock, spawning draws, diet changes and regional nutrition tables remain in use. Harvest and competition can change later spawn success, so actual calories consumed can differ.

A persistent local plume marks each flavor. A short rising signal from the bed reaches the existing garden sensors around release. The controls also allow grounds without these added scents. A return harvest requires leaving by more than 55 units or entering a different basin, then eating from the same bed on a later release. This observer record never reaches the brain.

[Six paired seas](grounds-results.json) ran for 600 ticks with body signals, ordinary Combined steering, no new contact predictors and 93 founding grazers per sea. Reuse follows the [v38 definition](THE-FEELING-BODY.md), including a clean delayed reaction, a different particle, a later visit and similar sensed conditions. The patch intervention includes timing, anchoring, plume and garden guidance.

| Per founding grazer unless specified | Drift | Grounds |
|---|---:|---:|
| Ordinary contacts | 5.49 | 5.44 |
| Clean reactions | 1.43 | 1.56 |
| At least two reuse visits | 2.87% | 7.17% |
| Reuse visits per 1,000 living ticks | 0.37 | 0.68 |
| Harmful bites | 1.20 | 1.14 |
| Net energy | 8.40 | 4.27 |
| Survival at tick 600 | 55.02% | 56.81% |
| Hunters left per sea | 16.17 | 15.17 |

Grounds increased the share with two reuse visits in all six pairs. The gain of 4.30 percentage points falls short of our [ten-point target](LEARNING-LIFETIME-PLAN.md). Mean net energy fell. The 20.33 later harvests per sea include descendants and are a separate measure. The difference between finding another example and using it well remains open.

New Combined seas retain ordinary drift and the original local body map. The **Twin test** controls allow enabling the predictors across all three live basins. **Learning grounds** can add feeding beds without removing existing residents. Both settings also appear when starting a new Combined sea. Neither experiment changes old saves on load.

## Reproduction

Run from the repository root. Browser checks need Playwright and Chromium. The free-swimming trials run hundreds of thousands of brain decisions and can take several minutes.

```sh
node memory.cjs
node memory-browser.cjs
node twins-study.cjs > twins-results.json
node grounds-study.cjs > grounds-results.json
node warning-study.cjs > warning-results.json
node experts-study.cjs > experts-results.json
node experts-study.cjs fresh > scale-results.json
node matched-experts.cjs > matched-results.json
node memory-report.cjs
```
