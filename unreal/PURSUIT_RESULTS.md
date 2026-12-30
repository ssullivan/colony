# Intercepting a moving painted sphere

The [follow-up experiment](SWEEP_RESULTS.md) revisits the three moving misses below and tests the same fish on a torus and a spiky sphere.

The new fish reached all eight moving spheres and hit the painted area on **5 of 8** first touches. The previous timed student reached four and hit no paint. Both fish hit the same three of four fixed marks. The new model is opt-in. This is a small comparison of independent students, with no claim of superiority to the normal planner.

## Final comparison on fresh cases

The [paired panel](Local/pursuit-pairs-3/pursuit.json) used 12 previously unused families with the final weights frozen. Both fish swam each case in alternating order with identical targets and water. Only a first physical contact within 25.71° of the mark center earned a hit. The deadline was 16.75 seconds. The [worker results](Local/pursuit-pairs-3/report.json) include no teacher calls or emergency overrides.

| Case | Previous timed fish | New pursuit fish | Timeouts, previous / new |
|---|---:|---:|---:|
| Moving center, six-second rotation | 0/4 | 2/4 | 3 / 0 |
| Moving center, varied periods | 0/4 | 3/4 | 1 / 0 |
| Fixed center | 3/4 | 3/4 | 0 / 0 |
| **All first touches on paint** | **3/12** | **8/12** | **4 / 0** |

One second ahead, the fish predicted the sphere's position along its moving axis with **5.5 cm mean absolute error**. Holding its current estimate still gave 39.6 cm. The 1,384 eligible observations are correlated frames from eight swims. The three moving misses were 28.64°, 37.87° and 25.88° from the mark center. The fixed miss was 27.22°. Reaching the right depth and choosing the exact spot to touch remain separate challenges.

| Local measurement | Previous timed fish | New pursuit fish |
|---|---:|---:|
| Control latency, 95th percentile | 32.18 ms | 27.56 ms |
| Actor latency, 95th percentile | 1.86 ms | 2.82 ms |
| Decisions exceeding 50 ms | 4 of 2,782 | 0 of 2,193 |
| Throughput including Unreal | 25.7 ticks/s | 27.4 ticks/s |

The actor takes about a millisecond longer at the 95th percentile. Overall time includes perception and depends on how often the detector must reacquire the outline. These are measurements of different live trajectories. The slowest new decision took 42.44 ms.

Replaying the camera frames and body readings reproduced the recorded inputs, forecasts and applied commands on all [2,193 pursuit decisions](Local/pursuit-pairs-3/pursuit_replay.json) and [2,782 previous decisions](Local/pursuit-pairs-3/timed_replay.json).

The panel used `--first 812031` with [the original timing model](python/runs/paint-speed-1/timing.pt), [stabilized timing](python/runs/intercept-clock-2/timing.pt) and [the longer-memory predictor](python/runs/pursuit-3/pursuit.pt). Re-scoring the worker logs reproduced all 24 outcomes. See the [training and replay commands](python/autonomous/EXPERIMENTS.md#learn-to-intercept-a-moving-sphere) and [tests](python/test_autonomous_pursuit.py). The checkpoints and logs are local artifacts excluded from Git.

## What runs on the fish

The [previous timed fish](PAINT_TIMING_RESULTS.md) could slow down to meet a rotating patch on a fixed sphere. A sphere moving across the tank can be far from its current position by the time the fish gets there. On a horizontal development case, the sphere was about 30° off center while the old turn head was asking for almost no turn.

The existing World encoder and recurrent actor are frozen. The actor still supplies its preferred speed to the timing network. The [new controller](python/autonomous/runtime.py) adds two learned operations.

1. [Pursuit.forecast](python/autonomous/pursuit.py) estimates the sphere center now and at six half-second intervals out to three seconds. It sees 6.4 seconds of positions and a flag for each usable measurement. The flag lets the fish distinguish losing the rim from seeing a motionless target. It processes horizontal and vertical movement together using the same weights.
2. [Pursuit.rates](python/autonomous/pursuit.py) chooses pitch and yaw rates from those predictions, separation, speed, sideways drift, heading and turn rate. If there is no usable outline in memory, the previous visual turn head can acquire the sphere again.

The [timing model](python/autonomous/timing.py) still chooses speed. It was retrained on partial views with a broader range of rotation speeds. The fish uses its inertial measurements to express the paint in the axes it started with. Its own turns can otherwise look like extra spin. The model receives no seed, true target path, period, launch time or teacher action. No search over routes or speeds runs during a swim.

Deterministic code still measures a visible outline and mark, corrects for perspective, estimates body motion, limits the motor requests and handles emergencies. This experiment assumes centered eyes, a known sphere radius, a level start at rest and motion across the tank at a fixed forward depth. It has not established performance on rings, reefs or targets moving toward or away from the fish. The normal launch path is unchanged.

## How the fish learned

The [training code](python/autonomous/train_pursuit.py) creates noisy, partially observed paths. It trains the forecast against future positions. It trains the turn network separately in a simplified simulation of the final three seconds, giving it imperfect forecasts. The main penalty is the sideways distance from the nose to the target center at the end. Gradients propagate through the intervening fin and hull movement so a late miss can change how the model turns earlier. Smaller penalties discourage losing sight of the sphere and abruptly reversing the fins.

The [steering run](python/runs/pursuit-2/report.json) used 660 batches of simulated approaches. The [final motion predictor](python/runs/pursuit-3/report.json) reused the exact same steering weights and trained for 3,000 batches. The [paint run](python/runs/intercept-clock-2/report.json) used 4,800 batches. These runs took 88, 20 and 73 seconds respectively on one CPU thread. The controller learns from synthetic experience. It does not update its weights during an Unreal trial.

## What changed during development

On the [initial eight moving targets](Local/intercept-dev-1/report.json), the timed fish hit one mark and timed out four times. Adding [learned steering](Local/intercept-dev-2/report.json) with the same timing weights produced five hits and no timeouts. [Broader timing training](Local/intercept-dev-3/report.json) produced six hits on those same cases.

A [separate comparison](Local/pursuit-pairs-1/pursuit.json) exposed weaker performance on unfamiliar cases. The first candidate hit only three of eight moving marks. After [compensating for camera turns](Local/pursuit-stable-1/pursuit.json), the total stayed at three and a horizontal swim timed out. [Retraining at 20 Hz](Local/pursuit-retune-1/pursuit.json) with the pilot's two stages of delay and correcting the apparent center of an off-axis sphere recovered that case. A different timeout showed the fish estimating 10 cm of remaining travel when the straight-line gap was still 36 cm. The final version measures progress along the initial forward axis. Swimming sideways no longer spends the same amount of estimated range as swimming directly forward.

These cases informed the design. They are excluded from the fresh comparison.

### How long can the fish lose sight of the sphere?

On the [next panel](Local/pursuit-pairs-2/pursuit.json), the calibrated fish with 3.2 seconds of memory regressed. It reached only five of eight moving targets and missed the paint on all eight. The previous timed fish hit one. Both hit all four fixed marks. The forecast could reverse direction after the outline had been missing for longer than the 0.63 seconds seen during training.

I extended the history to 6.4 seconds and trained the motion predictor through gaps up to 2.4 seconds. A [controlled check](python/autonomous/train_pursuit.py) used 1,024 synthetic paths with noisy positions. After a one-second gap, the mean error estimating the **current** position fell from 18.7 cm to 1.9 cm. With no gap it rose slightly from 0.73 cm to 0.83 cm.

In a [repeat of the same 12 swims](Local/pursuit-long-1/pursuit.json), the fish reached all eight moving targets and hit the paint on three. All three hits were on the earlier timeouts. Their first-contact errors were 8.86°, 18.14° and 23.70°. The four fixed hits held. I verified the same target settings, water, steering weights, speed model and recurrent student in both runs. These swims informed development and have no overlap with the final comparison.
