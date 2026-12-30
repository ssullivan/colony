# Full-resolution acquisition and learned target boundaries

This is an opt-in experiment. The comparison fish uses the existing 128-pixel RimNet, adaptive propulsion and capability planner (arm D), plus the existing stereo patch tracker for rotation (arm M). The experimental fish (V) uses the same navigation settings and actuator adaptation. It does not use the experimental arrival policy from [the previous study](ARRIVAL_RESULTS.md).

## What each eye sees

The GPU still warps a 1024 × 1024 render to 256 × 256 monochrome samples per eye. The controller uses the existing calibrated rectification. Full resolution here means all 256 × 256 samples of the rectified observation. There is no 1024-pixel CPU readback or new depth sensor.

* [Interceptor](python/interceptor.py) runs the frozen RimNet at 256 during initial acquisition and for small targets. A target diameter of at least 36 pixels switches the coarse pass to 128. At 26 pixels or smaller, or after three missed measurements, it returns to full resolution. Every fifth sustained search step probes the pooled scale for a large nearby target. The existing approach gate still controls when the interceptor accepts measurements.
* [BoundaryNet](python/boundary.py) reads the full 256 grid at both scales. Given a candidate center and radius, it samples 32 directions at 48 radii per eye. The 6,713-parameter network has three convolution layers with circular padding across directions. It uses luminance, local contrast, radial gradient, normalized radius and sample validity. Each direction predicts a distribution over 48 edge locations plus no edge. For a torus the label is the outer rim.
* A weighted circle fit needs at least 14 supported directions with angular coverage. It rejects inconsistent stereo radii, vertical offsets and disparities. Accepted pairs replace the apparent radii and move each center halfway to its fit. The refined measurements inform stereo range, motion, pulse timing and patch tracking. If the fit fails, the original coarse estimate remains available, including the geometric silhouette search for the rotating patch.
* [The replay](python/propulsion_view.py) draws the coarse proposal in gold and the learned outline in aqua on the raw warped eyes. Both curves are reprojected from the calibrated grid. A gold circle by itself means the bilateral fit was rejected. A fit can still fail the subsequent motion filter.

## Training

[The offline trainer](python/train_boundary.py) selects views where at least 8% of sampled background pixels have a horizontal or vertical brightness gradient above 6. The filter uses a band outside the target, or the image for negative examples. Projected centers and outer radii from worker logs provide approximate circular labels. They are not hand-drawn silhouettes. The trainer perturbs center, scale, brightness and contrast, and supervises clipped rays and negative examples as no edge. Worker labels are used offline for training and scoring only.

The initial fit used 2,107 textured eye views across 18 reef seeds. Training resumed from update 600 with the optimizer and sampler state, adding 415 eye views from two pulsating reef seeds for 2,522 training images. The trainer ran 300 additional updates and selected update 750 by lowest held-out cross entropy. The validation set contains just 63 images from two other seeds. The measurements below use 256 repeatable augmented draws from those images. Adjacent rays and frames are correlated.

| Checkpoint | Loss | Visible edge within two radial bins | Correct no-edge decision |
| --- | ---: | ---: | ---: |
| Update 600 | 1.306 | 61.2% | 94.6% |
| Update 750 | 1.274 | 57.5% | 96.2% |

Resuming improved rejection and reduced correct visible-edge predictions. The detector was frozen at update 750 before any navigation comparisons. The contour model is specialized for approximately round targets and can miss partial arcs or follow background edges.

## Comparison design

The pilot kept all world weights fixed and switched acquisition and refinement together. On 20 pairs in open water and on reefs, both versions succeeded 8 times, with two gains and two losses. The median first reliable lock moved from 2.48 to 1.00 s. Mean absolute range error fell from 18.85 to 16.85 cm and pulse radius error from 13.07 to 8.36 cm. Control p95 rose from 71.74 to 84.78 ms. Each arm had one swim with an obstacle collision. The pilot and final comparison use different seeds and should not be subtracted to estimate the contribution of world training.

[School training](python/school.py) resumed the same fish and optimizer with the boundary network embedded in the checkpoint. The schedule was 860 steps in the multi-opening pursuit curriculum, 430 for minimum-size touch and 430 for medium-size touch, each with a different random stream. The world model received 402, 187 and 187 updates respectively (43,971 to 44,747). Its weights changed. All stored boundary tensors matched the frozen detector. The three logs recorded 377, 208 and 146 full-resolution steps respectively. The trained world saw no dedicated rotating-mark curriculum. The contact decision network was held fixed.

The [paired trial runner](python/open_water.py) uses the updated world only for V via `--boundary-world`. It keeps the current fish's gaze, body, planner, course correction, motion memory and adaptive propulsion in both arms. It checks the source, calibration, body and detector and excludes new training seeds. The evaluation alternates order within each block. The [offline scorer](python/propulsion_report.py) checks motion, geometry, duration and actuator profiles in the worker logs. Each pair uses the same conditions. Open water and reef cases reuse target paths deliberately and are correlated.

* **Moving** uses 8 cases in open water and the same 8 with coral. Four spheres follow ordinary and fast loops, fast acceleration and fast deceleration. Two toruses loop and accelerate. A zigzag sphere and a rectangular-path torus encounter a change in water conditions. Success requires physical contact in 10.75 s.
* **Rotating** uses eight fixed-center spheres with a moving dark patch. It tests rotation in both directions around two axes, with periods of 3 or 6 s. The first physical impact must land within 25.71° of the patch normal in 16.75 s.
* **Pulsating** uses three pairs of stationary centers at varying radii. In each block, the first trial asks for contact at minimum radius (20 cm) and the second at medium (31.25 cm). Both directions count at medium size. Only the first physical touch counts, within 0.001 cm for rounding, by 10.75 s. The two reef blocks and one open-water block provide six cases.

Latency covers controller decisions through first contact or timeout, excluding subsequent swimming and the Unreal step. The 80 ms target is for p95. A lock requires three consecutive accepted observations with body-relative target vectors within 50 cm of the logged reference. Lock time is measured from the beginning of each swim through the third qualifying frame. Range and pulse radius errors are frame-weighted means of absolute errors on accepted measurements. The two fish can visit different viewpoints and accept different frames.

## Results after 1,720 navigation steps

| Objective | Current fish | Full acquisition, boundary and updated world | Gained / lost | Current p95 | New p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moving in open water | 3/8 | 6/8 | 3 / 0 | 67.59 ms | 79.54 ms |
| Moving among coral | 2/8 | 3/8 | 2 / 1 | 63.63 ms | 75.86 ms |
| All moving | 5/16 | 9/16 | 5 / 1 | 66.02 ms | 77.71 ms |
| Rotating mark | 1/8 | 0/8 | 0 / 1 | 67.95 ms | 77.43 ms |
| Exact pulse size | 0/6 | 0/6 | 0 / 0 | 54.47 ms | 69.15 ms |
| All tasks | 6/30 | 9/30 | 5 / 2 | 66.00 ms | 76.57 ms |

Physical contact of any kind rose from 17/30 to 22/30. Each controller hit coral in one swim through the first touch or deadline (two obstacle impacts for the current fish, one for V). No other swim had a later obstacle collision. This is too little evidence to conclude collision avoidance improved. The new controller met 80 ms at aggregate p95, with 3.29% of decisions over budget against 0.42% for the current fish. This is 4,371 decisions for V and 5,697 for the control. Early touches shorten the scored interval. The slower pilot and individual slow swims show limited timing headroom.

Both fish achieved a reliable lock in 29/30 swims. Median time among those locks fell from 2.35 to 0.15 s, the earliest possible three-frame lock. Across moving cases it fell from 2.40 to 1.13 s. The open-water moving median fell from 1.35 to 0.15 s while the reef moving median changed from 3.45 to 3.12 s. Overall range error fell from 20.18 to 17.40 cm, although it **increased** from 15.87 to 21.47 cm on moving reef cases. V used 2,658 full-resolution and 1,259 pooled detections and accepted a learned outline on 1,091 of its 2,356 accepted observations.

**Moving.** Sphere catches rose from 4/10 to 6/10. Torus catches rose from 1/6 to 3/6. V added the open-water fast loop, fast deceleration and zigzag spheres and the reef loop and acceleration toruses. It lost the decelerating sphere on the reef. Both missed the rectangular path in both settings. On the ordinary open-water sphere, first touch improved from 8.50 to 5.50 s. All four open-water loop and speed-change spheres were caught by V despite only 19 learned outlines in 341 observations.

**Rotating.** Each fish touched all eight spheres. Median first contact fell from 9.40 to 6.075 s. The closest new hit was 29.62° from the mark, outside the 25.71° limit. The current fish scored once at 22.40°. The mean angular distance across all impacts dropped from 117.5° to 103.3°, but accurate patch tracking degraded. The median error of reported patch directions rose from 20.41° (307 estimates) to 67.71° (216). On V, the 70 estimates with a learned fit had median error 28.20°, against 73.12° for 146 without a fit. Those subsets differ in viewing conditions. Faster approaches leave less time for the mark to come into view and for the tracker to infer the direction of rotation.

**Pulsating.** Physical touches rose from 4/6 to 5/6. Neither fish met either size objective. On the first reef minimum trial V touched at 20.096 cm, about 50 ms from minimum. The first impact is decisive even if the fish stays in contact. Mean absolute radius error fell from 9.60 to 8.08 cm overall and from 8.17 to 5.91 cm among coral. Mean absolute range error on pulses went the other way, from 22.91 to 25.52 cm.

## Same-frame checks

The [offline replay](python/boundary_replay.py) reproduced the live accept/reject decisions and accepted circle coordinates for 894 pre-contact stereo proposals, with a 0.001 pixel absolute tolerance and 1e-5 relative tolerance. The acquisition check samples every fifth eligible stereo pair across both fish to run the original frozen detector at both scales. Eligible targets have their full projected circle in both images, center distance of at least 1 m and at most 280 of 512 blocked samples. Localization requires each eye's top proposal to score at least 0.18 and have center error under 8 pixels. Small means mean diameter below 32 pixels on the 256 grid.

| Recorded frames | Localized at 128 | Localized at 256 | Small at 128 | Small at 256 |
| --- | ---: | ---: | ---: | ---: |
| Rotating, open water | 192/430 | 250/430 | 105/234 | 220/234 |
| Extra reef pulse block | 21/26 | 17/26 | 11/12 | 12/12 |

For the contour comparison, we use the same coarse proposals on V's eligible observations. Each method falls back to the coarse box on rejection. Errors below are medians of the larger of the two eye radius errors, relative to the projected training-label convention. The geometric fit here starts at the detector proposal. The live patch tracker normally initializes geometry from the 3D estimate.

| Frames | Coarse radius | Geometric refinement | Learned refinement | Within 3 px, coarse / geometric / learned |
| --- | ---: | ---: | ---: | ---: |
| 699 rotating | 3.34 px | 0.38 px | 2.66 px | 329 / 461 / 367 |
| 61 reef pulse | 2.41 px | 2.50 px | 0.27 px | 35 / 33 / 55 |

The learned detector accepted 55 of those 61 reef pulse pairs and all 55 fell within 3 pixels. The geometric refinement was more accurate on the spinning spheres. These are repeated frames from a small number of swims. The replay cannot tell us how changing just one component would affect a swim.

**Decision.** Keep the current controller as default. The new fish is promising for moving targets. The next paired test should hold the world model constant, vary the acquisition scale separately, and compare geometric and learned outlines on the same seeds. For rotating targets, test delaying the approach until the visible patch yields a stable rotation estimate. For pulse timing, check relative range and speed at the predicted contact window.

## Verification and local artifacts

All 360 Python tests passed, including 12 new checks in [test_boundary.py](python/test_boundary.py). The original detector, standalone world checkpoint and embedded boundary resume paths were exercised. The independent motor replay passed on all six blocks. The stereo viewer loaded both types of recorded trials, drew the learned outline and switched back to the trajectory view. No Unreal rebuild was required for these Python changes.

* Frozen detector and metadata — `python/runs/boundary-2/latest.pt` and `latest.json`
* Resumed world with the embedded detector — `python/runs/school-1798554763054310800/latest.pt`
* Pilot and final paired scores — `Local/boundary-pilot.json` and `Local/boundary-comparison.json`
* Recorded stereo and replay results — `Local/boundary-spin-2` and `Local/boundary-pulse-2`, including `boundary_replay.json` in each

## Reproduction

Run from `D:\Colony` in PowerShell with the existing Unreal school worker, recordings and parent checkpoints. The commands below reproduce the training, scoring, checks and viewer. Use new output paths when repeating it. For each school continuation, substitute the printed checkpoint path from the preceding stage. The underlying seeded tasks are matched between arms. Render noise, scheduling and latency can vary between runs.

~~~powershell
.venv\Scripts\python -u python/train_boundary.py python/runs/boundary-1/latest.pt python/runs/school-1798485901454086700/latest.pt python/runs/fovea-eval-1798465234451025000 python/runs/fovea-eval-1798469508457709500
.venv\Scripts\python -u python/train_boundary.py python/runs/boundary-2/latest.pt python/runs/school-1798485901454086700/latest.pt python/runs/fovea-eval-1798465234451025000 python/runs/fovea-eval-1798469508457709500 --steps 300 --resume python/runs/boundary-1/latest.pt --swims Local/arrival-reef-pulse-2
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-open-1 --network python/runs/joint-1/latest.pt --first 9203153 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-reef-1 --network python/runs/joint-1/latest.pt --first 9203153 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --coral
.venv\Scripts\python.exe python/arrival_report.py Local/boundary-pilot.json Local/boundary-open-1 Local/boundary-reef-1 > Local/boundary-pilot.log
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798485901454086700/latest.pt --boundary python/runs/boundary-2/latest.pt --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 860 --experiment-seed 960121 --objective pursuit
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798554457115057600/latest.pt --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 430 --experiment-seed 960122 --objective timed-touch --size minimum
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798554654121131600/latest.pt --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 430 --experiment-seed 960123 --objective timed-touch --size medium
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-open-2 --network python/runs/joint-1/latest.pt --first 9704561 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --boundary-world python/runs/school-1798554763054310800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-reef-2 --network python/runs/joint-1/latest.pt --first 9704561 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --coral --boundary-world python/runs/school-1798554763054310800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-spin-2 --network python/runs/joint-1/latest.pt --first 9708379 --physical --contact-network python/runs/physical-1/latest.pt --repeats 2 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --rotating --rotation-seconds 16.75 --boundary-world python/runs/school-1798554763054310800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/boundary-pulse-2 --network python/runs/joint-1/latest.pt --first 9713933 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --pulse-only --coral --boundary-world python/runs/school-1798554763054310800/latest.pt
.venv\Scripts\python.exe python/arrival_report.py Local/boundary-comparison.json Local/boundary-open-2 Local/boundary-reef-2 Local/boundary-spin-2 Local/boundary-pulse-2 > Local/boundary-comparison.log
.venv\Scripts\python.exe python/boundary_replay.py python/runs/boundary-2/latest.pt Local/boundary-spin-2 Local/boundary-pulse-2 --source python/runs/school-1798485901454086700/latest.pt
foreach ($tag in 'open-1','reef-1','open-2','reef-2','spin-2','pulse-2') {
    .venv\Scripts\python.exe python/audit_propulsion.py "Local/boundary-$tag" python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
}
.\watch-propulsion.cmd Local\boundary-spin-2 --replay
.\watch-propulsion.cmd Local\boundary-pulse-2 --replay
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~

The local checkpoints, raw eyes, worker logs, experiment manifests, per-swim traces, and JSON results are in the run directories above. They are excluded from Git.
