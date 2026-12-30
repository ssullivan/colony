# Native stereo and recognition pilot

The experiment is opt-in. Start with the matched-budget 1024 source checkpoint from [the retinal study](RETINA.md). Use `--native-retina` to enable direct stereo and recognition and `--no-native-retina` to restore rectified perception. The school checkpoint persists the selection. A missing flag in an older checkpoint means rectified perception. The calibrated direct path requires parallel warped cameras and the odometry/interception stack.

## Sensor and geometry

The simulator renders synchronized 1024² left and right exposures, applies the blue-green GPU warp and supplies two 256² G8 images. Neither the shape nor the shared memory interface changed. The 60 Hz physics tick produces one observation per three ticks (20 Hz simulated). The trials use a single instantaneous exposure per eye with no rolling-shutter model. Physical 60 Hz sensor delivery, lens calibration, a 10-bit transport and hardware synchronization remain untested. There is no rounding of an existing 8-bit signal into nominal 10-bit data.

The sparse matcher uses the existing calibrated attention sites. For each site it samples 25 locations in the left retina, turns each into a camera ray and projects the hypothesized 3D patch through the gaze-rotated stereo baseline into the other retina. The 43 hypotheses are separated by half a unit of focal length times baseline divided by forward depth, not half a retinal pixel. An inverse scale table maps all those warped paths. Fit the cost minimum to subpixel precision, rejecting weak texture, ambiguous matches, image boundaries and unsupported endpoint minima. Return rays, metric distances and pinhole site coordinates to the existing map. Use the original calibrated image only for attention site selection and temporal Lucas-Kanade correction. The learned landmark descriptor samples both keyframes directly from the native eyes.

The far sphere detector searches a two-level retinal pyramid. The near detector runs five native scales and converts its candidate centers and local diameters to calibrated bearings and equivalent radii. Template matching samples the native image along projected disk rays. The frozen reef classifier takes 64² samples directly from the native left eye for each stereo proposal. Classifier boxes remain in calibrated coordinates. The model still carries the original sphere-size prior for near range estimation. It receives no cue about which target size or task was selected. This can bias range estimates for the smaller sphere.

The navigation model and its existing online updates resume training. Detector kernels, reef classifier and descriptor weights are frozen. The original gaze model, motion stabilization and route history retain their rectified inputs. The native world encoder still uses the matched 12,040-sample retina. All visibility and collision attribution uses offline logs.

## Reproduction

From D:\Colony in PowerShell, after installing the original project dependencies and retaining the earlier local checkpoints, run the following. Close other workers in slots 7 and 8 first. The three tasks rotate with seed modulo three. The small sphere is 46 cm in diameter, the forked gate has roughly 80 cm clearance, and a thin branching fan crosses the sightline of the standard 85 cm sphere. Arrival retains the previous 60 cm center-distance rule, so a small-sphere arrival need not physically touch the goal. Ordinary reefs are unchanged without `-RetinaChallenges`.

```powershell
.\build.cmd
.\build-school.ps1
$py = '.venv\Scripts\python.exe'
$base = 'python/runs/school-1798434001937451600/latest.pt'
$warp = 'python/runs/school-1798433936357327900/latest.pt'
& $py -u python/eval_fovea.py $base --learned-only --swim-crossing --challenges --first 73050000 --count 6 --slot 8 *> Local/ch-fovea.log
& $py -u python/eval_fovea.py $warp --learned-only --swim-crossing --challenges --first 73050000 --count 6 --slot 8 *> Local/ch-warp.log
& $py -u python/school.py --resume $warp --native-retina --challenges --swim-crossing --fish 1 --first-slot 7 --headless --frames 780 --experiment-seed 915 --probe-count 6 --probe-first 73050000 *> Local/ch-native.log
& $py python/score_challenges.py Local/ch-fovea.log Local/ch-warp.log Local/ch-native.log
$recording = (Get-Content Local/ch-warp.log -First 1).Split(' ')[0]
& $py python/native_replay.py $recording
& $py python/native_preview.py $recording Local/ch-eyes.png
& $py python/native_bench.py Local/eye-motion/1024
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS=1
& $py -m unittest discover -s python -p "test_*.py"
```

Use the optical capture commands in RETINA.md to generate the two chart directories. Native replay holds input frames, measured gaze and proprioception fixed, with a common sparse site layout. This separates perception from changes in route, gaze and navigation training. Its counterfactual sightings need not match the actual controller's active sampling.

## Optical and replay findings

The 2 m outer checkerboard yielded 227/402 accepted sites for rectified stereo and 246/402 for native. Median absolute forward-depth error on the 144 common sites fell from 5.69 cm to 3.75 cm. On each method's own accepted set it fell from 4.50 to 4.40 cm. Errors above 20 cm dropped from 27 to 20. The initial 49-site timing under load was 6.08 vs 9.61 ms. These results apply to this chart and sparse matcher only.

On exactly the same six warped swims, after tick 40, visible-frame sphere confirmations within 8° were 279/430 (64.9%) for rectified and 208/430 (48.4%) for native. Small-target confirmations increased from 52 to 63, partial occlusion fell from 144 to 85 and gate cases fell from 83 to 60. Wrong confirmations increased from 51 to 61. The replay evaluates sphere identity. It does not measure semantic accuracy of the reef classifier because the live proposals lack independent class labels.

## Closed-loop results

Both UE projects built and 164 tests passed, including a synthetic stereo plane with rotated gaze. Navigation resumed from school-1798433936357327900 for 780 transitions and 362 updates. The output is python/runs/school-1798434436253985200/latest.pt. Checkpoint inspection found 43 changed world-model tensors and identical reef classifier tensors. Four completed training episodes reached the goal without contact. A fifth was unfinished when the step budget expired. Training episodes and held-out swims are separate.

| Fish | Small | Gap | Partial | Obstacle contacts | Visible-frame recall | Wrong confirmation frames |
|---|---:|---:|---:|---:|---:|---:|
| Original foveated | 1/2 | 1/2 | 2/2 | 1 | 72.9% | 5 |
| Previous 1024 rectified | 1/2 | 1/2 | 2/2 | 1 | 64.9% | 51 |
| Native 1024 after training | 1/2 | 1/2 | 2/2 | 1 | 38.2% | 153 |

The original two fish hit a gate obstacle on 73201306. The native fish avoided contact but timed out there and hit an obstacle on small-sphere seed 73050000. The other two native physics touches were the goal. Scores count arrival, not verified transit through the center of the opening. The two partial trials had 37 and 40 frames with some disk rays blocked in the native run. Blocking is scored independently of gaze. Recall uses only visible, mostly unobstructed frames after tick 40 with the center in view, and an 8° angular tolerance. Wrong confirmations include off-bearing reports and sightings during complete occlusion. Different trajectories can change the denominator. Two reefs per task are insufficient to infer generalization.

Native median control times ranged from 46.9 to 50.8 ms across the six swims. Per-swim p95 ranged from 86.8 to 93.1 ms. The prior warped benchmark overlapped training, so timings between arms cannot establish a speed gain. See Local/ch-results.json and the replay in python/runs/fovea-eval-1798434410544879000/native-replay.json. The image Local/ch-eyes.png uses actual paired frames from this recording with a 49-site native stereo overlay.

Keep the default unchanged. Test native stereo paired with the existing recognition path before changing navigation defaults. The detector kernels were trained on rectilinear appearances. Mapping a detection back to a bearing does not correct the way the target appears to those kernels. Future recognition training should include the same object across retinal eccentricities, occlusion fractions and sizes, with coral-only negatives.
