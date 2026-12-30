# Adaptive propulsion and interception

This experiment asks whether the fish can learn how fast it can swim in unfamiliar water and use that information to choose when to launch. All controllers use the existing steering adaptation, balance, compact pectoral network, automatic gaze, monocular intensity processing in each eye, stereo matching, gap-only memory and physical contact predictor. The vision and navigation weights stayed frozen for this comparison.

## How the body learns

[Surge](python/surge.py) is a 146-parameter control network. Six inputs feed 16 tanh units and two sigmoid feedback gains. It learns a speed correction and damping term around a physical estimate of the tail force needed to sustain the requested water-relative speed. It accepts an absolute cruise request or a signed fraction of estimated top speed. Economy training adds penalties for squared tail command and changes in the command. The existing 0.8 drive code now requests half of top speed in this mode. A full-effort request explicitly saturates the tail. Gliding always requests zero thrust and allows the actuators and fluid dynamics to coast. Steering, fins and braking remain independently available.

Only this head received gradients. We used 350 AdamW updates with 384 parallel trajectories of 48 steps each, or 6,451,200 simulated transitions. Every batch samples initial speed and motor state, current, thrust gain, resistance and a 0 to 200 ms delay. It also perturbs the controller's calibration. The fixed validation loss fell from 0.1500 to 0.1400. The checkpoint at step 350 is in `python/runs/surge-1/latest.pt`. The separate [course controller](COURSE_RESULTS.md) and original fish were preserved.

### Online estimation

[Envelope](python/envelope.py) starts fresh on each swim. An inertial track integrates acceleration after gravity correction using the gyro and magnetic field. The observer compares the motor response with the last five issued commands to infer transport delay. It fits thrust strength and resistance over candidate currents, downweights old samples, rejects large shocks and rapid turns, and drops inconsistent history after a sustained change. Confidence falls when measurements go stale. The observer receives the sensor vector and its own tail and pectoral commands. It receives no seed, resistance, target trajectory or Unreal position.

In SI units the assumed longitudinal model is

```text
relative = speed - forward_current
0.9 * acceleration = 2.1 * strength * tail - resistance * relative * (0.55 + 0.7 * abs(relative))
```

The positive equilibrium at maximum thrust gives the estimated forward limit relative to the ground. The original pilot may saturate below that limit, so the planner estimates its sustainable speed separately. Resistance here scales hull drag. It is a simulation parameter and has no direct conversion to measured fluid viscosity. The estimates of strength, flow and resistance can trade off when the motor stays at one setting.

The observer projects acceleration, full-effort and passive speed, stopping distance under opposing thrust, time to reverse, turn radius and lateral acceleration. The turn estimate uses the adaptive steering gain and the existing torque model. Lateral authority uses sensed motion and a model of fin lag. These are approximate capabilities. Neither gives a guarantee of clearance during a turn.

### Decisions

The [capability-aware planner](python/capable_planner.py) recomputes the short drive responses from current speed, actuator state, pending commands, water estimates and the active pilot. The 2.5-second contact predictor still evaluates alternate headings and a learned motor residual. When stereo history supports an arc, the long search samples future meetings at 250 ms intervals up to nine seconds or the remaining swim time. It combines projected travel and the learned time-to-arrival model. The final speed transient approaches the estimated sustainable speed after the first 2.5 seconds. The long forecast approximates turning loss, hull and target radius and the surface of a torus. The short planner handles pursuit and lead when an arc is unsupported.

The options are immediate launch, economy, short or long glide, brake, wait and reverse before launch. Continuous aiming updates the meeting point and checks delayed launches for feasibility. Contact preferences enter before the existing passage, learned obstacle and map penalties. For pulsing spheres the timing objective compares first predicted travel to visually estimated size windows. It currently approximates the surface gap at the requested size. Expansion may cause contact sooner. Neither projected contact nor proximity earns an evaluation success.

### Body tests

The [Unreal exercises](python/propulsion_probe.py) comprised 28 paired swims. The table shows forward displacement in the final second of each five-second maximum effort swim. The reference is the independent force balance with the worker's configured power, drag and current.

| Drag | Motor strength | Steering gain | Delay | Original m/s | New m/s | Reference m/s |
| --- | --- | --- | --- | --- | --- | --- |
| 1.00 | 1.00 | 1.00 | 0 ms | 1.389 | 1.423 | 1.423 |
| 0.50 | 1.30 | 1.60 | 50 ms | 1.453 | 2.437 | 2.437 |
| 2.50 | 0.70 | 0.60 | 200 ms | 0.674 | 0.674 | 0.674 |
| 0.80 | 0.90 | 0.85 | 100 ms | 1.397 | 1.486 | 1.486 |
| 1.65 | 1.15 | 1.20 | 150 ms | 1.165 | 1.165 | 1.165 |

- Full effort reached over 99.9% of the reference on all five profiles. This tests the explicit full-tail command. The learned feedback is exercised by the submaximal tests. Final lateral drift stayed at or below 2.45 cm at maximum effort.
- The lightest and heaviest profiles lie outside the training ranges of 0.6–2.1 for drag and 0.75–1.25 for power. Switching between them at 3.5 seconds took 350 ms from light to heavy and 250 ms from heavy to light for the maximum-speed estimate to enter and stay within 5%. The hull itself took longer to change speed.
- On the normal, mild and thick profiles, the new fish held 0.650 m/s in economy and cruise to three decimals. The original achieved 0.544–0.574 m/s. Economy reduced mean squared tail command on each profile at matched speed. This is a control-effort proxy. No electrical power was measured.
- The 50% requests produced 0.727, 0.743 and 0.605 m/s. The reverse request of −0.9 m/s produced −0.899, −0.887 and −0.899 m/s. The brake command reduced final speed to within 0.002 m/s of zero. In one second of gliding the new fish traveled 0.865, 1.027 and 0.749 m. Its estimates were 0.824, 1.005 and 0.707 m.
- After a one-second 0.9 rad/s turn followed by four seconds of gliding, final drift was 2.16, 2.06 and 0.70 cm. Peak deviations reached 4.58, 6.94 and 5.01 cm. This uses the commanded heading through the release position, matching [course_probe.py](python/course_probe.py). The 3 cm target held at the endpoint only.

## Navigation pilot

Each environment used one matched ten-case block. The [trial runner](python/propulsion_trial.py) rotates controller order, resets all estimates and recurrent state, and checks seeds against the component training sets. Each arm runs 215 decisions at 50 ms simulated intervals. The first four cases use the same orbit geometry, phase and direction. The fast orbit rate is 1.6 times the base rate. The torus uses actual collision geometry around a central hole. The two changing-water cases switch after 80 commands. Pulses use the minimum size first and the medium size second.

| Arm | Propulsion | Planner |
| --- | --- | --- |
| A | Original | Continuous aim |
| B | New | Continuous aim |
| C | Original | Capability-aware |
| D | New | Capability-aware |

The instrumentation is active on every arm. A and B retain the original planner's response forecasts. C and D use the fitted dynamics and a conservative stopping margin. All four use the same open-water or coral environment for each seed. Repeated seeds across environments are paired comparisons and share motion parameters.

| Water | Arm | Moving | Clean moving | Exact size | Swims with obstacle hits | p95 ms | Over 80 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Open | A | 1/8 | 1/8 | 0/2 | 0/10 | 62.52 | 0.19% |
| Open | B | 4/8 | 4/8 | 0/2 | 0/10 | 63.85 | 0.15% |
| Open | C | 2/8 | 2/8 | 0/2 | 0/10 | 68.26 | 0.71% |
| Open | D | 3/8 | 3/8 | 0/2 | 0/10 | 68.31 | 0.88% |
| Coral | A | 1/8 | 1/8 | 0/2 | 0/10 | 54.49 | 0.16% |
| Coral | B | 3/8 | 3/8 | 0/2 | 0/10 | 54.47 | 0.06% |
| Coral | C | 2/8 | 2/8 | 0/2 | 0/10 | 60.08 | 0.22% |
| Coral | D | 4/8 | 4/8 | 0/2 | 1/10 | 60.60 | 0.42% |

The control clock runs from reading the available observation through motor selection. It includes observer and trace preparation and excludes the simulator step and viewer I/O. We pool decisions through the first target contact or timeout. Collision counts use the worker's debounced obstacle events over the same interval. Clean moving contacts require zero recorded obstacle hits by first contact. Each underlying episode continues through all 215 commands for auditing.

The table below gives first physical touch time for moving targets and actual radius at first touch for pulses. An asterisk marks an obstacle hit. A miss means no target contact. An off-size touch is a timing failure even if another touch later occurs at the requested size.

| Task | Open A | Open B | Open C | Open D | Coral A | Coral B | Coral C | Coral D |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Looping sphere | Miss | 10.30 s | 10.50 s | 10.45 s | Miss | Miss | Miss | Miss |
| Fast looping sphere | Miss | 9.15 s | Miss | 8.45 s | 5.95 s | 5.95 s | 5.95 s | 5.90 s |
| Accelerating sphere | 10.20 s | Miss | Miss | Miss | Miss | 5.40 s | Miss | 5.40 s |
| Decelerating sphere | Miss | Miss | Miss | Miss | Miss | 7.30 s | Miss | 7.10 s |
| Looping torus | Miss | 9.55 s | 9.60 s | 9.20 s | Miss | Miss | Miss | Miss |
| Accelerating torus | Miss | Miss | Miss | Miss | Miss | Miss | 7.40 s | 7.45 s |
| Zigzag sphere | Miss | 9.40 s | Miss | Miss | Miss | Miss | Miss | Miss \* |
| Rectangular torus | Miss | Miss | Miss | Miss | Miss | Miss | Miss | Miss |
| Minimum pulse | 38.85 cm | 39.87 cm | Miss | 41.45 cm | 31.74 cm | 27.87 cm | 33.20 cm | 22.03 cm |
| Medium pulse | 38.85 cm | 40.47 cm | 40.18 cm | 42.46 cm | 26.06 cm | 21.27 cm | 28.82 cm | 24.80 cm |

### What held up

B and D each made 7/16 moving contacts across environments. A made 2/16 and C made 4/16. D had one recorded obstacle collision during the changing-water zigzag. A, B and C had zero. All arms met the 80 ms p95 target, with some individual commands exceeding it. A single block does not establish a reliable ranking. Keep the current default. The best next comparison would be propulsion alone against the original on more unseen reefs, with independent motion phases and water profiles.

The first-contact timing task remains unsolved. No arm met either the 20 cm minimum or the 31.25 cm medium radius within the 0.001 cm logging tolerance. D touched at 22.03 cm on the minimum-size coral case. That is still a failure. The trial records both touches and misses so proximity can never be counted as success. The next timing experiment should compare the full changing radius against the swept hull over time and explicitly penalize any contact before the desired phase.

### Independent calibration audit

[Sensor replay](python/audit_propulsion.py) rebuilt the online estimates from stored IMU and motor readings and previous tail and fin commands for all 17,200 navigation frames. Reference speed was calculated separately from the worker's body position, the hidden water profile and the estimated forward direction. The reference represents equilibrium if the fish continued straight with full thrust at that location. The observer never reads the scoring log. The table excludes the first ten samples in each swim and samples beyond first touch.

| Arm | Open mean absolute relative error | Coral mean absolute relative error | Open within 5% | Coral within 5% |
| --- | --- | --- | --- | --- |
| A | 3.83% | 3.11% | 81.78% | 94.03% |
| B | 2.95% | 4.95% | 93.35% | 90.27% |
| C | 4.03% | 7.43% | 80.56% | 91.97% |
| D | 2.97% | 1.51% | 94.04% | 97.94% |

D's 95th-percentile relative error was 5.60% in open water and 2.41% in coral. A failure worth addressing was C on the zigzag reef. Its estimate held near 2.36 m/s after the drag changed, while confidence fell close to zero. The 250–350 ms adaptation times on straight full-thrust runs do not generalize to every maneuver.

The [scorer](python/propulsion_report.py) verifies deployment of the requested water profiles, target path and shape, matched target trajectories and layouts, command continuity and engine contact counts. It keeps the body and target locations separate from control. A separate 48-frame resume smoke test at 1.3× drag confirmed the school checkpoint saved glide, online estimation and the matching fin and propulsion hashes. The world update counter stayed at 43,971 during that short integration check.

## A rotating surface mark

The follow-up test keeps a 42.5 cm radius sphere at a fixed position. A dark cap covers a 25.71° half-angle about the sphere's local forward-facing pole. The mesh boundary and the scorer share the same eight of 56 polar bands. Two opposite horizontal rotations take six seconds per revolution and two opposite vertical rotations take three seconds. Phase comes from the test seed. The fish receives no rotation parameters or hidden pose.

D aims at the object as usual. M adds [surface tracking](python/surface_aim.py) to D. Both see identical paint. M refines the stereo detections using the outer edge of the disk, finds a dark area with a sharp enclosing rim, and estimates the surface normal by intersecting the viewing ray with the observed sphere. It rejects inconsistent left and right normals. A rolling set of visible normals estimates the rotation vector. M projects the mark to candidate arrival times and can wait for it to come back into view. Confidence in hidden rotation is limited by a 2.5 s timeout.

Only the first physical contact can count. Unreal records the impact point and the orientation of the painted pole at collision, including contacts during debounce. The offline scorer checks the angle independently, verifies constant target position and signed spin, and distinguishes a missed sphere from a touch outside the cap.

The first four trial pairs in `Local/propulsion-rotating-1` exposed an error. The initial area-and-contrast detector often tracked the shadow of the sphere when the paint was hidden. M touched three spheres and scored zero patch hits. Its four median angular errors on accepted observations ranged from 87° to 133°. After adding the silhouette fit and sharp-rim check, a development replay on those same tracking traces reduced the range to about 3–11°. The replay used inertial attitude reconstruction. We excluded that development set from the fresh evaluation below.

### Fresh rotation results

| Arm | Sphere contacts | First touch on patch | Control p95 | Over 80 ms |
| --- | --- | --- | --- | --- |
| D, ordinary aim | 1/8 | 0/8 | 55.36 ms | 0.06% |
| M, visual patch tracking | 6/8 | 2/8 | 63.51 ms | 0.32% |

The table shows the angle between the surface impact and the patch center at the instant of contact. A miss means the sphere was never touched. The last two columns count accepted stereo estimates and give the median error of the **estimated mark direction** through first touch or timeout. This is separate from impact error.

| Seed | Axis and period | D impact | M impact | M fixes | M median direction error |
| --- | --- | --- | --- | --- | --- |
| 1762299947 | Z +, 6 s | 89.5° | Hit 20.3° | 23 | 3.2° |
| 1762301227 | Z −, 6 s | Miss | Miss | 11 | 12.4° |
| 1762300971 | Y +, 3 s | Miss | 110.1° | 20 | 6.3° |
| 1762301035 | Y −, 3 s | Miss | Miss | 16 | 7.3° |
| 398217383 | Z +, 6 s | Miss | 134.4° | 33 | 107.2° |
| 398218343 | Z −, 6 s | Miss | 165.3° | 38 | 10.1° |
| 398218407 | Y +, 3 s | Miss | Hit 22.4° | 34 | 6.9° |
| 398218471 | Y −, 3 s | Miss | 86.7° | 38 | 10.6° |

M first hit the mark at 9.80 s on seed 1762299947 and at 9.10 s on seed 398218407. The two hits were near the edge. On seed 398217383 the median direction error exceeded 100°, showing that false detections remain. On seed 398218343 median direction error was only 10.1° while the actual impact was 165.3° away. The evidence points to a need for both visual rejection of false fixes and a better final approach. The comparison is small and the baseline had no special mark objective.

For a player-assisted follow-up, see [Game ideas and demonstration training](GAME_TRAINING_IDEAS.md). The proposed first experiment lets a person choose thrust timing while the fish steers. The same physical scorer can compare unaided trials after training.

## Reproduction

From the project root on Windows with Unreal, the existing virtual environment and the checkpoints from [course control](COURSE_RESULTS.md). The commands below name the recorded runs. Choose new output paths for repeats to keep each run intact. Assessment uses the worker telemetry only after the swim.

```powershell
.\build-school.ps1
.venv\Scripts\python -u python/surge.py python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python -u python/propulsion_probe.py python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt python/runs/course-2/latest.pt Local/propulsion-probe-1
.venv\Scripts\python python/propulsion_report.py Local/propulsion-probe-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/propulsion-live-1 --network python/runs/joint-1/latest.pt --first 8272591 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt
.venv\Scripts\python python/propulsion_report.py Local/propulsion-live-1
.venv\Scripts\python python/audit_propulsion.py Local/propulsion-live-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/propulsion-coral-1 --network python/runs/joint-1/latest.pt --first 8272591 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --coral
.venv\Scripts\python python/propulsion_report.py Local/propulsion-coral-1
.venv\Scripts\python python/audit_propulsion.py Local/propulsion-coral-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/propulsion-rotating-2 --network python/runs/joint-1/latest.pt --first 9318563 --physical --contact-network python/runs/physical-1/latest.pt --repeats 2 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --rotating --legacy-rotation
.venv\Scripts\python python/propulsion_report.py Local/propulsion-rotating-2
.venv\Scripts\python python/audit_propulsion.py Local/propulsion-rotating-2 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python -u python/school.py --resume python/runs/school-1798485901454086700/latest.pt --multi-reef --fish 1 --frames 48 --first-slot 8 --headless --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --drag-scale 1.3 --experiment-seed 817204
```

For larger evaluations, increase `--repeats` and set a new `--first`. The body checkpoint is checked by hash. A resumed school can use `--propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt` with a compatible stereo passage and glide checkpoint. The school stores the filenames and hashes, and enables per-fish speed forecasting. Use the open-water runner above for the full long-horizon interception comparison.

### Watching a swim

Open [watch-propulsion.cmd](watch-propulsion.cmd) to replay the recorded rotating trials. The dropdown selects a swim. Pause to scrub with the slider. The rotating trial shows actual stereo frames and the scored impact angle after offline evaluation. Uncheck Stereo for top and side views. Solid teal follows estimated fish position, dashed lines show the two forecasts, gold tracks the object and a coral ring marks the intended meeting point. Distances are in metres relative to the reset position. The speed readout uses the inertial estimate, and the maximum comes from the fitted model. Candidate counts reflect the last applicable search. The displayed thrust limit is inferred from the motor strength estimate.

```powershell
.\watch-propulsion.cmd Local\propulsion-live-1 --replay
.\watch-propulsion.cmd Local\propulsion-coral-1 --replay
.\watch-propulsion.cmd Local\propulsion-rotating-2
```

Omit `--replay` to follow the latest telemetry while the selected run is active. Switch to a recorded swim to inspect every step. The live viewer reads a separate file updated every three steps after the command. Opening or closing it never issues a command to the fish. Only the rotating study saves stereo footage. All trial directories under `Local` and trained weights under `python/runs` stay on this machine.

### Verification

The isolated SchoolV2 project built successfully. All 329 Python tests passed, including the 19 propulsion and surface tests. The live telemetry reader, recorded stereo playback and trajectory view were also exercised against the saved files.

```powershell
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
```
