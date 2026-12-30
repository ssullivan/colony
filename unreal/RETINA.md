# Stereo retinal experiments

Use the project root on D. The standard camera and original `python/retina.py` are unchanged. These modes are startup options. Each run keeps its projection constant to preserve temporal history. `run.cmd` starts the simulator, `train.cmd --vision-mode ...` selects the school trainer, and an invocation without that option still uses the original trainer. The new school switches also work directly with `python/school.py`. The visible simulator displays sensor outputs. Neural compression occurs in Python.

| Mode | Eye texture | Neural preprocessing by default | Override |
|---|---:|---|---|
| uniform | 256 | 32×32 pooled control | foveated or matched |
| foveated | 256 | Original 12,040 means | uniform or matched |
| warped | 1024 | 32×32 pooled control on the warped image | foveated or matched |

Choose 256, 512, 1024 or 2048 for warped sources. Only select the legacy foveated pack on warped images deliberately. It pools the already compressed periphery again. The matched layout distributes 662 tiles of 4×4 and 362 tiles of 2×2 over the same 32×32 tile lattice. Every input pixel contributes. It reuses two existing detail projections and the convolutional combiner. Stored network size is unchanged, but the 8×8 projection is inactive in matched mode and all detail projections are inactive in uniform mode. Equal sample counts do not imply identical computation.

## Implementation and calibration

* `Colony.uproject` loads the game module at PostConfigInit so `Colony.cpp` can register the shader directory. `LabMode` renders two final-color BGRA8 eyes at the requested resolution. The 85° horizontal field, 6 cm baseline, mount, eye actuator and exposure remain the same. No independent retinal offset.
* `WarpedEye.cpp` registers both existing GPU textures with the render graph. One dispatch produces 32,768 uints with four G8 samples per word. A reused readback buffer waits once per stereo pair to preserve the lockstep action/observation contract. Only explicit `-RetinaSnapshot=<directory>` reads full source images, once. A snapshot is a pair of bare BGRA8 files. The school uses D3D12 on Windows.
* `Shaders/Retina.usf` and `python/projection.py` work in pixel-edge UV. Pixel index i has center (i+0.5)/256. For v = 2uv−1 and r = max(abs(v.x),abs(v.y)), multiply v by a+(1−a)r^(p−1). The radius is ar+(1−a)r^p. All boundary points are fixed. With a > 0 and p ≥ 1 the derivative is positive. Defaults a = 0.25 and p = 3 give 4× center scale in each direction and 0.4× radial sampling at the edge. Identity uses a = 1 or p = 1.
* The shader stratifies each destination pixel along the dominant and secondary axes according to the radial and tangential source footprint, up to 12 taps per axis with clamped bilinear sampling. This is an approximation near diagonal seams and at extreme settings. It restores display encoding after hardware sRGB filtering, uses 0.60 green + 0.40 blue, applies gain and optional seeded noise, then quantizes. The warped noise generator is deterministic but differs from the legacy CPU sequence.
* COL1 remains 131,328 bytes including its 256-byte header. Python receives two 256×256 uint8 arrays. A separate 28-byte Windows mapping named after the channel with suffix `_Retina` holds REC1 or WRP1 and six float32 values for size, scale, exponent, FOV, baseline in cm and toe in degrees. Old rectilinear workers have no sidecar. Each run saves vision.json and each checkpoint carries the calibration and encoder. Legacy checkpoints infer the original preprocessing from the presence of Retina weights. An explicit `--allow-vision-transfer` permits changing the camera or encoder. It does not recalibrate weights. The older `--foveated` switch still upgrades uniform school checkpoints.
* The four NumPy projection functions convert between pixel centers, UVs and forward-normalized rays (X forward, Y right, Z up). The inverse uses monotone bisection. A cached inverse grid rectifies both eyes together with bilinear sampling and border extension. The visual world model, its temporal history and predicted image labels use native coordinates. The fine gaze branch, target bearing, route history, angular flow, peripheral orienting, classifier, descriptors, stereo, odometry, occupancy, active exploration and map overlays receive rectified images. These paths assume constant focal length, projective bearing and calibrated disparity or subpixel displacements. Rectification preserves those conventions but cannot recover lost peripheral detail. The existing learned perception paths were trained with default optics. Changing FOV, baseline or toe on the simulator alone is unsuitable for comparison with these weights.
* The high-resolution render, projection and readback copy can be timed with `-RetinaProfile`. The GPU copy interval excludes the CPU wait. Capture wall time includes synchronization. No simulator depth enters training observations. Chart distances and impact labels are offline scoring data. The training supervisor continues to use existing reward and outcome labels.

## Reproduction on Windows

Use PowerShell at the project root. The commands expect the local Unreal 5.8 installation, existing .venv and the named navigation checkpoint. Choose new output directories for repeat captures. The study scripts protect their existing logs. Keep the two studies separate for cleaner timings.

```powershell
.\build.cmd
.\build-school.ps1
.\run.cmd -RetinaMode=warped -RetinaSourceSize=1024 -RetinaCenterScale=0.25 -RetinaExponent=3 -EyeFov=85 -BaselineCm=6
```

Close the manual game before profiling. Launch a visible swimmer with the other school members offscreen. Run the monitor from a second terminal after the first episode begins.

```powershell
$ck = 'python/runs/school-1798431570914732100/latest.pt'
.\train.cmd --resume $ck --vision-mode warped --vision-encoder matched --retina-source-size 1024 --retina-center-scale 0.25 --retina-exponent 3 --allow-vision-transfer --swim-crossing --fish 2 --frames 440
.venv\Scripts\python python/retina_view.py --slot 0
```

The live monitor is read-only. Its foveated preview is computed from the rectified image. Compare native rendered sources at the same pose with the offline boards instead. Slot 9 must be free. The bench's size 0 denotes the original 256 camera. `--motion` adds a moving sphere. `--reef` removes the test chart.

```powershell
$py = '.venv\Scripts\python.exe'
& $py python/retina_bench.py Local/optics2 --sizes 0 512 1024 2048
& $py python/retina_bench.py Local/identity-eye --sizes 256 --scale 1
& $py python/retina_bench.py Local/eye2x --sizes 512 --scale 0.5
& $py python/retina_bench.py Local/reef-eye --reef --sizes 0 512 1024
& $py python/retina_bench.py Local/eye-motion --main --motion --sizes 0 512 1024
foreach ($d in 'optics2','identity-eye','eye2x','eye-motion') { & $py python/score_retina.py Local/$d }
& $py python/score_retina.py Local/optics2 --lines Local/eye2x/512
& $py python/score_retina.py Local/eye-motion --common
foreach ($d in 'optics2','reef-eye') { & $py python/score_retina.py Local/$d --board }
$env:OMP_NUM_THREADS=1
$env:COLONY_EYE_TEST='Local/optics2'
& $py -m unittest discover -s python -p 'test_*.py'
.\retina-study.ps1
.\retina-replicate.ps1
.\retina-clock.ps1
$logs = (Get-ChildItem Local/retina-*.log | Where-Object Name -NotMatch 'build').FullName
& $py python/retina_report.py @logs
$run = Get-Content Local/retina-matched1024.log -First 1
& $py python/eval_fovea.py "$run/latest.pt" --learned-only --swim-crossing --count 2 --first 98306021
```

For new repeated experiments use a separate log prefix or archive old logs first. Each school launch creates a new run folder. Probe evaluation is exploration-free and reloads frozen snapshots. The wall budget starts after environment reset and ends on the first completed step at or past the requested duration. A long training step can overshoot. The final checkpoint continues from the same trajectory. The wall snapshot may precede replay warmup.

## Asset audit

The free-swimming reef uses instanced basic meshes, procedural outcrops and dynamic colors. `Outcrop.cpp` computes boulder relief from 87, 33 and 12 cm noise scales and uses six-sided sweeps for twigs. Its generated sections have fixed tessellation, no authored UV texture chain and no per-section LOD swaps. The arch, outcrop and plate silhouettes visibly benefit from extra sampling. The smooth plate underside, column-like stalk and sphere show limited fine structure even in the 1024 sources. The seabed and distant branches lose contrast in the height fog. `Reef.cpp` defaults to turbidity 0.76 and two directional lights. The project uses FXAA and a 1500 MB texture streaming pool. No broad texture, mip or lighting changes were made. Surface-study appearance exports are a separate offline pipeline. A higher-resolution texture pack would not add detail to untextured procedural geometry. A future experiment could test seeded surface normals and a more rounded stalk, with identical collision meshes and haze.

## Optical results on the local RTX 3070

These are short, warmed 40-step samples. Absolute GPU queries bracket stereo rendering, projection and the staging copy. Intervals include intervening queue work. The original CPU camera has no split GPU timestamps. Median capture and rectification times and overall simulation throughput include different work, so do not add them to derive frame rate.

| Chart source | Magnification | GPU render / warp / copy (ms) | Capture wall (ms) | Rectify (ms) | Sim steps/s | Stereo BGRA MiB |
|---|---:|---:|---:|---:|---:|---:|
| Original 256 | 1× | unavailable | 13.51 | 0 | 42.60 | 0.5 |
| 256 identity | 1× | 10.76 / 0.070 / 0.049 | 12.25 | 0 | 42.31 | 0.5 |
| 512 | 2× | 9.38 / 0.078 / 0.043 | 10.68 | 1.71 | 49.17 | 2 |
| 512 | 4× | 11.40 / 0.101 / 0.043 | 12.89 | 1.87 | 41.22 | 2 |
| 1024 | 4× | 9.57 / 0.058 / 0.040 | 10.85 | 1.55 | 48.57 | 8 |
| 2048 | 4× | 12.89 / 0.249 / 0.040 | 14.35 | 1.48 | 41.86 | 32 |

Absolute values fluctuate with load. A second, moving chart measured 17.04, 14.78 and 16.19 ms wall for original, 512 and 1024. Device-wide memory in use was 4875, 5140 and 5250 MiB respectively while other processes were active. Only the BGRA allocation column isolates the two source textures. It excludes depth, staging and transient renderer storage. On the reef with competing work, 512 and 1024 took 13.86 and 15.17 ms wall. The dispatch and staging copy were a small part of capture. The code uses one stereo dispatch, persistent targets, a reusable staging buffer and one synchronization boundary. It also reuses the previous label's rectified frame for the next observation. Asynchronous pipelining would change the sensor delay unless the controller is changed. Variable-rate shading, direct nonuniform rendering and extra render passes were deferred pending larger-scale profiling.

* In the initial static chart, both eyes of each warped configuration agreed with independent CPU integration to within one grayscale code. The 1024 mean absolute difference was 0.051. Static consecutive-frame differences were 0.18 for uniform, 0.36 at 512/4×, 0.32 at 1024 and 0.31 at 2048. These include simulated drift and renderer variation.
* Sampling the same 30 cm strip at 199.8 cm, 20 light bars are each 7.5 mm wide. At a fixed threshold of 140, original, 512/2×, 512/4×, 1024 and 2048 resolved 1, 0, 0, 20 and 20 rising edges. The 512 outputs retain some low-contrast modulation. This is a single chart phase, not a full modulation transfer curve.
* A second chart added moving foreground motion and two outer probes. Three small probes across both eyes gave 6/6 and two peripheral probes gave 4/4 at all three resolutions, using local peak minus surrounding median ≥ 40 G8. The minimum peripheral response was 96, 94 and 97 respectively. These are optical visibility tests using known windows, not learned obstacle detection or a measure of false positives.
* At 2 m, the outer chart region produced 35,373, 23,968 and 17,706 valid stereo matches respectively. On the 14,759 pixels accepted by all three, median absolute forward-depth error was 9.55, 9.11 and 2.54 cm. The static chart gave 9.53, 9.27 and 2.31 cm on 13,439 common pixels. The 1024 arm traded coverage for precision. These scores assume an approximately planar outer chart and exclude its center. The foreground probes and any occluders can contaminate individual residuals.

## Closed-loop pilot

All branches start from the classifier-equipped predictive swimmer in school-1798431570914732100. Adaptive motor control remains enabled. The retained reef classifier is a frozen observer. All inference receives only the sensor packet and measured eye calibration. The scripts freeze each probe checkpoint, replay identical held-out reef seeds, and attribute physics hits using the worker log. Goal touches and post-episode exchanges are excluded from obstacle counts. The tests use moving crossings. Controller timing covers the whole decision before the action is issued. The planner interval in the training logs includes imagination, trajectory scoring and selection.

The initial runs use the same 124 transitions on training seed 144458061, 34 optimizer updates and probes on seeds 98306021 and 98381674. Every arm arrived twice with zero obstacle contacts. Average simulation times to arrival were 8.275 s for the uniform control and 8.30 s for the other five arms. The first sensor detection was at tick zero. The first reported confirmations after tick 40 occurred at ticks 84 and 83 across arms. This is a detector timestamp, not ground-truth reappearance delay. The additional 7 s snapshots also reached both targets in all arms, but some were still warming up replay. The observed success ceiling prevents estimating relative sample efficiency.

| Projection and preprocessing | Training transitions/s | Median planner ms | Updates by 7 s |
|---|---:|---:|---:|
| Uniform control | 7.00 | 24.7 | 1 |
| Original foveated | 6.81 | 24.8 | 4 |
| 1024 warped, uniform | 6.28 | 26.4 | 3 |
| 1024 warped, original foveated | 4.92 | 31.6 | 0 |
| 512 warped 2×, matched | 5.39 | 29.3 | 0 |
| 1024 warped 4×, matched | 3.16 | 55.1 | 0 |

Timing here is exploratory. Some arms overlapped other workers, builds or tests. In particular the 1024 matched two-fish test reached 3.06 aggregate transitions/s under load. This is no evidence of a parallel speedup. The second experiment used two fish, independent RNG seed 7481, 220 transitions per arm and 35 updates. The original foveated, 512 matched and 1024 matched arms reached the third held-out goal (88372091) in 160 ticks with zero obstacle contacts at both 14 s and 110 frames per fish. Rates were 4.76, 5.00 and 4.52 aggregate transitions/s under contention. The wall snapshots had 3, 7 and 0 optimizer updates. The rectification cache was added during the study. Use the isolated time-budget run below to compare the final implementation.

### Isolated equal-time comparison

Each arm ran alone with RNG seed 2605, training reef 962926682, one fish, a 22 s training limit and a fresh crossing on 77440921. The final action completed slightly past the deadline. All three arrived after 159 ticks (7.95 simulation seconds), first detected the sphere at tick 0 and reported a confirmation at tick 87 after the climb. There were no obstacle contacts. Each log also recorded one goal touch on the subsequent shutdown exchange.

| Arm | Seconds | Transitions | Updates | Training transitions/s | Planner median ms | Control median / p95 ms | Over 51 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Foveated | 22.21 | 155 | 50 | 6.98 | 23.23 | 38.9 / 65.8 | 30/159 |
| 512 matched | 22.02 | 148 | 46 | 6.73 | 23.23 | 42.5 / 74.5 | 40/159 |
| 1024 matched | 22.09 | 148 | 46 | 6.71 | 23.36 | 43.8 / 74.3 | 46/159 |

Final checkpoint folders under python/runs are school-1798434001937451600, school-1798433847608835500 and school-1798433936357327900 respectively. See Local/retina-study.json for the per-episode report. The 33 probe swims cover just four distinct test seeds with repeated budgets and arms. This pilot cannot establish superiority or broad generalization. Preserve the existing default. Prefer 1024 for fine-detail research and investigate native retinal features for stereo and recognition before attributing gains to navigation. The tail latency still exceeds 51 ms for every arm.
