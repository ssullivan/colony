# Eight-way visual route selection

The directional fish chose the designated opening on all 16 held-out swims across eight reefs. It reached seven of eight spheres and five of eight alternative targets. The original fish timed out on every swim. Neither fish registered an obstacle impact. This is a navigation improvement on these forced passages. Equal zero impact counts provide no evidence of a lower collision rate.

On all 16 candidate swims the estimated forward position exceeded 4.3 m, past the nominal far edge of the ridge. None of the 16 original swims crossed that estimated threshold. This measure uses odometry and can drift. It is not ground truth.

The new controller met the 80 ms p95 processing target in both tests but had little headroom. The tracker had at least one qualifying sighting in only four sphere swims and three shape swims. The scoring rule requires an eligible frame and a live estimate within eight degrees. The nominal target plane and center fallback can yield arrivals without reliable visual tracking. Test a wider range of goal trajectories after the opening before treating these results as evidence of general target recognition. Prioritize variable gate range, routes with multiple choices, and recovery after losing the target.

## What the fish learned

The selector scores eight sectors of the initial 256-square warped stereo observation. A convolutional network shares its weights across rotations and resampled diagonal corners. A softmax selects up, down, left, right, up-left, up-right, down-left or down-right. The selector sees no seed, collision mask, goal pose or simulator distance. The choice is held for the swim. It cannot yet choose a second opening or change its mind about the first one.

The steering layer converts the choice to a reference using the estimated position, orientation and gyroscope. It combines pitch and yaw on diagonal routes, damps angular rates, and replans every tick. The nominal opening range of 3.6 m and target plane at 6.8 m are engineering priors for this course. The eight nominal offsets and the transition at 3.35 m of estimated progress are fixed. The actual opening positions are randomized. After entering the opening, fresh confirmed or observed pixels update a smoothed goal estimate. The existing world model still scores motion, the pilot adapts the motor response, and the escape controller retains priority.

The old fish still chooses between its two climb schedules. The route checkpoint is opt-in. Four-way reefs remain available via --directional-reefs. The new --eight-routes option enables the Unreal directional worker and the expanded set of openings. The form of the goal is controlled independently from the route policy. The live viewer shows the chosen route on the candidate swims.

## Training and verification

- The four-direction pass used 80 training and 16 validation reefs. A four-swim development run cleared the approaches without contact but missed the moving target in every case. Goal-bearing feedback was added to the exit controller after this pilot.
- The eight-way stage warm-started the shared sector network from that checkpoint. All 64 new layouts passed Unreal sphere sweeps. Only the designated path was clear among the eight candidate paths and the straight line was blocked. The aperture dimensions and diagonal offsets require motion on both axes. The label checker validates each seed against those tests before fitting.
- The continuation used 48 new training views and 16 new validation views. Validation cross-entropy selected update 50 out of 300. All 16 validation views were classified correctly. These are simulated reset views from a single layout family.
- The navigation continuation used the selected frozen network and resumed the school checkpoint at 162,256 transitions and 40,111 updates. It ended at 164,056 transitions and 40,983 updates. Training ran one swimmer with its normal exploration, gaze and adaptation. The regular school training signal still counts any physical hit, including goal contact. The benchmark separately identifies obstacle impacts from the Unreal event log.
- The comparison covers the combined route, exit control and navigation training changes. It does not isolate each component. Both arms use the original current tracker. The generic tracker manifest also fingerprints the available temporal weights, which neither arm uses.

## Measurements

The two frozen fish alternate order on each held-out seed. Every direction has one reef, and the same reefs are reused for the shape trial. Neither the selector nor the school continuation was trained on evaluation seeds. Each reef has one forced passage. One run per direction cannot establish generalization to arbitrary layouts.

The first trial uses moving spheres. The second uses the existing beacon renderer with two ovals, three-, four- and five-lobed shapes, a rounded square, a diamond and a ring. Each has the same vertical stripe pattern. These are visual appearance tests with the original spherical contact proxy and the same 60 cm center-distance arrival rule. The visibility probes also use a disk approximation. Since each form appears on one reef, differences between individual forms are confounded with route and seed. The aggregate comparison is paired with the sphere trial.

An obstacle-free arrival requires reaching the goal before timeout without an obstacle impact. Goal touches are reported separately. The scorer reconciles all events with each tick's contact counter, verifies every route mask and checks that both arms received the specified target code. Timing uses observation-to-action processing, with an 80 ms p95 budget. Latency in the Unreal exchange is excluded. The paired intervals resample the eight per-reef differences in clean arrivals 20,000 times. They are descriptive for a small pilot.

## Paired navigation results

| Measurement | Current sphere | New sphere | Current shapes | New shapes |
|---|---:|---:|---:|---:|
| Arrivals | 0 | 7 | 0 | 5 |
| Clean arrivals | 0 | 7 | 0 | 5 |
| Swims with obstacle impacts | 0 | 0 | 0 | 0 |
| Obstacle impacts | 0 | 0 | 0 | 0 |
| Goal touches | 0 | 3 | 0 | 2 |
| Ticks | 1720 | 1048 | 1720 | 1291 |
| Opening choice correct | n/a | 8 | n/a | 8 |
| Median successful arrival in simulated seconds | n/a | 5.85 | n/a | 5.85 |
| Control median / p95 in ms | 46.2 / 81.5 | 44.8 / 79.4 | 43.3 / 76.7 | 44.6 / 78.7 |
| Over 80 ms | 5.8% | 5.0% | 3.7% | 4.1% |
| Live sighting within 8 degrees on at least one eligible frame | 1 | 4 | 0 | 3 |

Sphere clean arrivals gave 7 wins, 0 losses and 1 tied reefs for the new fish. Paired bootstrap 95% interval for the improvement was 62.5 to 100.0 percentage points.

Shape clean arrivals gave 5 wins, 0 losses and 3 tied reefs for the new fish. Paired bootstrap 95% interval for the improvement was 25.0 to 87.5 percentage points.

## Results by approach

| Opening | Seed | Other target | Current sphere | New sphere | Current other | New other |
|---|---:|---|---|---|---|---|
| Up | 1356000000 | Upright oval | Timeout | 5.60 s | Timeout | 5.85 s |
| Up-right | 1356075653 | Horizontal oval | Timeout | 6.35 s | Timeout | Timeout |
| Left | 1356151306 | Three lobes | Timeout | 6.35 s | Timeout | 7.75 s |
| Down-right | 1356226959 | Four lobes | Timeout | 5.55 s | Timeout | 5.45 s |
| Up-left | 1356302612 | Five lobes | Timeout | 5.75 s | Timeout | 5.85 s |
| Down | 1356378265 | Rounded square | Timeout | 5.85 s | Timeout | Timeout |
| Down-left | 1356453918 | Diamond | Timeout | Timeout | Timeout | 7.40 s |
| Right | 1356529571 | Ring | Timeout | 6.20 s | Timeout | Timeout |

## Reproduction

Use the project root on D. Replace generated folder names with the directories printed by your runs. Use fresh output directories for each selector fit. The moving sphere benchmark must finish before starting the second command on the same slot.

```powershell
.\build-school.ps1
.venv\Scripts\python.exe python/directional_reefs.py --first 1248000000 --count 32
.venv\Scripts\python.exe python/directional_reefs.py --first 1284000000 --count 64
.venv\Scripts\python.exe -u python/directional_policy.py python/runs/route-net-1 python/runs/directions-1798464187768823700 python/runs/directions-1798464377467155900
.venv\Scripts\python.exe python/directional_reefs.py --eight-routes --first 1320000000 --count 64
.venv\Scripts\python.exe -u python/directional_policy.py python/runs/route-net-8 python/runs/directions-1798464647647189400 --eight-routes --resume python/runs/route-net-1/best.pt
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798433936357327900/latest.pt --eight-routes --route-weights python/runs/route-net-8/best.pt --tracker current --fish 1 --first-slot 7 --headless --frames 1800 --experiment-seed 1783
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798464828498978300/latest.pt --against python/runs/school-1798433936357327900/latest.pt --tracker current --eight-routes --compare-routes --first 1356000000 --count 8 --slot 8 --watch-tracker
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798464828498978300/latest.pt --against python/runs/school-1798433936357327900/latest.pt --tracker current --eight-routes --compare-routes --first 1356000000 --count 8 --slot 8 --watch-tracker --route-shapes
.venv\Scripts\python.exe python/score_tracker.py python/runs/fovea-eval-1798465234451025000
.venv\Scripts\python.exe python/score_tracker.py python/runs/fovea-eval-1798465503148136500
```

For live viewing run `.venv\Scripts\python.exe python/tracker_view.py 8` in a second terminal during evaluation.

Local outputs

- Selector weights in `python/runs/route-net-8/best.pt`
- Resumed navigation checkpoint in `python/runs/school-1798464828498978300/latest.pt`. Keep the selector checkpoint with it.
- Sphere logs, stereo frames, trial manifest and score.json in `python/runs/fovea-eval-1798465234451025000`
- Alternate target logs, stereo frames, trial manifest and score.json in `python/runs/fovea-eval-1798465503148136500`
- Opening examples in `python/runs/directions-1798464647647189400/routes.png` and alternate target examples in `python/runs/fovea-eval-1798465503148136500/moving-targets.png`
