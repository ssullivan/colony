# Moving Water · v64

[Move a swimmer through the water column](https://ssullivan.github.io/colony/#water). Change depth, daylight and turbidity to see the edge of vision move. Follow a live swimmer to inspect its senses.

## From stroke to perception

A fish keeps its velocity between turns. Each tick the engine subtracts local current and rotates that relative velocity into the body's three axes. Muscles, buoyancy and fin forces act on the body. Linear and quadratic drag differ along the nose, across the flanks and vertically. Each axis solves the implicit drag equation before rotating back to the world. A fish drifting with the current feels less slip than one holding station. Growth, kelp, carried material and optional banking change the response.

New Combined seas use **Moving water · Full senses**. Three relative flow signals and six pressure, temperature and visual inputs reach the brain through inherited weights. Pressure responds with a lag. The skin tracks warming and cooling as a moving temperature front crosses the day cycle. Temperature also affects digestion and stress. Light falls with depth, and the eyes adapt to recent exposure. Algae, debris, silt and cover can shorten visual range. Close objects can still be detected. This is a simplified model in simulation units. There is no full fluid solver or species-specific calibration.

**Flow only** isolates motion and slip from the additional sensory changes. **Original motion** keeps the earlier swimming model. Existing saves keep their settings. The [PyTorch package](python/) provides the stroke and receptor equations for training.

## Tests

A fixed target 120 units away was visible at 10 m and outside range at 155 m. With the same lighting above the water, the respective ranges were 141.7 and 104.3. A unit current moved a stationary swimmer 0.394 units in one tick broadside and 0.138 nose first.

Twelve matched seeds ran for 900 ticks in the three-basin world with long lives, the food web, learned preferences and time estimates. Totals across all seas follow.

| Motion | Surviving founders tracked | Young reaching 180 ticks | Shelters finished |
| --- | ---: | ---: | ---: |
| [Original](pleasure-seas.json) | 623 | 201 | 308 |
| [Water and flow](hydro-results.json) | 617 | 187 | 302 |
| [Full senses](water-results.json) | 651 | 187 | 322 |

With full senses, the mean paired change per sea was +2.33 surviving founders (approximate 95% interval −3.48 to +8.15), −1.17 young reaching 180 (−4.36 to +2.03) and +1.17 shelters (−1.11 to +3.45). The trial leaves the fitness effect unresolved.

```sh
node hydro-check.cjs
node hydro-study.cjs
node hydro-study.cjs --senses
node hydro-browser.cjs  # requires Playwright and Chromium
```

To regenerate either set run the following with option empty for flow or set to --senses for full senses.

```sh
option=--senses
out=$(mktemp -d)
for i in $(seq 0 11); do node hydro-study.cjs $option --one "$i" > "$out/$i.json" || exit 1; done
node hydro-study.cjs $option "$out"
```
