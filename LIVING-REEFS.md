# Living Reefs · v70

## Two widths

The browser opens a 1,440-unit sea by default. The [original 960-unit sea](https://ssullivan.github.io/colony/?width=960) keeps the old IndexedDB record and legacy fallback. The two worlds evolve independently. New settings apply at creation. Reloading an existing sea preserves its fish and physics. The width links in the Observatory and setup switch between saves.

Width grows by 50% at fixed height, depth, swimming speeds and sensory ranges. Water, sediment, scent and chemistry grids keep their cell sizes. The five-basin world adds four kelp beds per basin, moves eastbound tidal passages outward, and keeps the original school size. Density, food encounters and the total amount of nutrients can therefore change. Node uses the original dimensions unless launched with `COLONY_WIDTH=1440`. This keeps the earlier studies reproducible.

## Five crossings

| Basin | Structure | A route to try |
| --- | --- | --- |
| Sunlit Reef | Coral towers | Weave between separate heads |
| Shaded Sound | Hanging roots | Dive below a shadowed curtain |
| Amber Reach | Rock shelves | Climb over a long ridge |
| Violet Narrows | Basalt ravine | Turn between steep, alternating spurs |
| Jade Banks | Seagrass banks | Follow a shallow crest toward the spring |

Each still has two arches and the original rocky outcrops. The new shapes share a set of ellipsoid parameters across collision, line of sight and rendering. The mesh approximates the collision surface. Decorative branches and leaves are permeable. Near a solid surface, the model reduces the current into the surface and increases flow along it. An arch can accelerate a stream through its opening. These local approximations affect swimmer motion. Suspended material and the coarse chemistry field still use the background flow. Root shade modifies incident light at the swimmer.

## What a swimmer feels

A seven-unit contact radius models a rounded body. Nearby fish exchange equal and opposite impulses based on overlap and closing speed, scaled by age and carried mass. A brush, a collision, pressing against a surface, holding a shell or touching an anemone can activate the skin. Impacts during a stroke are read on the next decision. Nearby fish across a wrapping boundary can touch.

The incoming direction rotates with yaw, pitch and roll. Two end regions and three rings of four regions respond to pressure. Signals fade after release and adapt under steady load. They reach the 24 neural inputs through 42 mutable inherited connections. Each hatchling starts with fresh receptors. Contact carries no object label. The separate pain system can still respond to a hard impact. This is a directional estimate of surface touch. It does not resolve exact fin or scale contact.

[Try the probe](https://ssullivan.github.io/colony/#touch). The controlled probe uses a level heading and neutral pitch. Changing bank rotates the body under the same stimulus. The last-stroke setting reads the paused animal. The number of neural inputs affected measures wiring activity. It cannot establish that the animal uses a cue well.

## Does a fish remember the way through an arch?

We ran this study on the previous 960-unit geometry before adding contact or basin relief. A recent meal can acquire a short route segment after a nearby view of the lip and roughly 50 units of estimated forward swimming at similar pressure. The fish updates the segment in body coordinates from its own motion estimate. On recall it can steer toward the opening before aiming for the meal. The procedure for storing and following that segment is programmed.

In each of 12 seeds, four swimmers made six guided departures with two opening depths and three sideways offsets. A synthetic meal marked the start. The teacher guided the outbound stroke in still water with no kelp. At release the examiner turned the fish and its relative memories together, stopped its momentum and allowed 156 autonomous return ticks. A return means getting within 18 units of the old meal.

| Return treatment | Through arch on bent trips, out of 192 | Reached meal on bent trips | Reached meal on straight trips, out of 96 |
| --- | ---: | ---: | ---: |
| Direct recall | 27 | 28 | 80 |
| Own route segment | 190 | 133 | 83 |
| Segment from opposite bend and depth | 0 | 138 | 66 |
| Own segment, opening depth memory cleared | 190 | 132 | 85 |

The segment changed **which route fish took**. The wrong segment also brought fish back, often by sending them around the wall. Correct recall therefore has a clear advantage for traversing the opening, with no demonstrated advantage over swapped recall for reaching the meal. On straight trips direct recall already worked well.

In 12 paired five-basin seas over 900 ticks, 2,035 of 77,001 direct meal-recall strokes pointed through an arch solid. Five swimmers in the route treatment used the added guidance over 77 strokes. Across seeds, 719 founding grazers survived with guidance and 718 survived without it. There is no clear survival benefit here. Both groups had long lives and optical calibration. These runs were separate from the wider-world checks.

## Reproduction

```sh
node living-check.cjs
COLONY_WIDTH=1440 node living-check.cjs
node arch-study.cjs
node passage-routes.cjs
python python/check_physics.py
python python/check_touch.py
node living-browser.cjs
```

The living checks run 240 ticks, check food accounting, verify that touch changes deep network outputs, and compare a saved continuation. The browser check needs Playwright and Chromium. The [PyTorch notes](python/README.md) include geometry export and a school example.

The study scripts validate and summarize [recorded trials](arch-data.js) and [open seas](passage-routes.json). To recompute, run each script with `--one i`, writing standard output to a separate directory per study as `i.json`. Use indices 0 through 11 for the arch study and 0 through 23 for open seas. Pass the corresponding directory to each script to rebuild its archive. The summaries use paired differences across seeds.
