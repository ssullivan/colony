# Do learned forecasts help fish thrive?

[Explore the paired seas](https://ssullivan.github.io/colony/fitness.html) · [Downloadable data in JavaScript](fitness-results.js)

**The 2,048-cell fish survived at a slightly higher rate through tick 900.** Survival was 60.26% with the new circuit and 59.59% without it. The paired difference was +0.67 percentage points, with a 95% interval from −1.69 to +3.03. Thirteen seas had more survivors, nine had fewer and two tied. The study leaves both benefit and harm plausible. It does not measure longer-term survival with this circuit.

**Taste learning reduced harmful bites in all 24 seas.** The average share of harmful bites fell from 19.06% to 14.87% through tick 2,400. The paired reduction was 4.19 percentage points, with a 95% interval from 3.70 to 4.68. Founders took fewer bites overall, averaging 18.05 with these weights and 19.53 without. They had about one fewer harmful bite per founder. They also had slightly more births, but the effect on offspring reaching adulthood remained uncertain.

## Survival and adult offspring

Each cell below gives the average change **per sea** when the circuit is present, with a 95% interval in parentheses. The unit is fish, matching the interactive chart. All eight intervals include zero.

| Circuit | Tick | Surviving founders | Direct offspring reaching adulthood |
| --- | ---: | ---: | ---: |
| 2,048-cell forecasts | 900 | +0.63 (−1.57 to +2.82) | +0.46 (−0.61 to +1.53) |
| Dream replay | 2,400 | +0.13 (−1.64 to +1.89) | −0.08 (−2.98 to +2.81) |
| Social trust | 2,400 | +0.63 (−0.56 to +1.81) | +1.25 (−2.38 to +4.88) |
| Taste | 2,400 | +0.67 (−1.50 to +2.83) | +1.42 (−2.08 to +4.91) |

The intact v84 reference averaged 55.42 surviving founders and 24.00 adult offspring at tick 900. At tick 2,400 the corresponding counts were 38.79 and 90.54. The three longer comparisons all use this reference. They cannot tell us whether the new sparse forecasts amplify or interfere with any of those three abilities.

## How the comparison works

Each seed starts five copies of a 1,440-wide sea with five connected basins, 93 grazing fish and 15 hunters. The copies share the same starting fish, food and water. We compare a fingerprint of the entire starting state before any intervention. From the first changed decision, births, captures, food and competition can all diverge. These are population effects. A fish can benefit from a change in its neighbours.

We use the v84 Combined brain as the common reference. The [main experiment](fitness-study.cjs) ran four copies per seed for 2,400 ticks. One kept everything. Each of the other three removed one ability for all fish, including newborns.

| Circuit | What the comparison fish lose | What they keep |
| --- | --- | --- |
| Dream replay | Rehearsal of generated experiences and its energy cost | Sleep, learning while awake, dream encoding and trials of new learning rules |
| Social trust | Learned voice and channel weights, including forecast corrections, cleared after each completed observation | Sending, hearing and reacting to signals |
| Taste | The v84 flavor, odor, contact and coating weights after digestive feedback, plus the fast weights after sampling | Digestion, the original 512-cell taste network, other food learning and place memory |

The [fifth copy](experiments/live-sparse/survival.cjs) adds the v85 circuit with **2,048 cells, 104 winners and seven forecasts** to the intact reference. It runs for 900 ticks. We compare it with that same seed’s reference at tick 900. This tests the early effect of enabling the whole circuit. The [separate width comparison](experiments/live-sparse/README.md) tests prediction accuracy and steering changes with 512 and 2,048 cells on the same observations.

The seeds are `synapse-fitness-1` through `synapse-fitness-24`. All runs use long lives, predators, fluid motion, local discomfort, learned navigation and blended pursuit. Each fish learns privately. No school exam or training data enter these runs.

## What counts

- **Founders alive** counts surviving original grazers across all five basins after captures and migration. Newborns cannot replace a dead founder in this count.
- **Adult offspring** counts each direct child of a founding grazer once, on reaching age 180, even if the parent dies first. Breeding eligibility starts later at age 400. A late birth may have too little time to mature. This measures output by a deadline and excludes grandchildren.
- **Other measures** include ticks lived by founders up to the deadline, births, births early enough to reach adulthood, bites and negative-value bites. The bite tally uses the value at swallowing. The fraction of harmful bites is calculated within each sea before averaging.

The chart shows counts per sea. For every comparison we subtract the count without the circuit from the count with it. The 24 paired differences have equal weight. The vertical lines are pointwise 95% paired t intervals with 23 degrees of freedom. They are unadjusted across circuits, outcomes and times. An interval that spans zero leaves the direction uncertain.

## Reproduce

Run these commands from the Colony directory. The first checks the interventions in a short simulation. The others validate the saved rows and print the estimates. Survival is reported as a percentage, with differences in percentage points. Offspring and other counts in the terminal are per founding grazer.

```sh
node fitness-check.cjs
node fitness-report-check.cjs
node fitness-report.cjs
```

The [browser check](fitness-browser.cjs) uses Playwright and Chromium. Run `node fitness-browser.cjs` to compare the chart values with the report on desktop and mobile layouts. The chart also offers a JSON download. Each row has five runs. Each `curve` entry gives the tick, surviving founders and cumulative adult offspring.

To repeat all 120 simulations, run each in a separate Node process. This takes substantial CPU time. The last command validates every pair before replacing the data file.

```sh
set -e
out=$(mktemp -d)
for i in $(seq 1 24)
do
  for arm in intact noDream noTrust noTaste
  do
    node fitness-study.cjs "synapse-fitness-$i" "$arm" > "$out/$i-$arm.json"
  done
  node experiments/live-sparse/survival.cjs "$i" > "$out/$i-wide.json"
done
node fitness-report.cjs "$out"
```
