# v99 · The Boundless Ocean

**One ocean for exploration.** Keep the five-basin experiment and its saved animals intact. Launch the ocean separately so the same browser can run both. The main question is whether families can move between different habitats, find food and return without us specifying routes.

## 1. Open the water

Start with 36 Combined swimmers. Generate terrain from the expedition seed and stable map coordinates. The first chart spans 32 × 16 regions of 1,440 × 720 × 180 units. Its far edges wrap, giving 102.4 times the horizontal area of the five wide basins. Chart boundaries are bookkeeping. A fish can cross anywhere, including diagonally, at any depth and in either direction.

Check that the same animal arrives with its velocity, age, energy and learned weights intact, gets exactly one turn per tick and recognizes its old places on return. Look for phantom meals across the old wraparound edges.

## 2. Keep the sea alive within a budget

Generate new habitat when a swimmer reaches it. Preserve terrain, shells and local ecology on departure. On return, account for elapsed time through food expiry, decomposition and regrowth. Exchange tracers between neighboring occupied waters. Use detailed fluid solves for the three most populated regions and cheaper currents elsewhere. Keep every active swimmer's brain running every stroke. Limit the school to 46 including pending births.

Audit energy per region during a natural swim, test empty regions, returns and save replay, and compare tick costs against the five-basin control. Report both the simulation cost and the limits of the measurements. Spread-out swimmers, saved data growth and slow phones need special attention.

## 3. Let people follow the journey

Keep the 3D view local. Give the ocean a chart showing explored habitat, swimmers, families, food and crossings. Allow visitors to follow a swimmer between regions. Opening the chart pauses the simulation. Looking around must never generate new habitat or influence a fish.

Check desktop and narrow layouts, worker handoffs, camera changes, reload and separate saves. Publish after the simulation and browser checks pass.

## 4. Decide what to improve from observations

Record crossings, first visits, returns and the number of occupied regions. Compare feeding, survival and return trips across multiple seeds before drawing conclusions about navigation. Watch for boundary artifacts, including prey disappearing at transitions. Prioritize continuous local interactions and adjacent scenery before growing the chart again. Profile on a physical phone before making a frame-rate promise.

## 5. Give hunters a choice of prey

The starting expedition has six hunters. Each newly generated region starts with up to six learning silvers and sixteen copepods. Copepods eat algae and reproduce, silvers eat copepods and hunters can eat either at different ages. Their diet changes abruptly at tick 180. The [food decision test](ocean-diet.cjs) isolates that transition by placing one real copepod eight units ahead of an otherwise identical hunter at three ages. The [old starter diet trials](THE-FIRST-HUNT.md) also found a cost to harmful plankton meals. Count what a hunter actually absorbs.

Test three diets in six matched practice seas for 1,500 ticks. Confirm a promising result on 24 fresh seeds. Hold the initial organic energy and founder genomes fixed.

1. Keep the current switch at 180.
2. Allow the same brain to choose between visible copepods and fish as it grows. Preserve pursuit costs, digestion, hunger, concealment and the opportunity to miss.
3. Add a small shrimp-like crustacean between those prey sizes. Pay for its starting tissue from the web. Let it graze and shelter near kelp margins, with occasional crossings into open water. Use a cheap local movement rule. In a [Florida estuary study](https://aquila.usm.edu/goms/vol3/iss1/1/), small sand seatrout ate mysids before shifting to fish as they grew.

For each prey class, measure visible encounters, attempted strikes, captures, harmful bites, digestion and net energy. Separate open water, kelp edges and dense cover. Check grazer and silver persistence alongside hunter survival and offspring that reproduce. Retain the additional prey only if they improve outcomes beyond access to existing prey.

## 6. Test sexual dimorphism separately from mating

Start with adult grazers. Let fin color and abdomen depth change gradually with maturity and condition. Use overlapping distributions and preserve family colors. [Zebrafish research](https://pmc.ncbi.nlm.nih.gov/articles/PMC6894417/) describes visible adult differences in pigmentation. Nearby fish can sense contrast under the actual light, distance and vegetation. Keep sex, fertility and energy values private. Let the neural outputs control a display, with ordinary visibility to predators.

First record potential encounters without changing births. In these seas the earliest breeding age is 600 ticks. The age-180 diet transition is too early to count a fish as a successful breeder. The six starting hunters are spread 2, 1, 1, 1, 1 across the chart. In the older [v95 planted runs](shores-results.json), four of six seas ended with at most one hunter even across all regions. Requiring pairs immediately risks extinction. Keep silvers unchanged as a control and defer hunter pairing until persistence and encounters are measured.

Compare the existing one-parent sea, passive encounter logging, two-parent inheritance with neutral markings and two-parent inheritance with evolvable displays. Use matched seeds and measure predation during displays, compatible encounters, family diversity, extinction and offspring that actually reproduce. If dispersal is limiting, test delayed fertilization after a real encounter, inspired by [wild Trinidadian guppies](https://pmc.ncbi.nlm.nih.gov/articles/PMC3774245/). Only inherited parameters can pass between generations. No lifetime memories or learned weights transfer.

**v100 update.** The [six-seed pilot](century-results.json) tested lifelong prey choice, two starting stocks of mysids and a shared transformer with zero, one or two passes. The [release notes](README.md#the-flexible-hunter--v100) cover survival, adult markings and display costs. Both roles now develop visual differences. Pairing, the habitat breakdown and the 24-seed confirmation remain open. Offspring still have one parent.
