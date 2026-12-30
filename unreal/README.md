# Colony Desktop

[Slow rotation experiments](SLOW_ROTATION_RESULTS.md) compares contact-window selection, counter-rotation approaches, recovery after outline loss and hidden speed changes.

[Fast rotations and prolonged paint occlusion](ROTATION_EXTRAPOLATION_RESULTS.md) covers the opt-in arrival controller, controlled masks, held-out trials and replay checks.

[Unseen rotation speeds](ROTATION_GENERALIZATION_RESULTS.md) compares signed rotation memory and motion-aware speed control on fixed, horizontal, vertical and diagonal targets.

[Rotation adaptation](ROTATION_ADAPTATION_RESULTS.md) tests whether the independent fish can learn from an unfamiliar spin during a swim and retain that learning after restart. The experiment is opt-in.

[Moving interceptions and paint detection](SURFACE_INTERCEPTION.md) revisit the two later misses and test a learned reader on rings and spiky spheres. See the [training and replay commands](python/autonomous/EXPERIMENTS.md#detect-paint-on-moving-shapes).

[Predicting hidden torus paint](TORUS_ROTATION.md) follows the painted sector after the fish loses sight of it. See the [training and paired swim commands](python/autonomous/EXPERIMENTS.md#predict-hidden-torus-paint).

[Rotation timing and shape tests](SWEEP_RESULTS.md) follow the three missed interceptions and compare the same fish on a torus and a spiky sphere. See the [training and replay commands](python/autonomous/EXPERIMENTS.md#learn-when-the-paint-will-return).

[Learned interception](PURSUIT_RESULTS.md) extends the experimental fish to moving painted spheres. See the [training, live comparison and replay commands](python/autonomous/EXPERIMENTS.md#learn-to-intercept-a-moving-sphere).

The [next interception experiments](PAINT_INTERCEPTION_PLAN.md) cover first-contact prediction, steering toward the paint, terminal strikes and ambushes.

[Learned arrival timing](PAINT_TIMING_RESULTS.md) let the independent fish hit the rotating mark on 14 of 16 fresh fixed-sphere swims. The faster version ran at 26.9 ticks/s. The experiment is opt-in.

[Visual steering results](VISUAL_STEERING_RESULTS.md) cover the independent student's first painted hit and the remaining gap in contact timing.

[Independent control experiments](python/autonomous/EXPERIMENTS.md) walk through staged transfer, learning from live swims, World forecasts and gaze. See the [live comparison](AUTONOMOUS_RESULTS.md) for the release decision.

[Phase 1 training](python/autonomous/TRAINING.md) uses the existing world model to train a recurrent movement policy and success predictor. See the [first student results](PHASE1_RESULTS.md).

[Phase 0 controller audit and replay](python/autonomous/README.md) documents how to trace a decision, check a shadow controller against the same camera frames and measure control latency. The usual launch commands retain the existing fish.

For Python fish control, run `.\build-control.cmd` once to enable the optimized default on the next launch. Set `$env:COLONY_FAST='reference'` in PowerShell for the original synchronous path. See [controller settings and training results](STABLE_TRAINING.md).

For rotating painted spheres, `rotate.cmd` now runs Intercept. It estimates rotation from sightings, reserves room for a final approach and steers toward the crossing. The [paired Unreal comparison](INTERCEPTION_MODELS.md) scored 45/48 against 25/48 for Adaptive. [Watch the recorded swims](https://ssullivan.github.io/colony/unreal/guide/interception/arrival.html) or [test other shapes](python/autonomous/EXPERIMENTS.md#test-the-same-policy-on-other-painted-meshes). The old hybrid planner remains available with `--previous-rotation`. Explicit research panels and ring studies retain their own controllers. With the [independent fish weights](python/autonomous/EXPERIMENTS.md#intercept-a-rotating-painted-sphere) installed, use a new output folder for each run.

~~~powershell
.\rotate.cmd Local\spin-example --first 10734203 --repeats 1
.\watch-propulsion.cmd Local\spin-example --replay
.\rotate.cmd Local\slow-diagonal --first 10734203 --repeats 1 --rotation-period 25.5 --rotation-path diagonal
~~~

Each standard repeat covers both axes and both directions. A custom period in tenths of a second selects tilted spheres on a fixed, horizontal, vertical or diagonal path. The default 67.75 s deadline allows two turns at 25.5 s plus the approach. Add `--rotation-study` for the historical four-controller study or `--legacy-rotation` for the earlier paired surface trackers.

[Watch recorded interceptions](https://ssullivan.github.io/colony/unreal/guide/interception/index.html) or [reproduce the tilted-axis training and moving sphere and torus tests](ANGLED_INTERCEPTION.md). In these tests only the first physical touch counts, and it must land on the rotating paint.

[Compare first-touch accuracy and control p95](MOVING_MARK_RESULTS.md) for the moving baseline, swept hull, surface steering and both together. The [local dashboard](Local/rotation-contact-1/replay/comparison.html) links to all 32 swims.

[See what the fish predicts about its own steering](STEERING_FEEDBACK_RESULTS.md) or [compare 48 recorded swims](Local/steer-held-1/replay/comparison.html). In the learned steering replay, choose Launch to compare the predicted turn with the measured heading change and see how the fish adjusts its aim.

[First-touch accuracy and the 85 ms budget](FAST_LAUNCH_RESULTS.md) · [Compare 56 swims and initial decision times](Local/fast-launch-test-3/replay/comparison.html)

[Recomputing first contact](RESWEEP_RESULTS.md) · [Compare 84 swims](Local/resweep-test-1/replay/comparison.html) · [Python 3.13 and 3.15 control timings](RESWEEP_RESULTS.md#python-version-and-control-speed)

[Motor forecasts during waits and glides](DELAY_MOTION_RESULTS.md) · [Compare 84 live swims](Local/delay-test-1/replay/comparison.html). Select Motor forecast and then Forecast for predicted and recorded speed curves.

[Relative launch advantage and vertical toruses](ADVANTAGE_RESULTS.md) · [Compare 56 live swims](Local/advantage-test-1/replay/comparison.html). Choose Relative advantage and Forecast for the predicted gains from waiting or gliding.

[Compare launch, wait and glide](PRECOMMIT_CONTACT_RESULTS.md) or [watch the 80 recorded swims](Local/window-test-1/replay/comparison.html). Choose Contact choice and then Forecast to see the alternatives before thrust.

[Compare launch decisions and torus tracking](STEERING_DECISION_RESULTS.md) or [watch all six controllers](Local/decision-compare-1/replay/comparison.html). In each recorded swim, choose Launch or a time before touch for the measured and predicted paint, heading and hull position.

Windows x64 native Unreal 5.8 C++ simulation. Open PowerShell in D:\Colony. Run one instance at a time. The desktop currently uses the development editor executable in standalone game mode. The map is assembled at runtime.

~~~powershell
.\build.cmd
.\run.cmd -Seed=42
~~~

Set UE_ROOT if Unreal is installed elsewhere. Allow time for initial shader compilation. Local contains compiler scratch and the derived data cache. Windows, Unreal and the driver can still write user logs and caches on C:.

| Control | Action |
|---|---|
|W / S, A / D|Thrust, yaw|
|Up / Down, Q / E|Pitch, roll|
|Left stick, right stick|Yaw and thrust, roll and pitch|
|C|Cycle follow, first person, orbit, overhead and fish close-up|
|P, period|Pause, advance to next pair while paused|
|R, N|Restart fish, next reef seed|
|F8|Write current stereo pair to Saved|
|Alt+F4|Close game|

Options include -ReefDensity=1 -Turbidity=0.76 -BaselineCm=6 -EyeYaw=0 -EyeFov=85. Positive yaw splays both eyes outward. Two rectilinear captures share fixed focus. Each processed byte is rounded from 60% green and 40% blue of the rendered LDR pixel. The HUD displays the processed buffer with nearest filtering. The source pair retains full resolution at all window sizes.

## Learning and measurement

See [Python setup and wire layout](python/README.md). Run .\benchmark.cmd with the game closed to time a 30-second standalone session. For a controlled experiment start .\run.cmd -Lockstep and wait for the first pair. In another PowerShell at the project root, use one command at a time.

~~~powershell
.venv\Scripts\python python\live_check.py
.\benchmark.cmd policy
.\train.cmd --steps 256 --config python\gru.json
~~~

The simulator holds between actions in lockstep. Close the window to return to interactive operation. Checkpoints and TensorBoard events are in python/runs. Each training call starts a new run. Keep evaluation and training seeds disjoint.

## Interfaces

* ASwimmer applies motor commands in pre-physics. Chaos owns the hull pose. Mesh animation is cosmetic. UE distances in centimeters become meters at the interface.
* ALabMode acquires sensors after physics. Body axes are forward, right, up in UE conventions. To convert polar vectors to forward, left, up negate Y. For axial vectors negate X and Z. Acceleration is finite-difference specific force in m/s² including gravity compensation, angular rate in rad/s, magnetic field in tesla. Depth increases downward from the 20 m surface. Temperature is a synthetic Celsius gradient. Motor commands use positive forward, right wing down, nose up and turn right.
* COL1 is a single-writer-per-channel, fixed-width, local Windows ABI. The policy receives stereo and fifteen sensor floats only. Range, hit count, time, seed, episode and pose stay outside the network. The reward adapter and HUD have separate access to truth. This separation is logical within a trusted training process.
* The Gymnasium environment supplies observations to the independent PyTorch model. A future robot adapter can supply the same two arrays and consume the four bounded outputs. A .g8 file alone contains vision only.

## Research context

Read-only reference [Colony](https://github.com/ssullivan/colony) at fe35579. README and the cortex study motivate paired ablations with a simple baseline. UNIFIED and UNIFIED-BRAIN-PLAN motivate a single observation path across operating modes. VISION-TRAINING and SEEING-IN-GRAY define the raw stereo order and the value of retaining faint detail. SMOOTH-OCEAN distinguishes display cadence from control cadence. No browser code or saved weights are needed here.

See [roadmap](PLAN.md) and [verification notes](PROGRESS.md).

For offscreen training run .\run.cmd -Lockstep -BatchFish -RenderOffscreen. This disables world rendering in the spectator viewport and keeps both scene captures. Never use NullRHI for vision. Options -Exposure=1 and -NoiseG8=0 control post-render gain and seeded uniform noise amplitude in grayscale levels. To emulate a wider outward-looking pair set -EyeFov=120 -EyeYaw=30.

Use -KeyTest only for unattended input testing. It presses and releases W inside Unreal on ticks 8 and 110. -LabShot saves a screenshot at pairs 12 and 100. -LabSeconds=15 exits after a timed run and writes COLONY_BENCH in Saved/Logs/Colony.log. The frame counter is game ticks per wall second. It includes any stalls, and does not measure display presentation or Chaos substeps.

## Reef art

Use .\run.cmd -FishView to start with the side close-up. C returns to follow mode. The parrotfish body and fin surfaces are generated in Swimmer.cpp. Cosmetic meshes are hidden from both research cameras. The 2048 x 1024 skin uses a body UV projection mirrored on the flanks. Rock and sand use 2048 x 2048 tileable textures projected in world space with a vertical offset. Their authored resolution is independent of the stereo observation size.

Content/Art contains the ready-to-use materials and textures. To regenerate them after changing the generators, close Colony and run .\materials.cmd with a built editor and NumPy in .venv. This replaces the six generated assets, using Unreal Python in the editor commandlet only.

## Coral avoidance

The default reef puts one coral-covered outcrop between the start and the sphere. Even seeds use a wide plate and odd seeds use taller staghorn branches. The position and shape vary by seed. Use -OpenLane to omit this central outcrop or -ReefDensity=0 for sparse baseline trials. Side coral remains physical whenever present.

The rigid hull uses continuous collision detection. Chaos tests the generated triangle surfaces of coral plates, rims, undersides, stems, fans and tips. Small red seabed coral uses its instanced mesh collision. Kelp and suspended particles do not block motion. Coral is rigid, with no breakage or bending. Contacts use the existing 0.2 s debounce and 0.2 reward penalty per counted hit. The log records COLONY_CONTACT for coral. The policy receives no new fields.

To check contacts and a scripted escape route, launch .\run.cmd -Lockstep with the default reef and run .venv\Scripts\python python\coral_check.py from a second terminal. The script takes control and resets the scene several times. Use the same build and seed when comparing policies.

## Watch a live training run

From D:\Colony start .\run.cmd -Lockstep -WatchTraining in PowerShell. Wait for the game window. In another PowerShell start .\watch.cmd --steps 50000. Only run one simulator and one trainer. The left panel shows the last action's training statistics. C cycles cameras. P pauses or resumes, with a 120 second client timeout. F8 saves stereo. Close the game to stop training. The simulator waits after the last step.

The default watch run starts fresh on seed 42. The CNN + GRU receives stereo images and 15 sensor channels. Its recurrent state resets on each attempt. Initial motor means favor forward exploration with a small upward bias. All four commands are sampled from the network. Each seed changes the reef and offsets the sphere by up to 95 cm sideways and 45 cm vertically. The normal manual and benchmark modes keep the original sphere location.

Reward is range progress in meters with a +5 arrival bonus at 0.60 m. A contact before arrival ends the attempt and costs 2 including the existing 0.2 penalty. Arrival takes precedence on a simultaneous hit, because touching the sphere can itself generate a hit. The green count measures arrivals without a prior hit. Orange means contact and gray means the 240-action timeout. The history shows the last twelve completed attempts. PPO performs three passes at each update, after 64 steps or an episode boundary. A brief pause during optimization or reef generation is expected.

Watch checkpoints are written atomically to python/runs/reef-*/latest.pt. Resume with .\watch.cmd --resume PATH --steps 50000 against a waiting watch simulator. This is an additional step budget. Resume restores weights, optimizer and counts and starts a new episode with a new random stream. Each invocation creates a new output directory. See episodes.jsonl for completed trials and TensorBoard for the learning curves. The blank-eye diagnostic compares expected motor outputs with both current images zeroed while keeping recurrent state and auxiliary sensors fixed. Run separate held-out full-episode ablations before drawing conclusions about visual navigation.

TRN1 is an optional HUD extension. The simulator advertises it at COL1 bytes 76..79. Under the action sequence guard, the trainer writes 88 bytes at 144..231 in little-endian format 7I3f12I (stage, step, budget, attempt, updates, arrivals, finished, return, best range, rate, outcome history). This region is excluded from policy observations.

## Camera collision and optical check

The project uses a 0.5 cm perspective near plane. Both eye captures explicitly inherit this value. The follow view sweeps a sphere of radius 5 cm along the desired camera offset on the Camera collision channel, ignoring the fish. It retracts immediately with 1 cm extra clearance and interpolates back when clear. Only objects that block this channel affect the camera. The orbit and close-up modes are independent.

To verify with the trainer stopped, run .\run.cmd -CameraCheck -LabSeconds=10 at default settings. On tick 80 a temporary wall tests the follow sweep and release, then a black card at 0.35 and 0.65 cm tests the actual G8 outputs. Look for CAMERA_CHECK follow=1 stereo=1 in Saved/Logs/Colony.log. This diagnostic creates extra observations and is disabled in lockstep.

## Neural activity during watch training

B switches between the live inspector and training telemetry. J and K step backward and forward through 128 units. The white outline marks the same index in each grid, numbered from 1 across each row. Different layers have different units even when their index matches. Signed numbers show the selected outputs. Mint is positive and amber negative. Brightness scales with the square root of absolute activation for visibility. These are continuous activations, not spike counts.

The three images show post-ReLU responses from successive convolutions applied to the stereo pair together. Each tile selects the channel with the largest spatial variance for that decision. Channel numbers are one-based and can change between decisions. Each tile is independently contrast-stretched to show spatial structure. Bright regions are stronger responses within that tile. They do not establish attention, object identity or which pixels caused an action.

The grids cover the visual embedding, fused sensor representation, recurrent state and decision layer. GRU history covers up to five simulated seconds (101 values at 20 Hz) with zero at the center. Change is the difference since the preceding decision. Traces clear at episode reset. The inspector pair number identifies the input to the action. While waiting for the next decision, the eye feeds may already show the next pair.

python/inspect_brain.py observes only motor-producing inference. It sends a 14356-byte BRN1 packet through Local\ColonyBrain1 before action publication. The trainer then waits for the next observation. Unreal reads only on an accepted action with matching observation pair. Layout is little-endian magic, pair and three zero-based channel IDs (each field four bytes), 4 x 128 float32 values, then three 64 x 64 byte tiles. This side channel is separate from policy observations. Run .venv\Scripts\python python\test_inspector.py for a numerical check.
