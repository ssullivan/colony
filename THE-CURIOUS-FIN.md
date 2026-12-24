# The Curious Fin · v49

[Try a fin tap](https://ssullivan.github.io/colony/#inquire) · [Body Language](BODY-LANGUAGE.md) · [Study data](inquiry-results.json)

A grazer sees a neighbor recoil beside a pink anemone. The neighbor straightens almost immediately. Did it hurt? The anemone will stay shut for 120 ticks and the sighting expires after 150. The grazer can look for another open one of the same color.

This is an optional investigation rule for the Combined brain. We supplied the rule for seeking evidence. The association between tail movement and pain comes from the grazer’s own experience. The experiment tests whether collecting that experience pays off.

## Try a reversal

Choose **Tap matching color** and press **Replay**. A copy of your grazer starts with fresh associations. It watches two neighbors recoil at stinging Rose, first a forked tail and then a fan tail. Only the latest demonstration for each color waits for a check. The fan tail relaxed quickly.

The copy swims in a still, shallow tank with its own motor genes, planar inertia, the normal approach controller and contact physics. We stop at first contact or 45 strokes. Then we clear immediate discomfort, restore a common pose and show a new fan tail holding a curl beside harmless Ice. We disable detours during this last decision. The live pond stays paused throughout.

| Route in the tank | Touch | Direct energy | Skin pulse | Predicted pain at Ice | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| No detour | Honey | +10 | 0 | 0.306 | Skip |
| Tap nearest | Honey | −1 | 0 | 0.306 | Skip |
| Visit matching color | Rose | −10 | 0.938 | 0.108 | Visit |
| Tap matching color | Rose | −1 | 0.563 | 0.108 | Visit |
| Tap after **Make Rose safe** | Rose | −1 | 0 | 0.504 | Skip |

The ordinary cutoff is 0.18. The last two copies take identical routes. Changing the chemistry between observation and touch turns a useful lesson into a misleading one. The final decision tests transfer to a stranger and a different color. No second meal is credited.

## In open water

**Apply to all basins** enables the selected rule, recognition, two-stroke observations, pressure sensing and learning by tail. It keeps an existing reef, or plants 12 seasonal gardens per basin if starting without one. Choose **No detour** to retain the observations while returning to usual steering.

* A grazer considers its newest unresolved sighting with a weak association for that tail, defined as an absolute weight below 0.6. It needs an open, unobstructed match within sensory range, capped at 96 units. Selection uses rounded range, bearing and vertical offset. The strongest predicted pain it will investigate is 0.50.
* The nearest control requires the same opportunity. It taps the closest eligible colony, which can be the matching one. The time limit and gates are shared. Actual swimming distances and later encounters can differ.
* A check lasts at most 45 ticks, with at least 120 ticks between starts. Breathing trouble, hunger, pain, nearby food, escape and other priorities can interrupt it. An approaching fish can miss, encounter another colony first or lose the target when a rival closes it.
* A deliberate tap still requires contact within 13 units. It retracts the colony for 120 ticks and costs one energy with no food reward. A harmful tap uses a strike strength of 1.45 versus 2.3 on a full visit. The reaching fin in the aquarium illustrates the touch. Its mesh does not determine collision distance.
* Learning uses the change in the observer’s own skin signals. The simulation consults the hidden color key at contact. An answer means a matching check produced a readable lesson before expiry. An answer can be wrong.

## Sixteen paired seas

Each of the four rules ran for 900 ticks in seeds `search-0` through `search-15`. Each sea began with 93 grazers across three connected basins plus hunters. One harmful and one safe color exchanged roles at tick 451. We tracked the 1,488 founding grazers per rule, including those that died. Descendants shared the habitat. These results describe the study setup in [inquiry-study.cjs](inquiry-study.cjs), which also enables the personal forecast in observation mode.

| Rule | Checks started | Target contacts | Answers | All paired sightings | Other-tail sightings | Changed forecasts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| No detour | 0 | 0 | 0 | 419 | 628 | 0 |
| Tap nearest | 284 | 80 | 22 | 469 | 626 | 11 |
| Visit matching color | 268 | 51 | 51 | 527 | 670 | 27 |
| Tap matching color | 272 | 52 | 52 | 545 | 684 | 30 |

All paired sightings include incidental contacts, both tail types and touches that came before the observation. The same touch cannot validate two demonstrations. Matching taps yielded 0.085 more pairs per founder than usual steering, with a paired 95% interval of +0.046 to +0.124. Only 52 of 272 attempts reached their target. Of those taps, 32 stung.

| Rule | Stings per founder | Direct energy per founder | Survived | Other-tail error | Error without answered checks |
| --- | ---: | ---: | ---: | ---: | ---: |
| No detour | 1.662 | +13.49 | 37.03% | 0.2361 | 0.2361 |
| Tap nearest | 1.691 | +13.29 | 38.91% | 0.2312 | 0.2329 |
| Visit matching color | 1.719 | +12.82 | 36.16% | 0.2202 | 0.2252 |
| Tap matching color | 1.746 | +12.95 | 37.43% | 0.2171 | 0.2210 |

Direct energy counts anemone gains, losses and tap fees. It excludes propulsion, other feeding and metabolism. Relative to no detour, matching taps added **0.084 stings** per founder (+0.013 to +0.155). Direct energy changed by −0.54 (−1.85 to +0.78) and survival by +0.40 percentage points (−2.10 to +2.90). There is no clear survival advantage or clear advantage over full visits.

## Did the new memory actually change a prediction?

We scored the warning before any update on each legible sighting of the other tail type. The target was the colony’s hidden chemistry at closure, recorded by the experimenter two ticks earlier. Error is mean squared error within each sea, then averaged equally across seeds. A constant 0.5 scores 0.25.

Across independently swimming populations, matching taps lowered error by 0.0189 versus usual steering (−0.0327 to −0.0052). Different routes expose fish to different evidence. To isolate the contribution of the checks, each observer also carried a silent copy of the other tail’s association. The copy received the same ordinary lessons, skipping only updates from answered investigations. It never chose a stroke. Self-observations teach only the swimmer’s own tail type.

Matching taps changed **30 of 684** predictions in 10 of 16 seas. On the full set the change in error from keeping those lessons was −0.0039 (−0.0095 to +0.0017). This leaves the size and even the sign of the average benefit uncertain. The comparison holds the later observations fixed and cannot tell us how erasing the lesson would change future routes.

* In `search-0`, grazer 144 checked Honey at age 64. At age 103 it watched a forked tail hold a curl beside safe Rose. It gave a warning of 0.177, against 0.500 without the checks.
* In `search-4`, grazer 34 watched a fan tail hold a curl at safe Ice at age 34. The warning rose from 0.500 to 0.823, a worse prediction.

Intervals use the 16 paired seed differences and a Student t multiplier of 2.131. These are exploratory comparisons with no multiple-testing adjustment. The JSON retains up to five changed sightings per run. The attached check is the most recent one, which may be one of several contributing lessons.

## Reproduce

Run from the repository root with Node. The browser check needs Playwright and Chromium. Pass a served site URL to check the data panel too.

```sh
node inquiry.cjs
node inquiry-report.cjs
node inquiry-study.cjs search-0 tap
node inquiry-study.cjs > /tmp/colony-inquiry.json
node inquiry-browser.cjs
```
