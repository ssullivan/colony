# The Living Reef · v86

[Inspect a basin](https://ssullivan.github.io/colony/#living-reef) · [Open the sparse brain](https://ssullivan.github.io/colony/#sparse)

## One scent, two outcomes

Each basin has six regions. Each region holds four beds, one for every combination of green or gold scent and shallow or deep water. A seed picks which shallow bed feeds by day. The other feeds at depth. The rule reverses at dusk and returns at dawn. The 400-tick light cycle changes phase at ticks 100 and 300. Bed positions vary independently.

A bed emits the same local scent in either phase. It reaches the four existing receptors with distance falloff, saturation and lag. Pressure, light and the fish's internal clock already reach the 2,048-cell layer. A fish never receives a bed ID, calendar, map or future food value. The seven readouts and 104 winning cells are unchanged.

Each eligible loose spawn has a 72% chance of settling on an open bed in its original region. Placement must clear rock. The particle keeps its kind, age and expiry. Folded beds release the remaining particles into the current. Regional stocks, nursery prey with their own metabolism, hand feeding and garden fruit keep their separate rules. No calories are added by opening a bed. Later consumption and competition can still change how many slots free up.

Existing ambush hunters can approach a folded canopy in sight. Within 39 units and with a clear path it conceals them like rock cover. They still need to detect prey, swim, strike and survive. A ring on the observer map marks potential cover, not a guaranteed predator. The diagram spaces bed markers apart for readability. Previewing the next phase never advances a fish.

New Combined seas start with this habitat. Existing drift ponds can plant it in the observatory without restarting. In a new pond, **Ordinary food** also offers original drift and the earlier learning grounds. The separate v85 sparse lab keeps its original water.

## How to read the trials

Each seed uses the closed Sunlit Reef from the five-basin setup, with 19 founding grazers and three hunters. We compare six independent runs from identical initial states for 900 ticks. Nine seeds use each scent rule. The first eight seeds all had the same rule, so we extended the pilot through seed 18 to balance it.

- **Original** uses Combined with the separate 512-cell taste network and no extra forecasts.
- **Simple** adds one adaptive correction to each outcome's running mean. It uses the same observation windows and inherited input gains.
- **Wide** enables the seven 2,048-cell forecasts as in the live pond.
- **Shuffled** rotates the destinations of those seven corrections every eight strokes. It leaves each fish's private learning intact.
- **Guide** knows the current location and nutritional value of anchored particles. It steers toward the highest positive value less 0.14 per travel unit. It has ordinary movement and breathing limits and no knowledge of future changes.
- **False guide** sees the same locations and uses the same steering rule with the value list reversed. Equal values and a single candidate can leave the answer unchanged.

Food is the sum of signed values at swallowing. This includes pending digestion and excludes movement and reproduction costs. Pain is accumulated peak discomfort across body channels. Both are measured per original grazer, including those that died. The `avoided` counter measures successful defenses during contact. It cannot detect an attack that never started. Adult offspring are direct children reaching age 180 by the deadline. All intervals use paired sea differences with 17 degrees of freedom and no adjustment for multiple comparisons.

## What happened in 108 swims

| Controller | Survival | Adult children | Bites | Harmful bites | Food value | Pain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 63.74% | 0.357 | 11.30 | 1.63 | 189.67 | 25.72 |
| Simple | 65.50% | 0.389 | 11.56 | 1.61 | 199.72 | 28.11 |
| Wide | 66.67% | 0.377 | 11.71 | 1.64 | 199.88 | 27.74 |
| Shuffled | 64.04% | 0.377 | 11.38 | 1.58 | 194.02 | 29.90 |
| Guide | 63.45% | 0.284 | 10.49 | 1.66 | 169.07 | 30.89 |
| False guide | 58.48% | 0.272 | 10.79 | 1.90 | 157.63 | 30.20 |

Wide gained 2.92 survival points over Original (95% interval −3.37 to +9.22) and 0.021 adult children per founder (−0.016 to +0.057). Against Simple, the differences were +1.17 points (−2.70 to +5.04) and −0.012 adult children (−0.059 to +0.035). This leaves an evolutionary advantage unresolved. Guide also failed to establish a benefit over False guide. Directing effort toward anchored food can sacrifice other feeding opportunities.

Across all 108 runs only ten contacts occurred while hunters were flagged as covered, with five captures. These environments tested foraging much more often than ambush avoidance. Each direct birth changed 16 of 3,072 inherited connections. Three extra projection banks are regenerated from the wiring, so 16 changes can affect many expanded cells. These short runs measure mutation and first-generation reproduction. They cannot establish selection over generations.

### Did predictions improve?

In a separate exploratory replay of seeds 1, 2, 10 and 11, we followed the same surviving original grazers through the first and last 300 ticks. All predictors observed identical events. The table pools squared prediction error over completed eight-stroke windows. Lower is better.

| Window | Event | Occurrences | Running mean | Simple | Wide |
| --- | --- | ---: | ---: | ---: | ---: |
| Early | Meal | 212 / 1,562 | .12619 | .13478 | .12564 |
| Late | Meal | 186 / 1,366 | .11995 | .12725 | .11230 |
| Early | Danger | 31 / 1,562 | .02719 | .01990 | .02209 |
| Late | Danger | 5 / 1,366 | .00505 | .00276 | .00288 |

Wide had the lowest late meal error. Danger became very rare. These windows come from survivors in four seas, and differences in encounters can affect the scores. A learning rate cannot be inferred from the change alone.

## Reproduce

Run `node living-reef-report.cjs` to validate and summarize [the saved counts](living-reef-results.json). The two simulation checks cover the earlier and current tank widths. The browser check needs Playwright and Chromium.

```sh
node living-reef-check.cjs
COLONY_WIDTH=1440 node living-reef-check.cjs
node living-reef-browser.cjs
```

The full pilot uses one fresh process per swim. The final command verifies the pairs before replacing the data file.

```sh
set -e
dir=$(mktemp -d)
mkdir "$dir/lessons"
for i in $(seq 1 18)
do
  for arm in original simple wide shuffle guide falseGuide
  do
    node living-reef-study.cjs "$i" "$arm" > "$dir/$i-$arm.json"
  done
done
for i in 1 2 10 11
do
  node living-reef-lessons.cjs "$i" > "$dir/lessons/$i.json"
done
node living-reef-report.cjs "$dir"
```
