# Predicting hidden torus paint

A moving torus presents two separate problems. Its center crosses the tank while the painted sector circles the hole. Even if the fish sees the rim clearly, it can lose the paint. The [previous controller](SURFACE_INTERCEPTION.md) tried to extrapolate the combined path of the painted point. The new controller predicts the two motions separately and adds them together at each future time.

## What the fish learned

The [surface reader](python/autonomous/surface_reader.py) sends a signed direction across the tank and up. A new [rotation network](python/autonomous/ring_spin.py) learns how fast the direction is turning, including which way. Imagine rotating each old sighting forward to the present. If the speed is right, the directions should line up. A fixed table measures that agreement for 37 speeds and a small neural network learns a continuous rate from the pattern. Mirroring the observations reverses the sign of the prediction.

A full turn can cross the boundary between +180° and −180°. Averaging vectors keeps two observations near that boundary together. Conflicting sightings produce a shorter vector and a smaller steering offset. The fish retains up to ten seconds of timed measurements. Through a gap it advances the angle from the last estimate. Only another real observation can revise that estimate. This also saves the cost of running the rate network while paint is missing.

The existing pursuit network predicts the center initially. Once there is enough history, the existing [harmonic fit](python/autonomous/intercept_models.py) estimates its crossing path from the rim. Geometry then places the painted point on the tube, 33.15 cm from the center, at seven times from now to three seconds ahead. The existing turn network steers from those positions. The rotation rate is learned. Advancing a vector, fitting the center and converting coordinates are still explicit calculations. The fish gets no true rate, shape identifier, seed or simulator position.

The original World and actor remain frozen. With `--ring-drive`, the actor supplies the speed request when the reader recognizes a ring. The spherical timing model otherwise slows the fish to wait for a cap to face it. A sector on this ring travels sideways. A slow approach can leave the fish unable to keep up.

## First physical contact in Unreal

Only a first touch within 25.71° of the painted center counts. Aim error measures the predicted painted point at the final camera exposure. A small aim error can still end in a miss when the fish has too much lateral speed or too little time to turn.

| Moving paths | Controller | Paint hits | Contacts | Median aim error |
|---|---|---:|---:|---:|
| Earlier eight | Previous reader | 2/8 | 7/8 | 33.2 cm |
| Earlier eight | Split motion and actor speed, run 1 | 7/8 | 8/8 | 5.9 cm |
| Recent eight | Previous reader | 3/8 | 8/8 | 66.1 cm |
| Recent eight | Split motion with previous speed, run 1 | 3/8 | 7/8 | 5.2 cm |
| Recent eight | Split motion and actor speed, run 1 | 5/8 | 8/8 | 9.6 cm |
| Fresh eight | Previous reader | 2/8 | 6/8 | 47.7 cm |
| Fresh eight | Split motion and actor speed, run 1 | 4/8 | 8/8 | 7.4 cm |
| Same eight repeated | Split motion and actor speed, run 3 | 4/8 | 8/8 | 7.1 cm |

On the two priority paths from the recent set, run 1 with actor speed hit 67245091 at 2.83° and missed 1700481981 at 28.94°. On the fresh set, three earlier failures became hits and one earlier hit became a miss. The short-glimpse model repeated those four hits. Its four misses measured 26.33°, 27.12°, 28.54° and 32.42°. Eight swims are a small sample.

## How long the forecast lasts

Three [training runs](python/autonomous/train_ring.py) used synthetic rotations with randomized periods, both directions, gaps, noise and misleading measurements. The first used 2,400 updates. The second used 3,600 with additional correlated camera errors. The third used 3,200 and emphasized short glimpses. It magnified small differences between the candidate speeds while the observed arc was still short. No swim in the table supplied optimization targets for these runs.

The [offline test](python/autonomous/ring_report.py) freezes the observations before the final exposure and measures angular error at that exposure. It can apply different checkpoints to exactly the same history. Holding the last measured direction fixed gives a simple reference for angular error. That reference is separate from the previous controller's physical swims.

| Same eight recordings from the fresh run 1 swims | Last direction held | Run 1 | Run 3 |
|---|---:|---:|---:|
| Hide the last second | 56.8° | 20.4° | 19.6° |
| Hide the last three seconds | 162.2° | 20.5° | 20.2° |
| Hide the last five seconds | 65.0° | 33.7° | 24.1° |

The longer cutoff can leave only a fraction of a second to observe the spin. A full revolution can also bring the paint close to its old direction, so the reference error need not increase with time. On the fresh previous-controller recordings the natural gap was 4.30 seconds at the median. Run 3 predicted the final direction to 11.4° median error compared with 97.6° for holding the last direction.

## Live test with paint readings cut off

A second fresh panel tested the specific behavior in closed loop. Both swimmers used the same World-backed speed policy and could see the rim. After exposure 60 (three seconds), the reader stopped reporting paint directions. The fish still received images. This experiment removes the explicit direction signal without erasing the painted pixels from the camera. The saved measurements contained no paint vectors past the cutoff, and the learned rate stayed fixed through every gap.

| Controller | Paint hits | Contacts | Timeouts | Median aim error |
|---|---:|---:|---:|---:|
| Earlier pursuit with actor speed | 1/8 | 3/8 | 5/8 | 95.1 cm |
| Separate center and run 3 rotation with actor speed | 3/8 | 6/8 | 2/8 | 17.8 cm |

The new controller's median gap was 2.8 seconds. At the final exposure it predicted the painted direction to 34.2° median error, compared with 160.2° for holding the last direction. The three hits came after gaps of 2.40, 2.95 and 2.50 seconds. One previous hit became a 28.00° miss. Both timeouts left the fish without a reading for 13.75 seconds, well beyond the longest 6.5-second training forecast. Even a small rate error accumulates over that long a gap.

This comparison tests the combination of the new center tracking and learned rotation. It cannot tell us how many additional hits came from either alone.

## Speed and reproducibility

On the eight unmasked run 3 swims the entire decision took 33.5 ms at the median and 70.7 ms at the 95th percentile. Of 931 decisions, 15 exceeded the 85 ms budget. In the live cutoff test the new controller's 95th percentile was 79.0 ms, with 46 of 1,356 decisions over budget. The simulator and other jobs shared the machine. These measurements include the existing vision and World models.

[Training, live trials and replay](python/autonomous/EXPERIMENTS.md#predict-hidden-torus-paint) are opt-in. The existing controller is unchanged without the new options. The recommended checkpoint is `python/runs/ring-spin-3/spin.pt`. The checkpoints and full recordings stay local.

| Local recording under `Local/` | Purpose |
|---|---|
| `surface-dev-2`, `surface-holdout-1` | Earlier and recent reader baselines |
| `orbit-old-1`, `orbit-dev-2` | Run 1 with actor speed on those two sets |
| `orbit-dev-1` | Run 1 with previous speed on the recent set |
| `orbit-pairs-1`, `orbit-short-1` | Fresh paired comparison and run 3 repeat |
| `orbit-hidden-1` | Fresh paired comparison with a three-second cutoff |
