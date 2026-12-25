# Tide School · v78

[Visit the school](https://ssullivan.github.io/colony/#tide-school) · [Shared visibility schedules](visibility-v78.json) · [Replay protocol for Compass](VISIBILITY.md) · [Crossings](tide-study.json) · [Free seas](tide-seas.json)

Can a fish learn whether to wait for clearer water before ever seeing a fork? In [v77](SECOND-LOOK.md) the only teaching signal came after completing an inspection. Only two attempts finished in 12 seas. Here each grazer gets ordinary visual experience before release. It can keep learning away from obstacles.

## What transfers

The student practises holding position through three 112-stroke sequences of moving sediment. No obstacle, food, map, exam outcome or steering label enters the lessons. Practice is independent for each founder and costs no time or energy in the live sea. The optional modes under **Route planning** all enable the same moving sediment. The existing default is unchanged.

The prediction is whether visibility will reach 64 units at least once within the next 16 strokes. The predictor bins the current sight limit into four-unit steps. For short views it uses one of three categories (below 24, 24–35, 36–51) and whether the binned limit increased, decreased or stayed still over four strokes. This is a coarse reading of the simulator’s visual range. Fish cannot infer it from the absence of rock alone. The model also keeps a second estimate that ignores the trend.

Each personal table starts with one positive and one negative pseudocount. Predict first, then score the forecast made 16 strokes ago. Interrupted sequences discard pending observations. At graduation each context retains at most eight effective observations in the same positive proportion. Only those counts transfer. A swimmer can update them throughout its life. Migration clears recent history but keeps fitted estimates. Offspring start with empty tables. The combined brain's other networks and inherited weights are unchanged.

On an eligible blocked meal route the v77 inspection policy now uses this forecast. It normally skips a wait below 25%, with an occasional probe. Waiting still costs physical strokes, ends after at most 16 strokes and can end sooner when distant rock becomes visible. This distinction matters. A forecast can accurately predict clearer water even when it reveals nothing useful. The policy thresholds are programmed. The model learns the probabilities, without learning the value of a turn or a delay.

## Same water, different students

All 12 test seeds pair clearing and worsening water. Every trial starts from a copy of the student with four preliminary visibility readings and no reef observations. Both histories end at 40 units on stroke zero. The standard eye gets the same schedule regardless of motion. The replay in the browser generates the arrays locally for offline use. The published study reads the exported JSON directly. Automated checks compare them.

Each seed supplies eight bodies with their own calibrated swimming response. Each body swims from two headings (±0.12 radians) toward both mirrored medium forks for each water history. All 384 approaches per condition were initially blocked. The [earlier fork protocol](SECOND-LOOK.md) supplies the meal memory, physics, contact scoring and 115-stroke time cap. All students learn online during the attempt. Test memories never pass to subsequent swims.

| Water | Practice | Waited initially | Correct passage | Arrivals | Clean arrivals | Contact strokes | Mean time |
|---|---|---:|---:|---:|---:|---:|---:|
| Clearing | School | 384 | 384 | 372 | 369 | 3 | 74.1 |
| | None | 384 | 384 | 372 | 369 | 3 | 74.1 |
| | Slow water | 0 | 309 | 300 | 232 | 1,262 | 80.5 |
| | Ignore trends | 384 | 384 | 372 | 369 | 3 | 74.1 |
| | Swim on | 0 | 309 | 306 | 232 | 1,260 | 80.4 |
| Clouding | School | 0 | 192 | 183 | 141 | 2,556 | 91.9 |
| | None | 384 | 193 | 183 | 161 | 2,237 | 98.1 |
| | Slow water | 0 | 192 | 183 | 141 | 2,556 | 91.9 |
| | Ignore trends | 384 | 193 | 182 | 161 | 1,926 | 98.1 |
| | Swim on | 0 | 192 | 183 | 141 | 2,556 | 91.9 |

School changed the decision. At release the graduate estimated a 90% chance of a long view in clearing water and 10% in worsening water. The beginner estimated 50% in both. The always-inspect control matched the ignore-trends group on these measures. Slow practice stretches the period by four, leaving the training duration unchanged.

When the water clouded over, graduates saved **6.23 strokes** compared with beginners (95% paired interval 4.93 to 7.54). Arrival counts were equal. Clean arrivals fell by 5.21 percentage points (−11.51 to +1.09). Neither group reliably identified the open side. There is no evidence here that school improved route accuracy over an untrained fish. Intervals use 12 seed-level paired differences with a t multiplier of 2.201. This is a Colony experiment. A head-to-head Compass result requires the same observation and action interfaces.

## Releasing graduates

The 12 five-basin worlds use 93 founding grazers per world and 600 strokes. A grazer practises with its own inherited eyes. Over localized banks, a moving band of optical density dims incident light and shortens horizontal vision. Concentration increases with depth. A prescribed periodic field supplies the movement. This approximates suspended sediment without adding or removing nutrients, simulating erosion or transporting individual grains. Normal algae, debris, kelp, day, depth and the existing stirred silt still affect sight. Both aquarium renderers sample the same field.

For every eligible founder, two independent predictors follow the graduate's exact stream of observations. They start either untrained or with slow-water practice and continue learning. Only the graduate can steer. This comparison measures prediction on matched observations. It cannot estimate the effects of competing policies on survival. Each scored window starts on a short view and requires 16 subsequent uninterrupted observations. Windows overlap. Sleep and urgent diversions censor them. The counts in this analysis exclude descendants.

| Mean squared probability error ↓ | First 160 strokes | Remaining 440 |
|---|---:|---:|
| School | 0.0689 | 0.0446 |
| None | 0.1041 | 0.0422 |
| Slow water | 0.0334 | 0.0256 |
| School, ignore trends | 0.0552 | 0.0290 |
| Always predict murk | **0.0277** | **0.0205** |

Values average within a sea, then across seas. Individual squared errors are rounded to four decimal places. The early difference between graduate and beginner was −0.0352 (95% paired interval −0.0400 to −0.0304). Later it was +0.0024 (+0.0008 to +0.0040). Clearings occurred in 2,123 of 77,569 early windows and 3,505 of 171,903 later windows. They were much rarer than in school. A constant zero prediction beat every learned predictor on mean error.

The live planner flagged 345 blocked decisions among 5,034 meal-route decisions, including repeat views of the same obstacle. Two inspections began. Both were interrupted. The new model receives many more prediction lessons, but we still have little evidence about its practical effect on free swimming. A useful next test would sample school conditions from ordinary swims and compare error separately on clearings and misses.

## Reproduce

Run from the repository root. The full sea study takes several minutes. Omit regeneration arguments to validate and summarize saved results.

```sh
node tide-export.cjs
node tide-check.cjs
COLONY_WIDTH=1440 node tide-check.cjs
node tide-study.cjs --run
dir=$(mktemp -d)
for i in $(seq 0 11); do node tide-seas.cjs --one "$i" > "$dir/$i.json" || exit 1; done
node tide-seas.cjs "$dir"
python python/check_tide_school.py
node tide-browser.cjs
```

The [PyTorch package](python/README.md) supports batched practice. Browser checks require Playwright with Chromium. The schedule is versioned for sharing. Use new filenames for different schedules so two schools can reproduce this comparison.
