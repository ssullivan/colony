# The Moving Sea · v82

[Stir a copy of your sea](https://ssullivan.github.io/colony/#moving-sea). Drag a finger across the water or add a swirl, then move the depth slider. Green streaks lead into rising water and blue ones into sinking water. The bright tip marks the direction of travel. Tap to sample a point. Pause to compare layers of the same field.

New Combined seas with swimming physics start with dynamic water. Earlier saves keep their existing current system. **Use 3D currents in my sea** starts a field for each basin. **Use lighter currents in my sea** discards those fields and returns to the older currents. Both keep the fish, their memories and the food web. The other controls only change the copy. The lab runs a single basin without migration, holding its passage conditions at their opening values. Worlds without swimming bodies get a water-only preview.

## One current for every swimmer

[The solver](liquid.js) stores the speed through each positive cell face. In the wide tank the grid is 48 × 24 × 6, or 6,912 cells in each basin. The narrower tank uses 32 × 24 × 6. A cell spans 30 simulation units along each axis. The aquarium exaggerates depth threefold for display.

1. Sample the existing tide, springs, regional currents and vertical forcing at cell centers. Clip flow paths through the reef using the basin geometry. Water wraps across the horizontal seams. The surface and bed have zero normal flux.
2. Transport velocity with an upwind step, bounded by a local Courant number of 0.78. Apply viscosity and relax 9% toward the driving current. These coefficients are simulation choices.
3. Each active stroke queues opposite pushes 24 units behind the body and 9 ahead. Pitch, heading, thrust, dive and tail phase set their direction and strength. Weak and resting strokes are skipped. All swimmers read the same field before the queued pushes are applied.
4. Zero closed faces and solve for pressure using red-black successive over-relaxation. Subtract the pressure gradient to reduce divergence. Initialization uses 48 iterations. After that each basin updates every four strokes with 20 iterations, staggered by basin.
5. Sample velocity between faces with trilinear interpolation. The local current enters body drag, water slip, vertical shear, drifting meals, forage fish, scents, signals and food-web transport. The aquarium's drifting specks sample the field independently of the simulation random streams.

The pressure solve is approximate. Its correction field is internal to the solver. Animals experience relative flow and their existing depth and touch senses. The grid captures broad circulation and wakes. Small fin vortices, free-surface waves and fine boundary layers are below its scope. The paired pushes approximate displacement and propulsion. They do not establish a complete momentum budget for bodies and water. Neighboring basins still exchange animals and materials through the existing passage model, with separate pressure solves. Scalar fields keep their own coarser grids, so thin walls can be less effective barriers to scent than to water.

## Verification

[Three seeded runs](liquid-seas.json) each cover five basins and 600 strokes with split visual calibration, reef forks, grazing and the trained touch planner enabled. Every row sums the grid RMS divergence before and after projection over 754 observations including startup. Across all rows the reduction was about **74%**. The largest absolute face speed was 1.29 units per stroke. The largest absolute food-web ledger error observed every 40 strokes was below 0.00000006. These checks measure numerical behavior. They do not demonstrate better survival or biological realism.

For a separate timing check, the same seed started two seas with different currents. Update order alternated. Across 300 timed strokes after 60 warmup strokes the median rose from 27.8 to 30.6 ms and the 95th percentile from 48.5 to 75.4 ms. This is one local Node run, excluding rendering. Populations diverge, and timing varies by device and load.

Run from the Colony checkout with Node. The browser check uses Playwright. The [PyTorch example](python/README.md#the-moving-sea--v82) uses an exported geometry and initial forcing field.

```sh
node liquid-check.cjs
COLONY_WIDTH=1440 node liquid-check.cjs
node liquid-seas.cjs --run
node liquid-seas.cjs --bench
node liquid-browser.cjs
python python/check_liquid.py
```

The tests check closed faces, wrapping, pressure, passive food drift, wake effects on another body and its receptors, save replay, sliding contact, meal visibility and browser controls. PyTorch and JavaScript agreed on 2,160 sampled velocity vectors at two tank widths in double precision, including driven wakes. The contact check compares 30 presses and slides.

## When a wall stops the body

A fish could push into a wall, feel water passing its skin and keep moving its mental map. It would then weaken a meal memory because it thought it had arrived. At stone seams a second collision could also restore momentum into the first rock.

The body now resolves that trapped momentum. A contact interrupts visual calibration. The swimmer uses a quantized pressure direction and fresh slip reading to estimate travel along the surface. This works without the optional skin map. An old meal only weakens on a fruitless visit if the swimmer could inspect the remembered location before moving. A full mouth, short sight range, occlusion or visible food can prevent the negative update. Memories still expire after 960 strokes.

The external school's **Blocked route** practice layouts isolate navigation in still water. Each edition used the same three practice seeds, 12 layouts per seed and dimension, with the remembered-surface planner. Results pool test strokes only. Near-stationary means horizontal travel under 0.2 units in a stroke.

| Measure | Flat v81 | Flat v82 | Deep v81 | Deep v82 |
|---|---:|---:|---:|---:|
| Strokes retaining the meal | 41.1% | 86.9% | 49.2% | 86.4% |
| Mean actual travel when nearly stationary | 0.034 | 0.032 | 0.031 | 0.032 |
| Mean estimated travel then | 0.558 | 0.033 | 0.364 | 0.041 |
| Meal losses before expiry | 30 | 0 | 27 | 0 |
| Correct first choices | 6/36 | 6/36 | 0/36 | 0/36 |
| Arrivals | 2/36 | 2/36 | 0/36 | 0/36 |

Two deep trials started without a meal memory in each edition. The remaining 18 flat and 10 deep losses in v82 were expirations. Motion estimates improved substantially, but the fish still made the same number of successful trips. These small practice runs leave route choice unresolved. The water solver was off throughout this comparison.

[Per-seed counts](liquid-navigation.json) · [Diagnostic](liquid-exam.cjs). With a separate compatible school checkout containing its tank, fish, tasks and blocked-route modules, put detached Colony snapshots under its usual `colony-v81` and `colony-v82` folders. Use the standard 960 width. Run `EDITION=v82 node liquid-exam.cjs /path/to/school-copy` and repeat with v81. The v81 baseline is commit `438b58e`. Use that revision for historical trajectories such as the v81 release recordings, which predate the contact and memory changes.
