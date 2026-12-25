# The silver school · v55.1

Can a small fish learn when to interrupt a chase?

[Set up a silver school](https://ssullivan.github.io/colony/#shoal), start the sea and let it swim. Look for a silver body with a gold tail. Reopen the food web and select a silver in your basin. The six bars show its current memory state. The percentage estimates the chance of seeing a hunter in the next 12 ticks.

**The first trial found no clear advantage for the little brain.** A simple recent sighting rate made better predictions. Silvers did change the food web. After 15 days, seas with learning silvers contained about 159 fewer copepods per sea than the original copepod trial.

## A third kind of fish

Silvers live in their home basin. They eat copepods, which graze on algae. The original study used age protection. Since [v94](ENERGY.md), hunters can catch silvers and grazers from birth. Physical shelter still matters. The original grazer and hunter census stays separate so adding a school cannot inflate their survival or reproductive scores.

Six free food particles per basin supply the founding fish at their original locations and energy. The 18-fish basin limit includes young. A silver can see a hunter within 74 units, a copepod within 90 and neighbours or kelp within 95. Ledges can block sight. All schoolmates choose a direction before any of them move. They align, leave room between bodies, head for copepods, drift toward kelp and flee visible hunters. Escape takes priority in every treatment.

A bite pays 62% of a copepod's energy up to 32 units. The rest enters the debris pool. The fish waits 44 ticks between feeding attempts. A parent needs 76 units and at least 180 ticks since birth or its last offspring. It spends 36, giving 34 to the young and releasing two through respiration. A captured silver sends 80% of its reserves up to 38 units to the hunter's delayed digestion. The rest stays at the kill site. Starvation and age 1,600 also end a life. These are simulation choices. The short trial ends before the age limit.

## What the brain can learn

Each learning silver inherits 36 slightly mutated weights. Six recurrent tanh cells mix their prior activity, two adjacent cells and four local cues. Those cues are a visible hunter, available copepod proximity, nearby school size and visible kelp. Each newborn starts with empty memory and its own untrained readout.

When no hunter is visible, the fish retains its forecast and six cell values. Twelve ticks later it checks whether it saw a hunter at least once during that window. Prediction error adjusts the readout and bias. A risk above 10% slows a pursuit and gives more weight to the school and nearby kelp. The readout learns sightings. The rule connecting risk to swimming is hand-written.

| Mode | Brain cost per tick | Steering |
| --- | ---: | --- |
| Reflexes | 0 | Local rules |
| Forecast muted | 0.0008 | Local rules while the predictor learns |
| Learning | 0.0008 | Local rules plus forecast caution |

## Paired pilot

The same 12 seeds and opening energy as the [copepod trial](THE-FIRST-HUNT.md) ran for 1,500 ticks per mode. Each arm started with 216 silvers. All 36 basins per arm still had silvers at the end. The largest absolute energy discrepancy in any basin on any tick was below 0.00000053.

| Totals across 12 seas | Reflexes | Forecast muted | Learning |
| --- | ---: | ---: | ---: |
| Births | 218 | 233 | 225 |
| Eaten by hunters | 15 | 15 | 17 |
| Other deaths | 162 | 167 | 172 |
| Alive at day 15 | 257 | 267 | 252 |
| Copepods eaten | 792 | 821 | 709 |
| Pursuit strokes changed by caution | 0 | 0 | 1,055 |

The mean final population difference per sea was −0.42 silvers against reflexes (paired 95% t interval −6.08 to +5.25) and −1.25 against muted forecasts (−5.02 to +2.52). Those counts include offspring. Captures were rare. The learning arm ended with 199.9 copepods per sea against 358.6 without silvers (difference −158.7, interval −214.7 to −102.6). That comparison includes the change in starting food distribution.

The learning arm recorded 11,293 positive outcomes in 414,772 completed forecasts. Its mean squared probability error was **0.02266** against **0.02167** for each fish's exponentially updated recent rate. Lower is better. With steering muted, the scores were 0.02412 and 0.02173. Adjacent forecasts overlap and only surviving fish finish a lesson. Treat these as descriptive scores. The independent comparison unit is a sea.

The next useful comparison would let the recent rate control the same caution rule, then measure survival of the original cohort and offspring reaching adulthood. Longer runs still need to establish persistence. All three modes remain optional.

## Reproduce

Run from the repository root. The first two commands check the model and the [archived results](shoal-results.json). The last two regenerate the archive. Use a fresh directory for each code revision because the batch runner resumes saved sea files.

```sh
node shoal-check.cjs
node shoal-report.cjs
node hunter-batch.cjs /tmp/colony-silvers 4 shoal learn mute
node shoal-report.cjs /tmp/colony-silvers
```

With Playwright and Chromium installed, run `node web-browser.cjs` to exercise the setup, live inspector, save and reload, and both renderers.

## Remembering the last sighting · v56

Every learning silver now compares four predictions on the same experiences. A new option lets each one steer. The original six-cell mode and forecast-muted control remain available. All five modes pay the same cost and run all four predictions. Reflex-only schools remain separate.

* **Six cells** uses the recurrent readout described above.
* **Recent rate** gives each newly resolved outcome 3% weight.
* **Lifetime rate** starts with one positive in 20 virtual observations.
* **Time since sighting** separates forecasts made 1–3, 4–12, 13–48 or more than 48 ticks after a sighting. Never having seen a hunter has its own history. Sparse groups borrow eight observations at the fish’s lifetime rate. Each lesson updates the group recorded when the prediction was made.

The 12 new seas use seeds `returning-tide-0` through `returning-tide-11`. On the 433,376 completed predictions from the muted schools the recent rate scored 0.02123, time since sighting 0.02168, the six cells 0.02343 and the lifetime rate 0.02579. These use mean squared probability error. Time since sighting beat the network by 0.00184 on average across paired seas (95% t interval 0.00055 to 0.00313). Its difference from the recent rate was uncertain (0.00048, interval −0.00030 to +0.00127).

| Steering source | Founders alive out of 216 at 1,500 ticks | Young reaching 180 ticks | Cautious pursuit strokes |
| --- | ---: | ---: | ---: |
| Six cells | 111 | 206 | 2,179 |
| Muted | 116 | 214 | 0 |
| Recent rate | 110 | 207 | 2,786 |
| Lifetime rate | 115 | 206 | 5,368 |
| Time since sighting | 114 | 206 | 1,785 |

We found no clear benefit to founder survival or offspring reaching adulthood. Use `node silver-report.cjs` to check the [archive](silver-results.json). To regenerate, run `node silver-study.cjs /tmp/returning-tide 4` followed by `node silver-report.cjs /tmp/returning-tide`. The runner requires a new directory.
