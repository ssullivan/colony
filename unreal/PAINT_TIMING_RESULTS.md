# Learning when to reach a rotating mark

The independent fish hit the painted area on its first physical touch in **14 of 16 fresh swims**. Moving the mark to the opposite side of the same sphere shifted arrival by as much as 2.85 seconds. With the paint measurements removed from memory, the largest shift was 0.05 seconds.

This is an opt-in experiment for fixed spheres. The normal fish and its checkpoints are unchanged. The sample covers eight pairs across two implementations of the visual processing. Moving centers, oblique spins, reefs, rings and unfamiliar rotation periods remain untested here.

The [follow-up interception experiment](PURSUIT_RESULTS.md) trains the fish to anticipate sideways movement and tests both fixed and moving spheres.

## What the fish learned

The [previous visual student](VISUAL_STEERING_RESULTS.md) learned to turn toward the target. It usually got there in about five seconds, regardless of where the paint would be. Its World encoder, recurrent actor and turn weights remain frozen.

The [new model](python/autonomous/timing.py) learned two related tasks.

1. **Predict the rotation from partial views.** At each step the fish can look back at seven seconds of paint measurements. The model predicts alignment every quarter second from now to seven seconds ahead. A value of +1 means the paint faces the fish, 0 means it faces sideways and −1 means it faces away. An empty view still advances the clock. This lets a short glimpse inform the approach even after the mark disappears.
2. **Choose a speed.** A second network reads this predicted curve, optical range, measured speed and the speed the recurrent actor would have chosen. The pilot tracks its request with glide disabled. A slower approach can put the nose at the right spot on the next turn. Across the two panels, mean time to first touch rose from 5.24 seconds to 8.36 seconds.

[Offline training](python/autonomous/train_timing.py) used synthetic partial arcs with three- and six-second periods, noisy measurements and dropped frames. Training compared 96 sampled speeds per example using a simple model of inertia and straight travel. The target favored alignment at first touch with a small cost for taking longer. This is supervised learning from simulated attempts. It has yet to learn directly from rewards in live swims. The [training run](python/runs/paint-speed-1/report.json) took 20.85 seconds for 2,400 updates on one CPU thread.

The [live controller](python/autonomous/runtime.py) has no teacher, rotation fit, supplied phase, launch timer or search over possible actions. [Deterministic vision code](python/autonomous/paint.py) still finds the outline, measures the visible mark, estimates distance using the known sphere radius and corrects the bearing for the offset left eye. The existing motor limits and emergency check remain. No emergency override occurred in the 48 comparison swims.

## Was it reacting to the rotation?

Each pair uses the same fixed center, spin direction, speed and water settings. Changing one seed bit starts the mark 180° away. The scorer verified matching centers and opposite initial paint directions from worker logs after collection. It counted only first contacts within 25.71° of the mark center. All 48 swims reached the sphere within 16.75 seconds.

| Fresh panel | Previous visual student | Timing with measurements hidden | Learned timing |
|---|---:|---:|---:|
| [Full stereo search](Local/paint-pairs-1/report.json) | 2/8 | 1/8 | **7/8** |
| [Outline tracking](Local/paint-pairs-2/report.json) | 1/8 | 0/8 | **7/8** |
| Total | 3/16 | 1/16 | **14/16** |

The masked fish kept the same optical range, bearing correction, raw camera images, World, pilot and speed network. Only the explicit measurements of the mark were zeroed. This comparison helps separate timing from the benefits of better aim or simply swimming more slowly.

| Rotation | Time for half a turn | Arrival shifts with full search | Arrival shifts with tracking |
|---|---:|---:|---:|
| Horizontal, both directions | 3.00 s | 2.85 s, 2.80 s | 2.85 s, 2.80 s |
| Vertical, both directions | 1.50 s | 1.25 s, 1.25 s | 1.30 s, 1.15 s |

The two misses were on fast vertical spins. Seed 1887397288 missed at 26.95° and seed 1256747642 at 27.42°. The largest shift for the previous visual student was 0.10 seconds. These paired measurements are early evidence of learned timing on the trained types of rotation. The tiny panel cannot establish a general success rate.

### Forecasting after losing sight of the mark

For each exposure without a detection, the scorer looked for at least four earlier detections in the model's actual sampled history. It compared the saved prediction with the true alignment at the **later** exposure, using the fish's position then. Smaller mean absolute error is better. The reference always predicts zero alignment. Adjacent frames from one swim are correlated.

| Panel | Horizon | Eligible frames | Model error | Zero reference |
|---|---:|---:|---:|---:|
| [Full search](Local/paint-pairs-1/arrival.json) | 1 s | 695 | 0.084 | 0.651 |
| Full search | 2 s | 535 | 0.103 | 0.662 |
| [Tracking](Local/paint-pairs-2/arrival.json) | 1 s | 689 | 0.110 | 0.656 |
| Tracking | 2 s | 529 | 0.140 | 0.668 |

## Speed and verification

The faster path runs a full stereo search when it needs to find the sphere. While the current frame still has a reliable outline, it updates the bearing and radius from that outline and keeps the last detector confidence. The timing model and World still run every tick. Only 45 of 1,280 timed steps needed the full detector on the second panel.

| Timing controller | Median control | 95th percentile | Actor 95th percentile | Ticks over 85 ms | Including Unreal |
|---|---:|---:|---:|---:|---:|
| Full stereo search | 33.79 ms | 51.28 ms | 2.54 ms | 8/1,395 | 17.3 ticks/s |
| Outline tracking | 14.81 ms | **25.11 ms** | 2.09 ms | 0/1,280 | **26.9 ticks/s** |

The physics clock advances 50 ms per step. Two tracked decisions exceeded 50 ms and the worst took 61.11 ms. The panels used different fresh seeds, and some other checks ran during collection. Treat this as a local throughput measurement. The [original development panel](Local/arrival-pilot-2/report.json) informed the bearing correction and is excluded from the fresh results.

Re-scoring the saved worker logs reproduced all 48 outcomes and contact errors. Replaying the camera and body recordings reproduced the inputs, forecasts and applied commands exactly on [1,395 full-search steps](Local/paint-pairs-1/timed_replay.json), [1,280 tracked steps](Local/paint-pairs-2/timed_replay.json) and [1,679 tracked steps with paint measurements hidden](Local/paint-pairs-2/masked_replay.json).

See [training and replay commands](python/autonomous/EXPERIMENTS.md#learn-when-to-reach-a-rotating-mark) and [tests](python/test_paint_timing.py). The first panel used `--first 719386` and the second used `--first 724812 --track`. Both used the [same timing checkpoint](python/runs/paint-speed-1/timing.pt). Checkpoints, recordings and worker reports are local artifacts excluded from Git.
