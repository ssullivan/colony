# Field School · v79

[Try a forecast](https://ssullivan.github.io/colony/#field-school) · [Recorded swims](https://ssullivan.github.io/colony/field-v79.json.gz) · [Paired scores](field-study.json) · [Long spells of murk](field-depth.json) · [Live decisions](field-live.json) · [Forced waits](field-wait.json)

In [Tide School](TIDE-SCHOOL.md), fish practised in water that cleared much more often than the water they encountered later. Always predicting murk beat every student. This time a small recurrent network trained on free swims beat that rule in all 12 new test seas. We still have very little evidence that knowing when the water will clear improves navigation.

## What the student learns

The question stays the same. From a short view, will sight reach 64 pond units at least once in the next 16 strokes? The network receives four current readings. They are sight range in four-unit bins capped at 64, brightness, adapted contrast and felt pressure. Sight range is a coarse signal supplied by the simulation. It can still be measured in empty water. The other readings use existing body receptors. No position, clock, route, sea identity, food, rock geometry, outcome or teacher probability enters the network.

* **Graduate** uses a 12-cell GRU and a sigmoid readout. Its training weights stay fixed while its hidden state changes every observed stroke. A break in observation or migration clears that state.
* **Personal learning** starts from the same fit. After each completed short-view forecast, the swimmer adjusts its own 12 output weights and bias in proportion to the error and the stored activations. A 0.012 step size, 0.999 retention and a ±0.5 limit bound each change. Freezing learning suspends those changes. Only this personal adjustment can persist across breaks and migrations.
* **Current view only** is a separately trained 12-unit tanh network using the same signals and objective. **Erase recent memory** sets the GRU state to zero for the current prediction. This tests dependence on history with the weights and current input held fixed.

In the optional Combined modes, each grazer gets the same pretrained starting model. Its recurrent state and any weight adjustments belong to that fish alone. Newborns start without their parents' memories. This is a specialized visibility forecast in the route planner. The rest of the Combined brain, including safety overrides and the separate forecast of body sensations, stays in control of its usual tasks.

Choose **Release graduates** to set up five basins, water senses, moving sediment and the graduate. The **Route planning** selector also offers **Personal learning**. The regular pond defaults are unchanged. The replay lets you hide the future, inspect the 12 cells, choose a twin and reveal the next 16 strokes. It starts fresh at the beginning of a recorded segment. It includes deliberately selected good predictions, misses and false alarms. The first two examples require 16 earlier strokes without clear water. The overall scores below use every eligible test window.

## Training and evaluation

We recorded the v78 graduate policy in 24 wide, five-basin worlds for 600 strokes each. Each started with 93 founding grazers. We recorded only the founders' available observations, splitting at interruptions and migrations. The first 12 seeds, named field-train-0 through field-train-11, supplied 249,019 complete short-view windows including 5,725 clearings. The remaining 12 seeds, field-test-0 through field-test-11, supplied 255,966 windows with 5,296 clearings. A window needs a starting sight bin at most 12 and 16 further consecutive observations. Incomplete windows are omitted. Adjacent windows overlap.

Training used PyTorch on CPU, seed 7901, 20 epochs of binary cross-entropy at the natural event frequency, and AdamW. Each block scores up to 64 strokes with up to 32 preceding strokes as context. Each target is scored once per epoch. Test replay uses the full uninterrupted history. Both trained networks see the same training split. The archive also contains the original v78 probability for scoring, excluded from training and all four inputs.

### Forecasts on identical test observations

Brier error is the mean squared difference between predicted probability and the zero-or-one outcome. Lower is better. We average within each sea, then give each of the 12 seas equal weight. Detection counts pool the windows, using the planner's existing 25% threshold. These counts describe overlapping views, not independent weather events.

| Predictor | Brier error | Clear windows detected | False alarms |
|---|---:|---:|---:|
| Graduate | **0.01579** | 2,513 | 3,258 |
| Personal learning | 0.01616 | 2,745 | 4,069 |
| Current view only | 0.02056 | 0 | 0 |
| Constant training frequency | 0.02064 | 0 | 0 |
| Always murky | 0.02108 | 0 | 0 |
| Graduate with memory erased | 0.02305 | 19 | 935 |
| Tide School v78 | 0.05246 | 3,657 | 34,197 |

The graduate reduced error by **25.1%** relative to always predicting murk. Its paired error difference was −0.00529 (95% interval −0.00684 to −0.00374). The difference versus the current-view network was −0.00476 (−0.00607 to −0.00345). The graduate beat both in every test sea. Personal updates caught 232 additional clear windows but produced 811 more false alarms. Their error was 0.00036 higher (+0.00010 to +0.00062). Intervals use the 12 paired seed differences and a t multiplier of 2.201. These are within-simulator tests.

### Does it just remember seeing clear water a moment ago?

After seeing the first replay, we ran two additional checks. A simple frequency table learns on the training seas how often water clears for the current visibility bin and the count of clear views in the previous 16 strokes, grouped as 0, 1–4, 5–8, 9–12 and 13–16. The graduate's mean error was 0.00105 lower than this table (paired interval −0.00163 to −0.00047).

We also required all 16 previous observations to be present and below 64. Across 227,923 such windows, the graduate scored 0.01076 versus 0.01196 for always murky and 0.01176 for the frequency table. At the 25% threshold it detected only 502 of 2,659 clearings. The smaller advantage here and many misses are important limits. These comparisons are exploratory.

## What happens when fish can act?

The model reaches the existing inspection decision on blocked routes to remembered meals. In a controlled transfer, we supplied the first recorded history to a fish facing a split reef and erased that history in its twin. They saw identical rock and had identical current body signals. The graduate predicted 55.7% and slowed to inspect. The twin predicted 4.6% and swam on. The history was transplanted for that check.

We separately ran the personal-learning policy in the 12 test worlds. Of 308 blocked decisions only nine, involving eight fish, were eligible to start an inspection. Both versions of the GRU recommended swimming on at all nine. In a second pass we copied the entire world immediately before each decision. One copy continued normally. The other began inspecting, with movement physics and all safety overrides still active. We simulated the decision stroke and 16 additional strokes, including beyond the recording cutoff when needed.

Neither branch found a clear view in any pair. Only two inspections finished, and neither revealed a distant surface. Contact with rock occupied 54 fish-strokes when swimming on and 40 when inspection was initiated. All fish survived this short interval. Slower motion itself could explain the difference. Nine decisions give no reliable estimate of a navigation or survival advantage. A useful next experiment would compare braking alone, taking a look and turning away at a wider range of hazards.

## Replay or retrain

Download [field-v79.json.gz](https://ssullivan.github.io/colony/field-v79.json.gz) for the complete streams. The two arrays are `training` and `test`. Each sea has a seed and uninterrupted `traces`. A trace records a fish ID, starting stroke and rows. The first four columns are sight divided by four and capped at 16, then brightness, contrast and pressure multiplied by 64. The fifth is the archived teacher probability multiplied by 10,000 and rounded. Keep it out of the inputs. Reset recurrent memory at each trace boundary. Personal changes may carry across traces of the same fish in one sea only. Keep the [v78 standardized schedule](VISIBILITY.md) for comparisons with identical external water.

From the repository root, with Node and PyTorch available, run

```sh
node field-check.cjs
node field-study.cjs --replay
node field-depth.cjs
node field-live.cjs
node field-wait.cjs
python python/check_field_school.py
python python/train_field_school.py field-v79.json.gz --out /tmp/field-retrained.js
cmp field-weights.js /tmp/field-retrained.js
node field-browser.cjs
```

The browser check needs Playwright with Chromium. Replaying saved data takes much less time than generating all the worlds. To record again and regenerate the scores, use

```sh
dir=$(mktemp -d)
for i in $(seq 0 23); do node field-record.cjs "$dir" "$i" || exit 1; done
python python/train_field_school.py "$dir"
node field-study.cjs "$dir"
node field-depth.cjs --run
for i in $(seq 0 11); do node field-live.cjs --one "$i" > "$dir/$i.json" || exit 1; done
node field-live.cjs "$dir"
for i in $(seq 0 5); do node field-wait.cjs --one "$i" > "$dir/wait$i.json" || exit 1; done
node field-wait.cjs "$dir"
```

The live and wait checks use the recorded v79 policy and its six worlds with eligible inspections. If the policy changes, those counts can change too.
