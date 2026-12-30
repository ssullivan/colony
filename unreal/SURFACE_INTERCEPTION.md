# Moving interceptions and paint detection

The revised timing and steering model hit **both moving targets that the previous fish missed**. It also hit all three problem cases from the earlier panel. Across both development panels, wider timing alone had more hits. The experimental controllers are opt-in. The [previous study](SWEEP_RESULTS.md) identifies the original misses.

## Two ways to recover the new misses

Each angle measures the distance from first contact to the center of the painted area. The cap ends at 25.71°. Times start with the first exposure and end at the physical contact reported by Unreal. A fast miss earns no credit.

| Case | Previous | Wider timing | Wider timing and revised steering |
|---|---:|---:|---:|
| Horizontal 67245091 | Miss, 27.62° at 6.35 s | Hit, 11.52° at 12.55 s | **Hit, 16.76° at 6.52 s** |
| Vertical 1700481981 | Miss, 26.83° at 6.57 s | Hit, 12.90° at 6.90 s | **Hit, 11.59° at 6.90 s** |

On the horizontal pass, the paint faced forward within half a degree. The nose still touched about 20 cm to the side of the sphere center. Wider timing waited another rotation. With the [refined turn network](python/runs/drift-turn-1/pursuit.pt), the fish made the earlier pass and saved 6.03 seconds. On the vertical pass, waiting about a third of a second was enough.

| Moving first touches | Previous | Wider timing | Wider timing and revised steering |
|---|---:|---:|---:|
| Earlier paths, including three misses | [7/8](Local/sweep-dev-3/pursuit.json) | [7/8](Local/cross-original-1/pursuit.json) | [7/8](Local/drift-original-1/pursuit.json) |
| Later paths, including two misses | [6/8](Local/sweep-pairs-1/pursuit.json) | [8/8](Local/cross-dev-1/pursuit.json) | [7/8](Local/drift-cross-1/pursuit.json) |
| **Total** | **13/16** | **15/16** | **14/16** |

The steering change recovered 1245183947, which wider timing alone missed by 0.42°. It lost hits on 1343767018 and 844629670. The latter missed by a large margin at 72.50°. The revised steering had 24.20°, 22.25° and 24.96° errors on the three original problem cases. The previous and wider clocks also ran four fixed controls per panel. Wider timing scored 4/4 on each. The revised steering was tested on moving targets only.

The [wider timing model](python/runs/sweep-clock-4/timing.pt) was trained in the previous round but had only been evaluated on stored images. It saw a wider range of apparent paint motion during training. The [steering refinement](python/autonomous/train_pursuit.py) used 320 updates of 192 simulated approaches. It models slower sideways response and the loss of forward speed during steep turns. The existing World, recurrent actor, learned center predictor and speed network stayed frozen. The fin controller still converts the requested movement into motor commands.

## Eight previously unseen moving paths

[The paired test](Local/cross-pairs-1/pursuit.json) alternated which fish swam first. Its eight seed families had no overlap with earlier scheduled panels. Both fish saw the same cases, water, deadline and steering camera. Both reached every surface. No emergency overrides or teacher calls were recorded.

| Model | Hits | Mean cost | 95th percentile control time |
|---|---:|---:|---:|
| Previous timing and steering | 6/8 | 10.76 s | 34.04 ms |
| Wider timing and revised steering | 5/8 | 11.69 s | 34.66 ms |
| [Wider timing alone, follow-up](Local/cross-wide-1/pursuit.json) | 6/8 | 10.85 s | 50.00 ms |

The timing-only follow-up ran after the paired comparison on those same eight paths. It retained the same six hits as the previous model, including 641304351. It ran under a different machine load. The two models in the paired comparison provide the closer latency comparison.

Mean cost uses actual first-touch time for a hit and the 16.75 s deadline for a miss. The candidate reduced the error on 58497394 from 44.08° to 25.77°. The point still fell outside the paint. It also missed 641304351 at 26.41° and 1989045805 at 44.62°. The paired result does not justify replacing the existing controller.

For the two priority paths, both options worked. Wider timing alone preserved more existing hits across the panels. The revised steering offers the faster horizontal interception, with a higher risk of missing other crossings. Neither option is enabled by default.

## What the fish can see

The earlier detector searched for the edge of a dark circular cap. Paint on a torus instead forms a sector around a hole. Shadows between spikes also produced confident but incorrect sightings. The new [reader](python/autonomous/surface_reader.py) uses 82,567 parameters to classify the object, estimate whether the mark is visible and predict its signed direction. It reads a 24 × 24 patch from the already rectified left eye. The worker's shape, seed, trajectory and direction labels never enter the controller.

[Training](python/autonomous/train_surface.py) used 5,192 measured outlines before splitting. Images came from the [older shape recordings](Local/shape-transfer-1/report.json) and [smooth spheres](Local/sweep-dev-3/report.json). Two moving families were set aside across all shapes. Each training rotation moves both the image and the answer. A hidden mark contributes to the visibility loss and is excluded from the direction loss. The [training report](python/runs/reader-1/report.json) lists the held-out families.

### Comparing identical images

The [offline audit](Local/reader-audit-1.json) compared both readers on the same tracked outlines from [another recording of the development paths](Local/shape-transfer-2/report.json). A reading is counted as accurate within 10° of the logged direction. A direction more than 30° away is a large error. The denominator includes frames where the mark may be hidden. These correlated observations measure detection quality on these paths.

| Shape | Outlines | Accepted, old → new | Within 10°, old → new | Over 30°, old → new |
|---|---:|---:|---:|---:|
| Torus | 1,584 | 2 → 1,578 | 0 → **1,238** | 2 → 22 |
| Spiky sphere | 1,577 | 333 → 433 | 261 → **421** | 69 → 3 |

The spiky-sphere median error among accepted readings changed from 3.70° to 3.84°. The gain came from many more correct readings and far fewer large errors. On the torus the new median was 5.15°.

### Using the readings during a swim

The shape experiment keeps the original [pursuit weights](python/runs/pursuit-3/pursuit.pt) and uses the wider clock. This isolates it from the separate steering experiment. The fish accumulates visual evidence about the shape over a swim. For a tube it tracks the signed position of the paint around the hole. The same learned pursuit head forecasts that point and chooses a turn. A ring sighting never enters the sphere's timing model. On a spiky sphere, estimates near the limb are logged, but only the better-resolved inner arc enters the clock.

The optical calibration assumes the project's known dimensions. The fitted spiky outline lies between the base and the tips. An effective radius 8% above the base helps estimate depth. The tube extends less far toward the fish than a sphere of the same outer radius. The controller accounts for this before limiting remaining distance to zero. It keeps the earlier depth estimate within two meters, where a single spike or the inner wall of the tube can look like the outer edge. These corrections assume a crossing at fixed forward depth.

The [first integration](Local/surface-dev-1/shapes.json) hit 3/8 on the torus and 1/8 on the spiky sphere. It admitted peripheral marks to a clock trained on inner arcs and could still report a 33 cm gap at tube contact. The second version changed the range handling, restricted clock inputs and used the wider timing checkpoint. The live changes were tested together, so the individual contribution of each change is unknown.

| Original eight moving paths | Previous hits | Revised hits | Revised contacts | Median direction error |
|---|---:|---:|---:|---:|
| Spiky sphere | 3/8 | **7/8** | 8/8 | 3.59° |
| Torus | 2/8 | **2/8** | 7/8 | 7.05° |

On the [repeat panel](Local/surface-dev-2/report.json), the fish registered paint during every swim. It hit the three original problem paths on the spiky sphere. The new reader saw the torus mark much more often, but the total number of torus hits was unchanged. On several misses the last usable direction was more than four seconds before contact. The pursuit network then had to forecast the sum of the ring's translation and the paint's rotation from old measurements.

### Transfer to eight other paths

The [second shape panel](Local/surface-holdout-1/report.json) used the paths of the two newer misses and six more moving cases. None of these families supplied training images. The fish saw both shapes with the same reader and weights. There were no emergency overrides.

| Shape | Hits | Contacts | Swims with paint readings | Readings within 10° | Errors over 30° | Median error |
|---|---:|---:|---:|---:|---:|---:|
| Spiky sphere | **6/8** | 7/8 | 7/8 | 239/270 | 2 | 4.04° |
| Torus | **3/8** | 8/8 | 8/8 | 934/1,433 | 100 | 6.67° |

Four spiky-sphere hits were within 0.51° of the boundary. The timeout on 1911929115 had no accepted direction. These small margins matter when interpreting the success rate.

For 67245091, the fish hit the spiky sphere at 25.68° and missed the torus at 78.81°. For 1700481981, it missed the spiky sphere at 27.53° and the torus at 171.92°. The last torus readings came 5.3 s and 4.9 s before contact respectively. Tracking the rotating sector through that final loss of vision remains a problem.

## What the speed measurements include

The reader reuses the rectified image and processes a single crop per valid outline. It does not run a second full-frame detector. In a [local timing check](Local/reader-speed-1.json), the median cost of extracting a direction on a spiky sphere was 0.79 ms for the new reader and 1.50 ms for the original. On the torus the corresponding times were 1.09 ms and 0.54 ms. The earlier method almost always rejected the torus. Each shape used 128 early views, timed four times after warmup. These measurements exclude the common cost of locating the object.

On the [repeat shape panel](Local/surface-dev-2/shapes.json) the 95th percentile for the entire controller was 55.44 ms on the torus and 48.23 ms on the spiky sphere. Eight of 3,726 decisions exceeded the 85 ms budget. The slowest took 146.98 ms. Other local jobs ran concurrently. These are measurements under load, and the controller cannot guarantee a 50 ms deadline.

On [the other eight shape paths](Local/surface-holdout-1/shapes.json) the corresponding 95th percentiles were 52.53 ms and 50.39 ms. Five of 3,704 decisions exceeded 85 ms.

Replaying the recorded eyes and motion sensors reproduced all **19,138 decisions** across the four development runs, both arms of the fresh comparison, the timing-only follow-up and both final shape panels. This includes the signed paint directions on the [repeat](Local/surface-dev-2/pursuit_replay.json) and [held-out](Local/surface-holdout-1/pursuit_replay.json) shapes. The full Python suite passed 603 tests with one skipped.

The [training and replay commands](python/autonomous/EXPERIMENTS.md#detect-paint-on-moving-shapes) use the same World, camera and actor checkpoints as the previous work. The new experiments required two training runs, one for the [reader](python/runs/reader-1/reader.pt) and one for [steering](python/runs/drift-turn-1/pursuit.pt). The wider timing checkpoint already existed. [Focused tests](python/test_surface_reader.py) cover camera axes, rotation augmentation, the tube opening, hidden marks, signed angles, depth stability and gradient flow. All recordings and weights linked under `Local` and `python/runs` are local artifacts excluded from Git.
