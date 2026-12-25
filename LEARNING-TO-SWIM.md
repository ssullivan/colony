# Learning to Swim · v67

[Run the lane test](https://ssullivan.github.io/colony/#optic). Select a body, change the response of the fins, and compare the learner with a frozen copy, one that loses sight of the kelp or one that sees another swimmer’s journey. Select **Restored** to see the aftereffect.

A [zebrafish motor adaptation experiment](ZEBRAFISH.md) inspired the question. Colony uses its own controller and simulated water. We designed a learning rule for adjusting a motor command. These trials do not establish that a biological fish uses this rule.

## What the swimmer knows

In v66, horizontal velocity in the moving-water body included the effect of currents. Using it directly in place memory gave the swimmer an accurate estimate even in darkness. New Combined seas use an estimate from skin receptors, body attitude, sensed turns and repeated views of nearby kelp. Place and orchard memories, shell tracking, movement prediction and target progress use this estimate. Position and water fields remain with the simulator. This change concerns self-motion estimation. Other tasks still use the existing sensory and reflex systems.

* **Feeling the water.** Three pressure signals lag behind the water moving over the body. The swimmer estimates motion through the water from those signals and its pitch and roll. The estimate drifts with the current.
* **Watching the kelp.** Over 12 strokes a swimmer rotates up to three remembered views and accumulates estimated displacement and effort. The same shape can occur in many places. Large jumps and ambiguous matches are discarded. A successful comparison gives a visual estimate of travel. The residual updates a short-lived drift correction. Losing sight of the kelp can leave the fish without a match.
* **Learning a response.** Project the visual displacement onto the accumulated forward command. Ignore weak, reversing and interrupted sequences. The first four usable comparisons initialize a personal reference. The recent estimate then moves 31% toward each observation and the reference moves 1.2%. The ratio of reference to recent response scales positive thrust within 0.72–1.45, capped at full effort. This compensates for a recent change and can overcorrect when that change ends. The update rates and bounds were chosen by hand.
* **Limits.** Reverse, sleep, escape and respiratory overrides retain priority. A new body starts with no samples. Migration clears the comparison and estimated drift while retaining learned response. A change in current can resemble a change in fin efficiency. The learner estimates their combined effect on travel.

**Visual motion** is available with moving water. Choose **Learn stroke response** for both estimates and adaptation, **Estimate motion only** for sensory estimates with unmodified thrust, or **Earlier navigation** for the old model. Existing saves retain their behavior. In the inspector, comparisons count usable motor lessons. The thrust scale shows the learned multiplier before safety overrides and saturation.

## A controlled change in the body

[Lane results](optic-results.json) · [Simulation](optic-lane.js) · [Scoring](optic-study.cjs)

Twelve seeds each supplied eight bodies. They swam in still water along a straight course with neutral trim, a fixed view range and repeated kelp shapes. The lane fixes intended thrust at 52% and uses the normal movement solver and visual calibration. It bypasses food seeking and other decisions. All copies receive identical observations and commands during the first 96 strokes. We change the physical response to thrust for 144 strokes and restore it for 120. The physical multiplier never enters the learning rule.

The frozen copy retains its estimates from stroke 96. The hidden-kelp copy receives empty views. The replay copy gets the next body’s visual sequence under the opposite change. The tested fish's own effort and skin feedback remain intact. The body menu reruns the first fish of each seed locally. We used a separate design seed while developing the task.

| Response during change | Mean absolute error with learning | Frozen | Kelp hidden | Replay | Travel just after restoration with learning |
| --- | ---: | ---: | ---: | ---: | ---: |
| 65% | 7.6% | 35.8% | 35.8% | 35.9% | 138.5% |
| 135% | 2.9% | 33.4% | 33.4% | 61.7% | 79.4% |

Distance is normalized to each swimmer's mean on strokes 61–96. Absolute error is the distance of the mean on strokes 205–240 from that baseline, computed per swimmer before averaging. After restoration we measure strokes 245–252 to let some inertia pass. Late in recovery, strokes 325–360 averaged 95.2% and 100.7% of baseline. In the lower response condition the reduction in error versus frozen was 28.2 percentage points (approximate 95% paired interval 27.7–28.7). In the higher response condition it was 30.5 points (29.5–31.4). All intervals treat the seed as the paired unit.

## Does it help in open water?

[Free-swimming data](optic-seas.json) · [Runner](optic-seas.cjs)

Twelve different seed pairs ran for 900 ticks in five basins. Both arms used the sensory navigation estimate, delayed site values, long lives, moving water, a food web with copepods, predators, learned appetites and nest building. Only one arm could adapt thrust. There was no imposed change in the fins.

| Total across 12 seas | Estimate only | Adapt thrust |
| --- | ---: | ---: |
| Bites | 11,661 | 11,684 |
| Harmful bites | 2,091 | 2,101 |
| Surviving grazer founders | 667 | 670 |
| Offspring reaching 180 ticks | 225 | 225 |

In the adaptive seas, 1,035 individual swimmers reached four comparisons. The correction changed thrust by over 0.01 on 248,069 of 1,029,533 strokes. Survival differed by +0.25 grazer founders per sea (approximate 95% paired interval −2.74 to +3.24). The difference in offspring reaching 180 was zero (−3.52 to +3.52). The study leaves the fitness effect unresolved.

On those same adaptive swims the examiner compared estimated and physical horizontal velocity after each step. Subtracting the estimated drift from the rounded estimate gives an approximate skin-only comparison. Across seas the mean error was 0.418 units per tick without drift correction and 0.364 with it, about 13% lower. This comparison keeps behavior fixed and measures velocity error. It cannot establish a benefit for long journeys or migration.

## Reproduce

```sh
node optic-check.cjs
node optic-study.cjs --run
node optic-seas.cjs
node optic-browser.cjs  # requires Playwright and Chromium
python python/check_optic.py  # requires PyTorch
```

To regenerate the free-swimming archive, run the following from Colony's root.

```sh
out=$(mktemp -d)
for i in $(seq 0 23); do node optic-seas.cjs --one "$i" > "$out/$i.json" || exit 1; done
node optic-seas.cjs "$out"
```

The [PyTorch module](python/README.md) accepts batched landmark observations from a training environment. CPU parity checks cover eight sensory streams in two precisions. GPU results are unverified.
