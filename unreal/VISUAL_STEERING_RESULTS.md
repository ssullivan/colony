# Visual steering pilot

**The independent student reached six of eight fresh targets and hit the painted area once.** The previous student timed out on all eight. The new head helps the fish reach the target. Five off-mark contacts and two timeouts leave the main task unsolved. Keep the original planner as the default.

## What changed

On an earlier failed swim the target appeared below the center of the image, but the student pitched up. The target reached the edge of the frame within 1.5 seconds. Predicting an absolute turn rate had reduced circling without correcting this initial mistake.

[Visual steering](python/autonomous/steering.py) learns pitch and yaw from the existing rim detector. It uses the current stereo pair, measured eye pose, apparent radius and detection confidence. It has no programmed pursuit, target extrapolation or route preview. The [camera conversion](python/autonomous/sight.py) and symmetry between opposite turns are built in. The turn response is learned. The detector measures the object's outline and supplies no explicit location of the paint.

The [independent swimmer](python/autonomous/runtime.py) still uses the frozen World and recurrent actor for speed and glide. The motor controller, physical limits and emergency retreat remain in place. The student sees its actual applied movement at the next tick. The value head was trained with an earlier policy, so its probability is unsuitable for deciding whether to launch.

## Training and evaluation

The [training run](python/runs/visual-turn-1/report.json) used the original teacher training split and chose epoch 300 on development data. The first second of each swim received half of the training weight because it contains most examples of acquiring a target. There is no time-dependent steering rule in deployment. On the development split, mean absolute turn error fell from 0.0850 to 0.0526 rad/s in the first second and from 0.0817 to 0.0668 rad/s overall.

First, we repeated the [four fixed-center cases](Local/visual-fixed-1/comparison.json) used in the earlier pilot. The new student reached all four targets, the old student timed out four times and the teacher hit two marks. The new student missed all four marks. These are familiar cases and are excluded from the fresh results below.

The [fresh comparison](Local/visual-novel-1/comparison.json) used generator seed 982431 and eight distinct scenario families. The families were disjoint from the original cache, its excluded blocks, the correction swims and the detector and hybrid training blocks. Both students swam the same cases in alternating order. No teacher ran on this panel. The two students had zero emergency overrides.

| Fresh cases | Previous student | Visual student | Painted contacts |
|---|---:|---:|---:|
| Fixed spheres | 0/4 reached | 4/4 reached | 1/4 |
| Moving spheres | 0/2 reached | 1/2 reached | 0/2 |
| Moving rings | 0/2 reached | 1/2 reached | 0/2 |
| **Total** | **0/8 reached** | **6/8 reached** | **1/8** |

Only the first physical touch within 25.71° of the painted center earns a reward. At 16.75 seconds the swim times out. The paired difference in painted success was +12.5 percentage points with a 95% block bootstrap interval from 0 to +37.5 points. The sample is too small to claim a reliable improvement in painted success.

| Seed | Target | First contact | Error from paint center |
|---|---|---:|---:|
| 1904949647 | Fixed sphere | 5.20 s | 136.46° |
| 1995411740 | Horizontal sphere | Timeout | — |
| 500628725 | Fixed sphere | 5.15 s | 162.62° |
| 181790862 | Vertical sphere | 5.20 s | 60.76° |
| [1526544599](Local/visual-novel-1/1526544599-visual.npy) | Fixed sphere | **5.00 s** | **5.17°** |
| [1731908769](Local/visual-novel-1/1731908769-visual.npy) | Horizontal ring | 5.05 s | 26.75° |
| 266834958 | Fixed sphere | 5.65 s | 42.40° |
| 1084835707 | Vertical ring | Timeout | — |

Every contact occurred between 5.00 and 5.65 seconds. The first painted hit alone does not show that the fish timed its arrival to the rotation. The [follow-up timing experiment](PAINT_TIMING_RESULTS.md) varies the initial paint angle while holding the target path and water fixed and measures how much the student changes its arrival time.

## Speed and reproducibility

On the [fresh panel](Local/visual-novel-1/report.json), the extra visual processing raised p95 control time from 14.51 to **41.47 ms**. The actor and memory took 1.54 ms p95. Including the worker response, throughput fell from 33.0 to **19.7 ticks/s**, slightly below the 20 ticks/s needed for real time. Two of 1,295 visual decisions exceeded 85 ms. The worst took 109.51 ms. Treat timings as local pilot measurements. Other checks ran during part of the collection.

In a [separate paired speed check](Local/visual-folded-1/comparison.json), combining each convolution with its fixed normalization reduced p95 control time from 33.54 to **30.84 ms**. Both versions reached all four fixed targets and missed the paint. On seed 1931978015 the optimized version touched at tick 101 instead of 122 and missed by 121.49° instead of 57.48°. The faster path remains an opt-in comparison because numerical differences can change the trajectory.

Re-scoring the worker logs reproduced all 32 recorded outcomes across the three panels. Recorded inputs and motor decisions replayed exactly for [445 fixed ticks](Local/visual-fixed-1/visual_replay.json), [1,295 fresh ticks](Local/visual-novel-1/visual_replay.json) and [423 optimized ticks](Local/visual-folded-1/folded_replay.json) with each original configuration.

See the [training and replay commands](python/autonomous/EXPERIMENTS.md#learn-to-turn-toward-a-visible-target) and [visual tests](python/test_visual_steering.py). The [trained head](python/runs/visual-turn-1/steering.pt), recordings and reports are local artifacts excluded from Git.
