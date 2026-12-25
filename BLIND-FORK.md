# The Blind Fork · v76

[Run the memory swap](https://ssullivan.github.io/colony/#blind-fork) · [New layouts](fork-transfer.json) · [First test](fork-study.json)

The single rock in [v75](WAYFINDING.md) was easy to avoid by swimming toward the nearest opening. A fork presents two openings. A swimmer gets one view of the far end, then has to choose when it can see only the entrances.

**Try the intervention.** Choose Glimpse, then Cloud. Press the two fish labels to compare what each remembers. Hide the reef to see just the surface points and meal marker. In Change the swim, set the memory age to 53 to make the survey expire. These controls work on detached copies.

## How the test works

A calibrated fish starts at rest, 140 units from a remembered meal. Both twins see the same survey out to 80 units. To isolate the first observation we age this memory by six strokes at rest. This is a controlled delay, with no simulated sleep or metabolism. For the swim, the sight limit is 28 units. The cloudy water is a range intervention. The test does not simulate a moving plume. Both copies have the same goal, pressure control, pain responses, body and local view at the start of the swim.

The opposite survey comes from running the same range sensor at the same pose in a separate scene with the other channel blocked. Only those remembered points are transplanted. The observer retains the actual terrain. The erased group loses only the initial survey and can still map later views. The one-view group cannot accumulate surface points. The gap controls use the same angular scan as v75 and can be run with or without memory.

The decision is scored when the swimmer first crosses a plane 31 units forward. On the new layouts the blocking spur begins at least 60 units from the starting point, beyond the 28-unit view until the fish has crossed that plane. The scorer uses the side of the crossing. Entering the open channel and reaching the meal are separate outcomes. An arrival is a three-dimensional approach within 18 units in at most 115 strokes. A clean arrival has no ticks in contact with rock.

## A failure that changed the model

The first 16 head-on demonstrations all succeeded. Changing the starting heading by just 0.12 radians exposed a problem. Across 768 crossings with angled starts the original point map chose correctly **384 times**. A route could pass through the unseen interior between two observed points. The first study used two fixed widths and a later scoring plane 37 units forward. It is a development result. Use the comparisons within the new study to estimate the effect of changing the planner.

The revised model assigns some risk to the unseen space immediately behind each return. We tested on new seeds, with headings varying from 0.04 to 0.28 radians in either direction, two variable channel widths and a longitudinal shift of −1 to 6 units. Each of 12 seeds supplies eight bodies. Each swims both sides, both headings and both widths with every controller. All runs use the same family of four ellipsoids, still water and the same depth feedback. The test measures transfer within that family.

| Controller | Chose open channel | Reached meal | Clean arrivals |
| --- | ---: | ---: | ---: |
| Remember surfaces | 768 | 764 | 740 |
| Forget first glance | 384 | 366 | 222 |
| Opposite survey | 0 | 0 | 0 |
| Current view only | 384 | 362 | 220 |
| Remember points without estimating rock thickness | 736 | 708 | 652 |
| Steer toward a gap using remembered points | 493 | 434 | 368 |
| Steer toward a visible gap | 384 | 379 | 365 |

Remembering the first glance added 33.17 arrivals per 64 crossings compared with erasing it (paired 95% t interval 31.69 to 34.65). Allowing for rock thickness added 4.67 arrivals per 64 compared with the point map (2.28 to 7.05). The 12 seed-level differences are the units for the intervals. Swapping the survey reverses the choice. This demonstrates causal use of the stored view in a designed task. The fish were given a good memory of the meal and time to survey the fork.

## What was learned

The planner uses each fish's own estimates of speed, turn response and drift. The test estimates movement from a warm-up swim and a turn, then keeps the calibration fixed. In the sea the regular motion learner and visual calibration keep working. The existing imagination network can price each candidate thrust from predicted sensations. The test starts with untrained sensation weights.

The spatial memory, cost function, search procedure and bias toward solid objects are programmed. The fish did not learn the concept of a solid object from these tests.

* Up to 48 forward/right surface samples survive for 52 strokes. Measured yaw and displacement update them after movement. Nearby fresh observations replace old ones. A clear view through an expected point removes it. A nearer occluder can hide it. Samples at very different pressure readings are discarded. Basin crossings clear the map.
* The planner looks ahead up to 84 units in 6-unit steps. It works backwards across 19 lateral positions per step to combine travel distance and risk. Positions too close to a surface are expensive. The revised planner also discounts routes 6, 12 and 18 units behind a sample, with decreasing penalties. That assumption can be wrong for thin objects.
* The controller simulates three steering choices over four strokes toward the next bend, then applies one command. The live route controller still defers to sleep, escapes, breathing and other higher-priority actions. The plan is horizontal. The pressure controller handles depth in the test.

## Free swimming

In a new Combined sea, select **Distinct reefs**, **Split reefs** and **Remember reef surfaces** under Route planning. The setup button also selects the five-basin sea, pressure and optical feedback, reef grazing and the shell builder. One split reef appears in Sunlit Reef and two in Violet Narrows. The blocked side depends on the seed. Both aquarium renderers use the physical surfaces. At shallow depths a swimmer may pass over them.

The free-swimming experiment used 12 new paired seeds, 600 ticks per sea, five basins, width 1,440, 93 founding grazers and 15 hunters per seed. Energy and object ownership were checked every 50 ticks. The sea uses ordinary visibility, migration, hunting, memory and feeding. There is no special first look, cloud or forced destination.

| Route treatment | Route decisions | Older points available | Commands changed by older points | Surviving founding grazers |
| --- | ---: | ---: | ---: | ---: |
| Point map disabled, current points only | 4,422 | 0 | 0 | 839 |
| Remember points | 4,423 | 358 | 1 | 839 |
| Remember surfaces | 4,399 | 362 | 2 | 839 |

The counterfactual compares turn and thrust on the same stroke against the same planner using only its current view, before final motor limits. Counts include all eligible routes to remembered meals across all basins. They do not count fork encounters specifically. A training lane supplies exactly the glimpse a fish needs. In the live sea the code samples surfaces when the fish is already planning a meal return. It may have passed the best viewpoint long before. Survival differences were undetectable.

[Point controls](fork-seas.json) · [Surface runs](solid-seas.json) · [PyTorch](python/README.md)

## Reproduce

Run these from the repository root. Use Node 22 or later. Playwright and Chromium are needed for the browser check. PyTorch is needed for the Python comparison.

```sh
node fork-check.cjs
node fork-study.cjs --run
node fork-study.cjs --transfer --run
for script in fork-seas solid-seas; do
  dir=$(mktemp -d)
  last=23
  if [ "$script" = solid-seas ]; then last=11; fi
  for i in $(seq 0 "$last"); do node "$script.cjs" --one "$i" > "$dir/$i.json" || exit 1; done
  node "$script.cjs" "$dir"
done
python python/check_reef_map.py
node fork-browser.cjs
```

Omit the output directory or the study's `--run` flag to read the saved results.
