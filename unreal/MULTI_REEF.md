# Multi-opening reefs and moving goals

Use the school build in D:\Colony. The stock reef, eight single-opening routes, tracker and existing checkpoints remain available. All positions below are in the initial body frame.

## Task

* `-DirectionalReefs -EightRoutes -MultiReef` places one ridge 2.75â€“4.75 m ahead with two or three openings. Each ridge uses either axial or diagonal openings to keep a solid rib between passages. The openings share a distance within one reef. The generator varies aperture width from 1.14 to 1.36 m. The worker sweeps an 18 cm sphere through each candidate route and tests the blocked straight route.
* Code 0 is the sphere. Code 193 is a two-tone torus with a mesh collider and a 23.8 cm inner radius at 0.85 scale. Codes 1â€“192 retain their existing collision proxy. Moving-target arrival uses the same 60 cm center threshold for both shapes. Threading the torus is a separate task. Visibility estimates still use the disk approximation and can overstate torus coverage.
* Default wandering motion blends independent seeded 3D control points spaced 1.35 s apart using a cubic B-spline. Target coordinates and route sweeps are used only by the simulator, offline training labels and scoring. The policy receives camera images and the usual body sensors.
* Structured paths share a starting position 7 m ahead and 95 cm up. The seed mirrors horizontal motion. Zigzags alternate horizontal direction every 2.5 s while rising or diving. Rectangles are 2.4 by 1.9 m with sharp corners. A 95 cm radius circle and the rectangle take 7.5 s per lap at constant speed. The accelerated and decelerated circle profiles vary tangential speed linearly from 25% to 175% of the loop speed or vice versa over 10.75 s. Both integrate to the same distance as the constant-speed loop over a full trial. An earlier catch ends the swim.

## Controller

The shared eight-sector network starts from the previous route checkpoint. Binary cross entropy rewards all open sectors independently. At reset the most confident direction is selected once. Stereo matches on a grid of rectified eye samples provide a median front surface distance. The training split supplies a constant offset for the sensor and ridge geometry. With fewer than eight matches the controller uses the previous 3.6 m estimate. Once near the ridge the controller projects recent target bearings to a nominal 6.8 m plane, smooths lateral and vertical velocity and leads for up to 300 ms. It cannot see the future path or reconsider the opening during a swim.

## Reproduction in PowerShell

Run from the repo root. Replace generated run folders with the directories printed on your machine. Use an unused route output directory.

```powershell
.\build-school.ps1
.venv\Scripts\python.exe -u python/directional_reefs.py --multi-reef --first 1420000000 --count 64
.venv\Scripts\python.exe -u python/train_multi.py python/runs/directions-1798466040462668500 python/runs/route-net-8/best.pt python/runs/multi-route-1
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798464828498978300/latest.pt --multi-reef --route-weights python/runs/multi-route-1/best.pt --tracker current --fish 1 --first-slot 7 --headless --frames 1200 --experiment-seed 2134
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798466193983117700/latest.pt --against python/runs/school-1798464828498978300/latest.pt --tracker current --multi-reef --compare-routes --targets mixed --first 1494000000 --count 8 --slot 8 --watch-tracker
.venv\Scripts\python.exe python/score_tracker.py python/runs/fovea-eval-1798466437320453700
foreach ($mode in 'zigzag','loop','accelerate','decelerate','rectangle','fixed','pulse','medium','mediumslow') {
    .venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798466193983117700/latest.pt --against python/runs/school-1798464828498978300/latest.pt --tracker current --multi-reef --compare-routes --targets mixed --first 1494000000 --count 8 --slot 8 --watch-tracker --target-path $mode
    # After worker shutdown run score_tracker.py with the printed evaluation directory.
}
```

The separate read-only viewer runs with `.venv\Scripts\python.exe python/tracker_view.py 8`. Its hit count includes goal contacts. The offline scorer separates obstacle and goal impacts, verifies matching target motion during shared ticks and counts ridge passage at 40 cm beyond the ridge center. Report p95 from control_ms, measured from observation processing through action issue. cycle_ms also includes simulator exchange. The speed tests reuse the same eight reefs and target assignments. A repeated layout is not an independent new reef.

## Stationary first-touch tasks

Add `--target-path fixed`, `pulse`, `medium` or `mediumslow` to the paired evaluation command. These runs ignore the proximity termination and use 215 actions per swim. Raw arrival is null until the offline scorer matches the first Unreal swimmer collision callback for the goal to a recorded action. The radius is measured on the actor at contact, before the 200 ms impact debounce. A sustained contact cannot convert a mistimed first touch into success. Obstacle contact totals cover the full 215 actions, including after the first touch.

The center stays 7 m ahead at a seeded lateral offset of ±80 cm and vertical offset of ±55 cm. The fixed control accepts a first touch at its constant radius of 31.25 cm. The pulsating radius in cm is `31.25 + 11.25 sin(2πt / period)`. The first pulse test requires a 20 cm radius. Both subsequent tests require 31.25 cm on either expansion or contraction. The minimum and first medium trials share the 2.4 s profile. The last medium trial uses 3.2 s. The scorer allows 0.001 cm of numeric roundoff and separately counts misses within 50 ms of a valid phase. The fish has no phase signal or instruction input, and its existing objective was trained for proximity. These are transfer tests of spontaneous timing. The paired repeats cannot show learned synchronization.

## Prediction replay

`python/replay_motion.py` reconstructs orientation from the recorded right axis and eye mount. After the ridge handoff it replays the existing target-bearing projection using observed or confirmed pixels and a nominal 6.8 m plane. At updates with a recorded future frame, it compares the deployed 300 ms lead with a causal mixture of stationary, constant velocity, accelerating and turning forecasts. Each hypothesis is weighted by its past observation errors. Unreal positions are read only for scoring. The metric is transverse Euclidean error in the starting frame, averaged within each swim then across swims with usable updates. It excludes swims without usable estimates and frames past the end of the recording. Varying target depth, recognition errors and odometry drift all contribute. This is an offline forecast diagnostic. The deployed controller stays unchanged.

## 2026-12-28 paired pilot

Each row uses eight paired reefs. Success and control p95 are given in previous / new order. Both fish cleared every ridge and recorded zero obstacle hits.

| Mode | Success | p95 ms | Evaluation under python/runs |
|---|---|---|---|
| wander | 3 / 5 | 69.1 / 68.5 | fovea-eval-1798466437320453700 |
| zigzag | 5 / 7 | 68.4 / 68.9 | fovea-eval-1798466699925441300 |
| loop | 2 / 5 | 68.8 / 66.8 | fovea-eval-1798466924139080800 |
| accelerate | 1 / 5 | 72.1 / 69.1 | fovea-eval-1798467176179059700 |
| decelerate | 1 / 3 | 68.2 / 68.2 | fovea-eval-1798467465601114300 |
| rectangle | 3 / 2 | 70.3 / 69.9 | fovea-eval-1798467734461025400 |
| fixed | 4 / 4 | 75.4 / 73.2 | fovea-eval-1798468013414737700 |
| pulse | 0 / 0 | 85.9 / 81.5 | fovea-eval-1798468319251246900 |
| medium | 0 / 0 | 85.3 / 84.4 | fovea-eval-1798468642073891100 |
| mediumslow | 1 / 0 | 85.8 / 88.6 | fovea-eval-1798468981874813500 |

The selector chose a valid opening on 16/16 validation layouts and identified the complete set on 14/16. Stereo range MAE was 3.45 cm on validation and 1.8 cm on the eight wandering reefs. The previous fixed estimate averaged 43.7 cm error there. The route selector, range calibration, lead and world model changed together. This pilot cannot isolate their individual effects.

```powershell
.venv\Scripts\python.exe python/motion_report.py Local/multi-report.html python/runs/fovea-eval-1798466437320453700 python/runs/fovea-eval-1798466699925441300 python/runs/fovea-eval-1798466924139080800 python/runs/fovea-eval-1798467176179059700 python/runs/fovea-eval-1798467465601114300 python/runs/fovea-eval-1798467734461025400 python/runs/fovea-eval-1798468013414737700 python/runs/fovea-eval-1798468319251246900 python/runs/fovea-eval-1798468642073891100 python/runs/fovea-eval-1798468981874813500
.venv\Scripts\python.exe python/replay_motion.py python/runs/fovea-eval-1798466437320453700 python/runs/fovea-eval-1798466699925441300 python/runs/fovea-eval-1798466924139080800 python/runs/fovea-eval-1798467176179059700 python/runs/fovea-eval-1798467465601114300 python/runs/fovea-eval-1798467734461025400
```
