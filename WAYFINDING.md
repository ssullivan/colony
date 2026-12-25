# The Way Around · v75

[Run the crossing](https://ssullivan.github.io/colony/#detour) · [Test shell memory](https://ssullivan.github.io/colony/#under-kelp)

Does projecting the next 40 strokes help more than looking for an open direction? In a single-rock test the simple rule reached the goal just as often and hit the rock less. This makes it an important control for harder tests.

## What a fish imagines

Choose **Route planning → Imagine 40 strokes** in a new Combined sea. Colony still uses the fish's own memory of a meal. It consults this route when there are no visible targets and the remembered place has sufficient confidence and value. Known arch crossings keep their own waypoints. The route planner runs when the ordinary imagination system has no active maneuver or new breathing or sediment decision. It skips hunters, escape, sleep, dangerous breath levels, active reef grazing and large depth differences. Nest handling and safety reflexes can still override steering.

1. The sensor takes up to 25 horizontal sight lines across 216 degrees at the current eye depth. Each reports only the nearest visible solid, in four-unit bins out to the smaller of sight range and 80 units. Forecast code has no geometry, food coordinates, random draws or hidden passage labels.
2. The fish predicts forward and sideways travel from its own turning response, sensed yaw, propulsion and drift. It uses visual calibration when available and the existing motion learner otherwise. Each stroke updates angle with damping. A 40-stroke candidate initially aims off center for 24 strokes and then turns back toward the remembered place. An eight-stroke candidate only simulates the first part. The fish issues one command and reconsiders next stroke.
3. If straight travel would pass within 9.8 units of a visible surface sample, it compares ten more headings, from ±0.35 to ±1.75 radians. Cost is remaining distance plus twice the absolute offset, six times the shortfall in clearance, and 30 times predicted bodily burden. The existing Continue predictor evaluates each first thrust using hunger, gill effort, distress, nausea and danger at 8, 40 and 120 strokes. Its input lacks turn direction, so equal thrusts receive the same bodily cost. The motion forecast distinguishes left from right.
4. The motion estimates and sensation predictions are learned. The candidate set, safety margin, scoring weights and selection rule are programmed. This is horizontal, local planning. Unseen surfaces can surprise the swimmer. It has no learned model of whole routes, future food availability or other fish. Sleep and dreams are unchanged.

The observer shows the actual terrain and finish. The model sees only the gold surface samples and a private estimate of where the meal was. In **Predict only**, proposed steering changes are counted but the normal motor command remains in charge.

## Matched crossings

Each of 12 seeds supplies eight bodies. Each swims both sides of a rock, with two starting headings and two rock widths, for 64 cases per seed. The starting meal memory is accurate. The swimmer then integrates rounded motion and compares pressure. Practice estimates propulsion from skin flow and turning from a sustained turn. Trial bodies use real water physics, pain and contact resolution. They keep a fixed calibration and begin with untrained sensation weights, so the crossing isolates spatial prediction. An arrival requires coming within 18 units in three dimensions by tick 115. A clean arrival has zero contact ticks. Repeated ticks in contact with the same face count separately.

| Controller | Arrived with depth control | Clean | Contact ticks | Arrived with free drift | Clean |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40 strokes | 768 | 676 | 536 | 364 | 322 |
| 8 strokes | 754 | 750 | 70 | 342 | 340 |
| Clear bearing | 768 | 767 | 2 | 368 | 368 |
| Straight | 0 | 0 | 5,720 | 2 | 0 |
| Mirrored surface cues | 0 | 0 | 4,152 | 0 | 0 |

The first runs used zero dive input. Some fish reached the goal horizontally but swam past at another depth. We added the same pressure feedback used at a remembered opening to every arm, then repeated all cases on the same seeds. This was a follow-up on the original layouts. The free sea keeps its usual vertical controllers. Clear bearing was added after the initial comparison. It picks the smallest angular offset with an unobstructed straight corridor, using the same samples, clearance margin and steering law. It never simulates movement.

With pressure control, the 40-stroke planner averaged 7.58 fewer clean arrivals per 64 cases than Clear bearing (paired 95% t interval 4.77 to 10.39 fewer). Compared with eight strokes it averaged 1.17 more arrivals (−0.31 to +2.65). These intervals treat the seed as the independent unit. All cases use a single family of rock shapes. A better next test would have a tempting opening that leads into a dead end and an early view of the exit that later disappears.

[Pressure runs](route-study.json) · [Original drift runs](route-drift.json)

## Free swimming

The free-sea runs use 12 matched seeds, 600 ticks, five basins, width 1,440, 93 founding grazers and 15 hunters per sea. Each starts with the same food web, body physics, banking, visual calibration, place outcomes, remembered arches, reef patch recall and eight-piece nest memory. Compare the planner with the same route controller restricted to swimming straight. The fish choose goals and can abandon them. Trajectories diverge after steering changes.

The planner considered 5,014 route strokes, flagged 514 likely obstructions and selected a detour on 327. On 305 strokes the immediate command actually differed from straight pursuit. Several headings can saturate at the same turn and thrust. The sensation predictor changed the winning heading **zero times**. In a targeted test an artificially strong learned effort cost does change the choice. Its usefulness in ordinary swimming remains unproven.

Each arm retained 845 of 1,116 founding grazers. The mean difference was zero survivors per seed (paired 95% interval −0.27 to +0.27). Total contact ticks were 17,266 with planning and 17,248 for straight steering. No survival benefit was evident over this interval. We have no free-sea comparison against Clear bearing yet.

[Paired world records](route-seas.json). The route counters measure proposals on strokes that reached the end of the imagination update. A changed command differs from straight pursuit before protective reflexes and final fin limits. The field route_meals counts strokes guided toward a remembered meal. It is not a count of bites. Bumps cover all ledge and relief contacts in all basins.

## Shell memory

Choose **Nest building → Under kelp** to let each builder retain up to eight pieces on one visible shelf. The memory matches rounded rim-relative positions, shape and rim membership one-to-one. Turns rotate the remembered positions. A first clear empty view suppresses pursuit, a second removes the piece, and predictions expire after 64 strokes. A remembered piece can steer the builder but only a visible piece in physical reach can be picked up. Newborns start empty. Migration clears the shelf.

The learned visual estimator reads reconstructed silhouettes. The same sequence weights combine the rim image with a mouth contact before the learned brace decision. The tracker itself uses a fixed matching rule. A piece removed under kelp remains in the estimate until it can be checked. Crowding and the slot limit can lead to errors.

Against the previous timed builder in 12 paired seas, builders used a hidden target on 2,742 strokes. On 245 of those the chosen target differed from the previous focus or there was no previous focus. Memory changed the rounded rim estimate on 168 of 909 deliveries compared with the same immediate view. Builders finished 186 shelters versus 200 for the timed builder (difference per sea −1.17, 95% interval −4.25 to +1.92). This comparison changes both target tracking and rim estimation. Neither a construction benefit nor a survival benefit is established. [Builder records](shell-seas.json)

## Reproduce

Run these from the repository root. The two world studies can take several minutes. A fresh temporary directory keeps each set of raw records separate.

```sh
node wayfinding-check.cjs
node shell-memory-check.cjs
node route-study.cjs --run
node route-study.cjs --drift --run
for study in shell-seas route-seas; do
  dir=$(mktemp -d)
  for i in $(seq 0 23); do node "$study.cjs" --one "$i" > "$dir/$i.json" || exit 1; done
  node "$study.cjs" "$dir"
done
python python/check_wayfinding.py
node route-browser.cjs
```

The browser check uses Playwright and Chromium. The Python check uses PyTorch. Run the study scripts without arguments to summarize the saved results.
