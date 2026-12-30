# Open-water interception pilot

The new controller reached 15 of 20 targets versus 10 of 20 for the current fish. It gained six cases and lost one accelerating sphere, passing at 61.8 cm. Keep the new network as a separate checkpoint pending physical-touch and reef trials.

| Target motion | Current | Joint forecast | Current mean closest | Joint mean closest |
| --- | ---: | ---: | ---: | ---: |
| Seeded 3D wander | 3/4 | 3/4 | 64.5 cm | 63.5 cm |
| Constant-speed vertical circle | 0/4 | 2/4 | 91.4 cm | 70.3 cm |
| Accelerating circle | 1/4 | 2/4 | 83.6 cm | 61.3 cm |
| Decelerating circle | 2/4 | 4/4 | 62.5 cm | 58.8 cm |
| Side-to-side triangular motion | 4/4 | 4/4 | 57.6 cm | 58.9 cm |
| **All** | **10/20** | **15/20** | **71.9 cm** | **62.6 cm** |

Torus results rose from 5/10 to 10/10. Sphere results stayed at 5/10. Both looping sphere cases still failed. Shape groups used different seeds, so these results cannot isolate the effect of geometry. The 60 cm stop rule censors closest approach. Unreal recorded two physical target impacts for the baseline and none for the new controller before termination. Neither fish contacted an obstacle.

The joint network intervened on 3,345 of 3,845 ticks. Glide was selected on three ticks versus six for the baseline. Controller p95 increased from 50.50 to 57.92 ms. There were 14 ticks above 80 ms for the new fish and 15 of 4,072 for the baseline. These are control times and exclude the subsequent Unreal step.

| Horizon | Target error | Constant velocity error | Fish path deviation | Valid forecasts |
| --- | ---: | ---: | ---: | ---: |
| 0.5 s | 0.21 m | 0.37 m | 0.13 m | 3,218 |
| 1.0 s | 0.27 m | 0.66 m | 0.38 m | 3,064 |
| 2.0 s | 0.42 m | 1.51 m | 1.02 m | 2,742 |
| 2.5 s | 0.47 m | 2.01 m | 1.37 m | 2,567 |

These are mean Euclidean distances on active joint-controller frames with enough follow-up. The constant-velocity comparison extrapolates the same track and is separate from the live baseline. Fish deviation compares the chosen hypothetical rollout with the trajectory actually swum after replanning. The planner passes the chosen time's target location to the steering controller, which may select a different heading or speed. The next test should measure first physical touch and how closely the fish follows its intended approach.

## What ran

The baseline is the combined predictive attention and shape-aware stereo fish at step 170536. Both arms use the same frozen weights, adaptive pilot, gliding, warped stereo eyes, learned gaze and short-range navigation model. Open water skips the opening waypoint and starts stereo pursuit immediately for both. The Unreal worker keeps the seabed, light, fog, motor lag, drag and weak current. It omits rocks and coral. Offline physics sweeps check that every nominal passage and straight path is clear.

The new network reads a one-second history of estimated positions and velocities plus track age, confidence, uncertainty and history length. A two-layer 64-unit MLP predicts ten target positions 250 ms apart. A second head estimates the chance that a proposed fish position is inside the 60 cm interception radius. Training combines regression on future positions and classification on recorded fish positions and sampled alternatives near the target. Ground truth comes from the separate Unreal log matched by action acknowledgement. No true position, path class or seed is an input to the network. The estimator shares the existing nominal 6.8 m target-plane prior. Generalization to arbitrary starting distances is untested.

The world model projects 50 fish paths over 50 time steps of 50 ms. Each of ten aim points is paired with cruise, a short slow approach, braking, reversal or passive glide. Fish motion uses the existing learned motor response and approximate drag and angular dynamics. The planner compares synchronized fish and target positions, penalizes delay and rewards likely interception. The selected time supplies a new aim point. The short-range controller still chooses actual steering and thrust, so the fish can deviate from the longer plan. A short or stale track falls back to the usual controller. The recurrent visual world model keeps its existing 24-step horizon. The 2.5-second trajectory calculation is an additional planning stage.

## Training and interpretation

The baseline gathered 20 gliding-enabled open-water swims. We trained just the new heads on 2,700 eligible observations from 15 swims. Five complete swims supplied 880 validation observations for epoch selection. Epoch 70 had the lowest mean position error. This is offline supervised learning from actual simulated swims, without live weight changes in the paired test.

The test used 20 different seeds, two shapes and five motion families, with two cases per shape per family. Controller order alternated within each family and reversed in the second block. Cases use Unreal's existing curriculum. The zigzag is a triangular lateral trajectory, so different seeds can repeat its geometry. Some other paths share parameters too. The small sample and repeated motion patterns limit generalization. Interception is entry within 60 cm of the target center. This does not measure physical touch, pulsation timing or coral avoidance.

## Reproduction

Run in PowerShell from D:\Colony with the recorded baseline and auxiliary models installed. Use fresh output names when rerunning. The experiment checks checkpoint hashes and excludes fitting and validation seeds from testing.

```powershell
.\build-school.ps1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/open-swims-1
.venv\Scripts\python -u python/train_joint_intercept.py Local/open-swims-1 python/runs/joint-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/open-test-1 --network python/runs/joint-1/latest.pt --first 896 --repeats 2
.venv\Scripts\python python/report_open_water.py Local/open-test-1
```

The local checkpoint lives at `python/runs/joint-1/latest.pt`. The report writes `paired.csv` and `results.json` under the test root. Each trace contains the chosen lead time, projected separation, contact score and fish and target trajectory samples.
