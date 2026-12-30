# Colony Desktop

Delivery gate for the first milestone is a real UE game window, manual swimming, two independent G8 images and telemetry. See PROGRESS.md for evidence. Work in D:\Colony. Keep browser research read-only.

| Phase | Acceptance test |
|---|---|
|0 Toolchain | Build and launch in 5.8, measure a warm run on the 3070. Track free C: and caches. |
|1 Reef | Repeat seed, vary density and clarity, verify clearance, bounds and underwater lighting. Extend caves and currents. |
|2 Body | Test thrust reversal, torque signs, collisions, gamepad and reset. Extract body adapter for alternate rigs. |
|3 Sensors | Verify disparity, saved bytes, sample time and units. Add calibrated dropout, bias, latency and asynchronous paired readback. |
|4 Workstation | Verify views and pause/step. Add free flight, trails, contact overlays, activation inspector and recording timeline. |
|5 Transport | Test stable packets across reset, missing client and IPC reconnect. Add named instances and schema negotiation. |
|6 Navigation | Train A (CNN + MLP) and B (CNN + GRU) with identical seeds and budgets. Establish controlled swimming and approach. |
|7 Recognition | Vary sphere position, add cubes and occluders. Score recognition with held-out labels. |
|8 Evaluation | Replay, held-out worlds, one-eye and memory ablations. Report uncertainty over seeds. |
|9 Sparse | D Kenyon, E mushroom body + GRU. Measure sparse activity and silence selected populations. |
|10 Sequence | C SSM, F GRU + prediction, G mushroom body + SSM + prediction. |
|11 Hardware | Calibrate physical sensor adapter, latency and domain shifts. Validate ONNX parity before ROS 2 integration. |
|12 Bodies | Validate contracts with a second physical form. |

## Experiments

Advance from attitude hold to depth hold, stop after forward motion, visible sphere, sphere versus cube, gate, rocks, tunnel, occlusion, novel reef, then current with poor visibility. Keep truth labels outside observations. Test unseen seeds and vary drag, mass, buoyancy, strength, optics, lighting, clarity and timing independently. Avoid ecological and population mechanics.

Measure success, collision frequency, shortest feasible path / traveled path, arrival time, depth deviation, orientation error, recognition confusion matrix and F1, samples to criterion and policy cost. Test 1, 4, 8, 16 and 32 bodies with the same 256-square inputs. Instrument Chaos, GPU scene cost, readback, IPC, spectator, inference, optimizer, CPU, GPU and VRAM separately. Goals are 60 fps display, 120 Hz physics, 20 Hz control and eyes, 10x single-body and 1000 aggregate pairs/s.

First compare synchronous reads with FRHIGPUTextureReadback in a paired ring, tagging both eyes with one pose and action. Benchmark texture arrays and a GPU grayscale pass before considering D3D12 shared resources with CUDA fences. Measure observation age as well as throughput. Keep the CPU transport for replay and alternate simulators.

## Sensor replay and skill comparison

The live 20 Hz network consumes two 256 by 256 grayscale eyes and 15 physical readings. LabMode::Sample emits depth in meters, synthetic temperature in Celsius (25 minus 0.38 times depth), body specific force in m/s^2, body angular velocity in rad/s, body magnetic field in tesla, and the four realized motor strengths after actuator lag. The world magnetic field is fixed at (22,0,-43) microtesla. The accelerometer includes the resting 9.81 m/s^2 specific force. Orientation and translational acceleration both change it. There is no direct speed, range to goal, coral location or hit signal in the policy input.

Brain applies asinh to these values, then learns 32 tanh features. The two eyes yield a joint 128 element embedding. Fusion produces 128 features for a 128 unit GRU. For this live checkpoint the magnetic input is very small. The experimental skill networks use fixed physical scales for all arms. Their results cannot establish that scaling alone helped.

### Reproduce the experiments

Use PowerShell at the project root. Run one worker per channel. The offscreen worker is a separate project copy under Local/Study with its own mapping. Leave the live watch instance alone.

```powershell
.\build-study.ps1
.\study-worker.cmd
```

In a second shell, run the following commands in order. Only one client may control this worker at a time. The worker exits after 5400 wall seconds. Existing seed files are reused. Archive python/runs/choices before changing the protocol or Unreal content.

```powershell
.venv\Scripts\python python/test_study.py
.venv\Scripts\python python/trials.py --verify
.venv\Scripts\python python/trials.py --count 60
.venv\Scripts\python -u python/finish_study.py
```

finish_study.py can also wait in another shell during collection. It runs study.py on 48 training seeds starting at 20000 and 12 test seeds starting at 30000. It checks B and F with four new seeds starting at 40000 in Unreal, then repeats offline training with initialization 43. Save stdout for online results. Each fit writes model states and scores.json under python/runs/choices. The scores preserve actions in seed order. Seeds 30000 and 30001 were viewed in a pipeline pilot. Treat results as exploratory.

The choices are low or high climb after three observations, then negative, zero or positive yaw after eight. All earlier motor commands within each prefix are identical. The controller gets the stereo and physical history only. The study records selected exposures during scripted motion and discards unsampled frames explicitly. Online confirmation captures every control tick. The initial selection uses only the first three observations of branch zero. Turn selection uses the prefix of the selected climb before any yaw. Earlier termination fixes the outcome for every unissued turn. The environment scores simultaneous arrival and contact as arrival, so reported contacts are failed runs with contact. A timeout may have neither result.

Each selector learns from actual branch outcomes. Utility is twice arrival minus contact minus half closest distance in meters minus 0.002 per step. Climb utility uses the best achievable turn for each climb. The objective combines squared error and soft target cross entropy, with masked future prediction and contact losses for predictive arms. The policy receives no labels or future data during inference. All arms use the same stereo block averages to 32 by 32 and training epoch budget. Parameter counts differ. Compare with every constant choice, the best attainable outcome per seed, zero eyes throughout, and zero body sensors. These comparisons test hierarchical choices with engineered motor skills. They do not measure end-to-end PPO learning.

A uses the latest CNN encoding. B uses a GRU. C uses a stable diagonal state space recurrence. D uses a fixed random sparse Kenyon projection with 26 winners of 512. E adds a causal associative readout to a GRU. F is a predictive GRU. G combines associative memory, state space dynamics and prediction. H1 and H3 apply one shared four-head attention block once or three times. I3 feeds predicted consequences back into the shared block. The predictive networks estimate 4 by 4 stereo images, depth and risk for each option. Climb targets are at the steering decision, turn targets 24 actions later, and turn risk covers the rest of the episode. An additional learned score and explicit risk penalty affect the decision. The no_world control removes both and disables feedback at inference. This is a single skill prediction horizon, with no recursive long-range planning.

### Follow-up from the matched study

For continuous motor control test a two-level controller. Give a high-level visual policy a stereo feature map with horizontal positions retained, a recurrent target bearing and uncertainty estimate, and a separate estimate of traversable space. Let an inner feedback policy track a requested pitch and heading using specific force, gyro and actual motor state. Randomize starting orientation, actuator lag and current independently of target placement to test whether body feedback earns its role.

For planning, predict multiple short candidate trajectories in this spatial memory. Estimate visibility, collision risk and expected progress separately. Calibrate prediction errors on unseen transitions before allowing plans to change steering. Replan at each new observation, comparing a fixed compute budget with and without a second or third attention pass. Include novel occlusions and varying goal directions. This targets the weak effect observed for predictions of coarse 4 by 4 views and the difficulty of treating all thrust and attitude commands as one learning problem.

## Separate body and navigation networks

Run .\train-body.cmd --fish 256 --updates 500 to train from scratch on CPU. The script first times eight optimizer updates after warmup per batch size. Each update differentiates through 32 steps at 20 Hz. One shared network trains on independent initial velocity, angular motion, tracking error, actuator state, drag, steering gain and changing requests. Test metrics use a repeatable set of 512 simulations. Checkpoints under python/runs/body include optimizer and RNG state. Use --body on navigate.cmd to select a different saved file.

The fast training simulator uses the swimmer's forward drag law in SI and an angular response fit from Unreal gyro and motor samples. Speed is one-dimensional and rotations are approximated locally. It omits rendering, reef contacts, cross-axis coupling and external currents. Its throughput describes body training only. Evaluate in Unreal before accepting a checkpoint.

Use a single isolated study worker as above. While it is running and free of other clients, use the following commands from the project root.

```powershell
.\navigate.cmd --recovery
.\navigate.cmd --blind
.\navigate.cmd --start 810015 --stride 48611 --count 8
```

Defaults use the local body checkpoint python/runs/body/1798340156440446000/latest.pt and visual checkpoint python/runs/choices/fit-48-12-42-60/F.pt. These files stay local. On a fresh checkout train both first and pass --body and --nav with the checkpoint paths. The navigation checkpoint filename identifies its architecture. Use --count 0 --recovery for balance testing alone.

The frozen visual GRU with predictive outcome scoring selects the climb and steering options from sensor histories. A fixed timing schedule turns those choices into desired forward speed and angular rates. Cruise requests 1.6 m/s to demand full drive above the hull's attainable speed. Every 50 ms the trained body model computes all four commands from the request, estimated forward speed, integrated local gyro tracking errors, angular rates and actuator feedback. It has learned angular feedforward gains plus a nonlinear correction and a separate thrust head. No goal distance, pose or collision labels enter either policy. The inertial estimate assumes a stationary level reset and can drift on longer swims. Heading and pitch refer to local motion over the maneuver. This controller does not yet autonomously replan after the turn decision.

## Parallel visual learning in Unreal

Build once from the repository root with .\build-school.ps1. Launch .\school.cmd --fish 2 --frames 18000 from a PowerShell window. One process per reef uses the isolated Local/School build, with distinct Local\ColonySchoolN mappings. Start only one school. Slot zero shows the fish, its stereo eyes, rates in rad/s, per-swim plan count, shared updates, most recent minibatch loss, aggregate samples per second and clean arrivals across all slots. C switches cameras and P pauses the synchronized school. A pause longer than the 600 second transport timeout can end a run. Use Ctrl+C in the trainer console to end early. Close the finished game window before starting another school. --attach is for recovering orphaned workers with no active trainer. It must never be used with an active trainer.

Each swimmer gets independent reef and target placement from a separate seed on reset. Both send a fresh 256 by 256 stereo pair every 50 ms of simulated time. The body and F navigator checkpoints are frozen. Their paths default to the same local files as navigate.cmd. The F navigator provides a climb and steering reference. The shared online world model learns its own convolutional encoder, sensor fusion, action-conditioned GRU and readout. Its inputs are 32 by 32 pooled stereo, scaled physical sensors and proposed pitch and yaw rates. It rolls out nine candidate paths for 12 control ticks, with the original route included. Only the first request goes to the body controller. Scores combine discounted progress, arrival and contact probabilities, survival, and penalties for large or abrupt deviations. Forward cruise and roll stabilization remain fixed. Accumulated corrections are bounded at 0.035 radians in pitch and 0.065 in yaw. This constrains what the learner can correct. The offscreen swimmer also explores with bounded rate noise.

Training uses the measured next stereo pair, gyro, change in sphere distance, contact and arrival as labels. Neither distance nor contact flags are policy inputs. Padded terminal sequences carry a mask. A shared FIFO holds 8192 windows. Every other tick after warmup, 32 windows from the combined pool train the model during Unreal's next step. Model influence ramps up over the first 100 updates. A model can learn lower prediction loss without improving arrivals, so compare the frozen policy on identical reef seeds as well.

The run directory python/runs/school-<timestamp> stores worker logs, metrics.jsonl and latest.pt. A checkpoint includes model, optimizer, RNG state and counters. Pass --resume <checkpoint> to continue with fresh episodes and an empty replay pool. --frames specifies additional ticks per fish. The trajectory log includes both reef seeds, actual issued steering, original routes, candidate indices, predicted score gains and terminal outcomes. For a paired evaluation with a separate idle study-worker.cmd instance, run .venv\Scripts\python python/check_school.py <checkpoint>. This loads one fixed snapshot and compares against the same body and F reference without corrections. The check uses no exploratory noise.
## Adaptive placement, escape and target diversity

Use .\build-school.ps1 to compile the Local/SchoolV2 project, then .\school.cmd --fish 2 --resume <checkpoint> for the visible swimmer and a second offscreen swimmer. Use the new signed-speed body from python/runs/body/1798342014917905100/latest.pt or train with .\train-body.cmd and pass --body. Checkpoints are local. A legacy world checkpoint retains its visual weights, motor-conditioned dynamics and Adam moments. Fresh modules start with zero effect on forward predictions. Training restarts with a fresh replay queue and new episodes. Creating an empty file named stop in the active school run directory requests a checkpoint and orderly stop.

Promotion uses a rolling window of 20 completed swims on the current stage across workers. At least 12 clean arrivals advance one stage. Five or fewer move back one. A change clears the window. In-flight episodes retain their original stage and older-stage results cannot promote the new stage. A contact at any time disqualifies a clean arrival. Difficulty, target code, stage, target trajectory, distance and contact flags never enter the policy. During migration the last 20 completed outcomes at the original placement range initialize the window.

| Stage | Target centers relative to start, meters | Motion |
|---|---|---|
| 0 | 7 forward, +/-0.95 lateral, +/-0.45 vertical | Still |
| 1 to 4 | Each step adds +/-0.20 forward, +/-0.20 lateral and +/-0.10 vertical | Still |
| 5 to 7 | 6.2 to 7.8 forward, +/-1.75 lateral, +/-0.85 vertical | Sphere with amplitude 0.15, 0.30 then 0.45 m |
| 8 | Same full range | Patterned shapes at rest |
| 9 to 11 | Same full range | Patterned shapes with the same three motion levels |

The seeded oscillator selects a signed lateral, vertical, fore-aft or diagonal axis. Its period varies from 6 to 9 seconds at the easiest setting down to 4 to 7 seconds at the hardest. It uses simulation time, including pauses. Placement checks the swept bounding volume against blocking geometry. If 32 attempts fail, the sphere returns to the original central location with motion disabled. Arrival remains within 0.60 m of the center. Patterned targets share the base sphere's collision proxy. Shape varies the visual silhouette. The controller cannot read which object is shown.

The target library combines 16 silhouettes and 12 two-tone procedural surface patterns, including stripes, rings, spots, split fields and waves. A single beacon is built on demand. The eye signal remains one byte per pixel using 60 percent green and 40 percent blue. The new visual branch computes a 7 by 7 center-surround difference at the 32 by 32 network resolution, suppresses differences below two gray levels and limits gain in dark water. Positive and negative responses are separate features. The original luminance pathway remains intact. This is an engineering approximation inspired by retinal center-surround processing (https://www.ncbi.nlm.nih.gov/books/NBK610611/).

A four-head attention block revisits 16 spatial tokens twice using shared weights. The input includes a difference with a stereo observation up to four control ticks earlier. A learned, bounded gate adds the result to the legacy visual features. --passes 0 bypasses this branch. This short history is insufficient to establish long-term object permanence.

The recovery reflex compares sensed longitudinal specific force with estimated gravity, and compares actuator effort with estimated speed. A sudden deceleration while pushing, or six stalled ticks, commands a 1.8 second retreat. Reverse thrust is constrained to at least 55 percent magnitude to avoid loss of thrust from inertial drift. The controller coasts for 0.6 seconds while pitching and turning in the direction preferred by the planner. The route clock pauses through recovery. A cooldown prevents immediate retriggering. The world model receives the actual signed speed requests in replay. This is a bounded reflex, with no rear camera or guarantee of clearance behind the fish.

## Future experiment - object permanence

Show the fish a target at a randomized left or right location with both routes initially open. Hold the fish stationary while an opaque, physically colliding screen moves between it and the target. Verify full occlusion in both eye images. Release the fish after a randomized delay longer than the visual history. Score its first route choice before any part of the target becomes visible. Also record clean arrival, detour length, contact and time to reacquire. Keep screen motion independent of target side. Randomize backgrounds and initial orientations.

Use paired trials with identical reefs and target positions. Compare visible throughout, seen then hidden, never shown, and seen then hidden with working memory cleared. Clear temporal image buffers as well as any recurrent state. Keep evaluation coordinates outside observations. Use a persistent sensory belief state before testing longer delays. Later add a moving target with independently randomized velocity to separate remembering a location from predicting motion. This experiment is planned and has not run.

## Foveated world planner

The fixed fovea is training in parallel with a matched 32x32 control. Keep the previous 32x32 checkpoint for comparison. Repeat the paired navigation and edge-entry checks at the end of the run with new reef seeds. Track contact-free arrival separately from shape decoding. For the next peripheral test include target-absent runs with the same camera motion and measure false turns, first corrective turn, and time to center after releasing control. Keep all scoring labels outside training inputs.

## Peripheral orientation follow-up

The trained motion map and horizontal turn control are in the active run. Use fresh seeds and independently moving objects with randomized speeds and entry angles for the next validation. Pair with target-absent turns, control for whole-scene motion, test low-contrast shapes, and measure lost targets during obstacle avoidance. Check for missed entries when only the object moves against a stationary reef. The current block match depends on motion in a wider patch. Retain the heading test separately from free-swimming success.

## After independent motion trials

The stationary-camera and yaw trials with blank controls are implemented. The next test should combine forward swimming with independently moving objects, distracting coral and matched target-absent swims. Measure false turns and contact-free arrival alongside time to focus. Keep the current held-out trials as a regression set.

## Movable eyes

Repeat --compare-eyes with the adapted world model on new seeds. Test large eye movements with micro-scanning disabled before attributing recognition gains to the small pattern. Compare texture discrimination and false fixations during ordinary forward swimming. Check eye excursions around near coral and off-axis occlusion. Evaluate independent convergence and encoder noise separately.

## Scheduling gaze across situations

The first mixed study includes a learned path-versus-tracking choice, fixed-eye controls and six held-out reef pairs. Continue testing with independent seeds per placement and motion level. Measure whether the chosen feature actually matches the goal, how long the path stays out of view, and whether looking back prevents contact. Add distractors and brief occlusion as separate experiments. Avoid inferring a navigation advantage from gaze switching alone.

## Predicting moving objects

Separate a candidate's appearance from its changing direction and distinguish a missed detection from evidence that the object left. [Loci-Looped](https://arxiv.org/abs/2310.10372) motivates separate appearance and position representations during occlusion. [BoT-SORT](https://arxiv.org/abs/2206.14651) motivates combining appearance, motion and camera compensation. Our first experiment uses a single short-lived track and measured rotation, with no object IDs.

After testing bearing forecasts and moving-target approaches, test real occlusion. Show a target, screen it with coral for several durations, and score gaze before it emerges. Include exits, reversals, empty scenes and lookalike distractors. Record identity switches, false persistence and time to reacquire. Compare the same training budget with memory disabled and with short planning. If identity switches dominate, test multiple competing tracks with individual uncertainty and appearance features.

## Recognition in swimming views

Use the matched motor replays for hard negatives, separating shadow and bright sphere labels. Verify the recognition-three gaze override on the same navigation panel as recognition-two. Before promotion, compare the best variant with the same unmodified checkpoint on new reef seeds, reporting clean arrivals, total contacts and misses. Try selecting a single coherent candidate region when multiple bright features compete. Evaluate false sightings, early acquisition and bearing error during real turns, including patterned targets. Keep the live checkpoint independent from test weight overrides.

The first replication improved contact-free arrivals by one without adding arrivals. Re-evaluate the later trained policy on independent matched seeds. Diagnose missed approaches by separating lack of visual acquisition from a steering limit. Log candidate direction and confidence, selected action, drift saturation, and steering authority before and after the final route decision. Keep simulator outcomes in evaluation only for this diagnostic.

For the follow-up steering panel beginning at seed 39417281, use clean arrivals as the primary metric and check total arrivals and contacts. If the gain fails to replicate, keep the route unchanged. Consider allowing the planner to reject pursuit by explicitly including the unmodified base trajectory when scoring candidate turns. Distinguish tracking false positives from coral occlusion before increasing steering again.

The later checkpoint did not maintain the clean-arrival benefit. Keep moderate guidance optional. Test a planner comparison of original versus pursued trajectories from the same state, including cumulative predicted contact risk and a conservative fallback. Compare against the later checkpoint and replicate on unseen seeds. Require clean arrivals and contacts to improve together before adopting steering changes.

Horizontal steering did not improve unseen clean arrivals. Test target appearance on paired layouts with identical motion and placement, switching only sphere versus patterned geometry. Keep this comparison separate from a steering change. Existing slot 9 target checks move patterned objects to a fixed optical bench position, so ordinary navigation workers should supply the matched trials. Include identification and steering metrics plus arrival, contacts and distance.

## Testing object permanence in the reef

The current single track stores appearance, corrected bearing and velocity and expires after 24 misses. Its confidence decays for every miss. A fish facing coral and one facing a clear empty view therefore risk forgetting the target at the same rate. The following are proposed experiments.

1. Separate visibility and existence. Preserve the last reliable appearance during occlusion. For each possible match, combine appearance similarity with predicted position and allow uncertainty to grow while hidden. Compare against the single track before increasing to four slots for distractors. See [Loci-Looped](https://arxiv.org/abs/2310.10372) and [Deep SORT](https://arxiv.org/abs/1703.07402).
2. Estimate motion after correcting eye and body rotation. Use reliable stereo disparity to detect a nearer occluder and estimate range. A visible empty patch should reduce belief more than an obstruction or an off-screen prediction. Refit velocity when the target returns. See [BoT-SORT](https://arxiv.org/abs/2206.14651) and [OC-SORT](https://openaccess.thecvf.com/content/CVPR2023/html/Cao_Observation-Centric_SORT_Rethinking_SORT_for_Robust_Multi-Object_Tracking_CVPR_2023_paper.html).
3. Evaluate on matched crossings behind real coral, including a stationary target during a fish turn, a distractor exiting first, a hidden reversal and a true departure. Score gaze just before emergence, time to reacquire, identity switches, false pursuit, clean arrivals and compute time per 50 ms tick. Keep simulator visibility and identity exclusively in scoring. See [TCOW](https://openaccess.thecvf.com/content/CVPR2023/html/Van_Hoorick_Tracking_Through_Containers_and_Occluders_in_the_Wild_CVPR_2023_paper.html).
4. Add appearance, then motion, then active gaze in separate comparisons. Compare predicted exit gaze against holding the last bearing. Require improvement on separate reefs before letting the planner steer toward an unseen target.

## Fast adaptation to unfamiliar controls

People can transfer a familiar mapping structure to new settings ([Braun et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC2669412/)). Fast deliberate re-aiming and slower implicit calibration contribute separately ([Taylor et al.](https://pubmed.ncbi.nlm.nih.gov/24553942/)). In reaching, visual feedback supported corrections within the movement, averaging 160 ms to respond to a perturbation ([Saunders and Knill](https://www.psychology.hku.hk/saunlab/pubWork/saunders_03_feedback.pdf)). Mirror reversal can require learning a new control policy ([Telgen et al.](https://pubmed.ncbi.nlm.nih.gov/25297103/)).

Proposed test with frozen network weights and no shared state between trials

- Randomize steering gains and delay, withhold them from the controller and use paired reefs. Start with open water. Reserve an axis reversal as a separate challenge.
- Compare the original route, continuous two-axis visual feedback and feedback with within-swim calibration. Match any initial probing commands across groups. Estimate turn response from command history and gyro observations, independently of visual target motion. Update the planner's rotation estimate at 20 Hz.
- Measure first-swim clean arrivals, contacts, time to halve angular prediction error and performance under unchanged controls. A better arrival rate with fixed corrective gains alone demonstrates feedback control. Evidence for adaptation requires improvement over that control on unseen mappings.

## Motor adaptation evaluation

Use a frozen snapshot from the detailed two-axis fish. Run paired moving-target navigation trials on four fresh seeds with normal controls, gains 0.7 and 1.4, delays of 50 and 150 ms, and a combined 1.3 gain with 100 ms delay. Use each reef across conditions. There are four independent layouts. Trial pairs within one layout are correlated.

Change only the pitch and yaw command channel before the nominal fin response. The controller has command history, sensed fin position, gyro and its existing planned route. No injected parameters enter the fish. Reset calibration at the start of every swim. Score the first of five consecutive correct estimates (exact delay and gain within 5%), angular rate error, arrivals within 0.6 m, contact-free arrivals, contacts and closest approach. Report normal controls separately. Retain existing defaults unless navigation improves reliably.
## Joint navigation and mandatory calibration

At 20 Hz the planner compares every heading with 1.6 m/s cruise, 0.8 m/s slow approach, active braking to zero and -0.9 m/s reverse. Evaluate on 12 new moving-target reefs from seed 108357221. Use the 141,808-sample pre-change controller with fixed cruise and mandatory adaptation for the reference. Compare arrivals, clean arrivals, contacts, distance, time and voluntary speed choices. Separate exploratory controls and escape reflexes. Keep the existing weak current unchanged.

Motor adaptation runs in every Pilot, including older checkpoints. Separate robot actuator calibration from vehicle dynamics. Estimate an actuator map with signed pulses, map normalized control requests to a feasible motor vector, and convert measured positions to equivalent feedback. For future hardware, validate sensor units, independent control authority, neutral trim, nonlinear response, dynamics and safe saturation on a bench. Tests of static allocation alone cannot establish physical transfer. A future flow study should separate water-relative motion from drift estimated against the reef.

## Coral crossing and predictive gaze

Use the 151,608-sample checkpoint for the navigation reference. Measure anticipation on an isolated Unreal crossing with the same reef and target path in both arms. Lock target motion and visibility labels out of the sensor stream. Compare gaze before reappearance, time until the sphere stays near gaze and time until a location-consistent visual detection. Keep the body unpowered for the initial visual test. See PROGRESS.md for the results.

Next test body-relative tracking during turns and translation, randomized target depths and sizes, disappearing targets, distractors, and changes of direction while hidden. Test steering to a predicted intercept separately against reactive steering. Measure interception time and coral contacts before enabling the new tracker in free swimming.

## Predictive free-swimming interception

Use the original 151,608-sample fish as the reference. Give the learner an additional short-term estimate from two stereo appearance examples at swimming distance. Integrate gyro and velocity in a local frame, fit transverse motion and steer toward the expected passage. Keep the original vertical clearance route, replanning of speed and angular adjustments, emergency recovery and mandatory motor adaptation. The new bearing and action must depend only on sensor history.

Use a separate free-swimming course with the same weak current, a coral trunk in the lane and a sphere crossing in either direction. The sphere keeps moving after crossing. Compare 12 matched swims for the reference, the trained checkpoint and the same trained weights with interception disabled. Count every swim in navigation metrics. Restrict exit-direction scoring to paired complete occlusions, since taking a different route can change blockage. Measure angular separation of 3D rays because pitch can be near vertical. Score the predicted bearing separately from physical gaze, which is limited to 22 degrees of downward movement. A clean arrival means within 60 cm without contacts.

## Stereo trajectory planning

Run the predictive swimmer with `--passage`. The option persists on resume. Keep the scheduler in charge of physical gaze, feed the compensated bearing to the world model, and replace the additional unconditional memory turn with an intercept score on candidate paths. Evaluate the same trained weights with `--legacy-intercept` to restore both former steering and gaze behavior. Do not infer a pure depth effect from this comparison.

### How the swimmer estimates distance

- The 256 px cameras have an 85 degree horizontal field of view, a 6 cm baseline and parallel axes. The focal length is 128 / tan(42.5 degrees), about 139.7 px. At neutral gaze a surface at axial depth Z produces a horizontal disparity d = 139.7 * 0.06 / Z. A 6 px match corresponds to 1.40 m. A 5 px match gives 1.68 m and 7 px gives 1.20 m. Depth uncertainty grows rapidly with distance.
- Every third control step, compare 9 by 9 grayscale patches on a 13 by 13 grid at 21 inverse-depth hypotheses. Rotate the camera baseline into eye coordinates using sensed gaze. Reject weak texture, high error, ambiguous matches, disparities below 3 px and the nearest search boundary. Accepted axial depths span roughly 0.44 to 2.79 m. Transform the points from the left camera to body axes, including its physical mount. Keep four scans in a local frame, integrating angular velocity and gravity-compensated acceleration via the pilot. Current, pose drift, repeated textures and moving surfaces can misplace points. The map assumes static surfaces, cannot reliably distinguish sphere from coral and leaves gaps. Missing points provide no extra penalty.
- Every 50 ms, the recurrent model scores 9 steering variants at cruise, slow, brake and reverse. For each of the 36 paths also simulate the learned thrust controller, motor lag, drag, angular response and forward motion for 24 steps (1.2 s). The projection approximates pitch and yaw independently and omits lateral slip and roll. Subtract a 15.2 cm enclosing radius from the nearest mapped distance at each path sample. Apply a soft penalty below 18 cm of remaining clearance.
- Estimate stopping travel in metres as |v| * (0.15 + 0.05 * delayTicks) + v^2 / (2 * 2). The first term budgets sensing, actuator response and the steering adapter's estimated extra delay as a proxy. The second assumes 2 m/s^2 braking. At 1.6 m/s this gives 0.88 m, or 1.04 m with two extra ticks. Neither delay nor deceleration is a measured braking guarantee. Penalize a predicted stop endpoint within 15 cm of a mapped surface after accounting for hull radius. This is a sampled endpoint check, not a continuous swept-volume guarantee.
- On a recognized sphere, intersect each sight line with a plane 6.8 m forward from the start, a rough prior from the sphere's apparent size. Fit transverse motion over up to ten observations and extrapolate 0.65 s. Compare predicted fish and target locations at that time. Reward improvement over the cruise reference only for paths without a stereo penalty, fading the score as observations age. The tracker can coast for 1.8 s. Unknown sphere sizes, radial movement and unexpected turns can invalidate the estimate.
- Execute one command and repeat. Motor adaptation and escape overrides remain active. Simulator geometry, target coordinates and blockage labels are excluded from the planner. Training uses progress and event labels, and disk rays are used only for evaluation.

## Plan for binocular depth and motion parallax

**Goal.** Estimate coral clearance and moving-target range independently from synchronized monochrome images, measured eye angles and body sensors. Keep the existing fish as the navigation reference. Start with recorded frames and frozen weights so a perception error can be isolated before it affects swimming.

### 1. Calibrate the two eyes

- Verify the left/right order, timestamps, lens projection, baseline and camera mounts in `LabMode.cpp` against `python/passage.py`. Pass the actual calibration to Python or reject unsupported lens, separation and toe settings. Associate each image with the measured pose at exposure, never the requested eye pose.
- At neutral gaze, axial depth in metres is Z = f B / d. With 256 pixels, 85 degrees horizontal field of view and B = 0.06 m, f = 139.7 pixels and f B = 8.38 pixel metres. At 1, 2, 4 and 6.8 m the expected disparities are 8.38, 4.19, 2.10 and 1.23 px. The present 3 to 19 px integer matcher misses much of the approach.
- For rotated eyes, project candidate points from one camera into the other using both calibrated poses. Triangulate in body coordinates. Retain axial depth, distance along the ray and position relative to the hull as distinct quantities.
- Test textured planes, branches and spheres from 0.25 to 8 m at neutral and extreme gaze. Include one-eye occlusion, textureless regions, repeated patterns and camera noise. Use known depths only to score the test.

### 2. Find correspondences and quantify uncertainty

- Compare the current matcher with a coarse full-field scan plus dense native-resolution patches around the target, obstacle edges and each likely travel corridor. Keep both eyes separate until after matching. Search closer than the current 0.44 m limit and include infinity as a competitor.
- Fit a subpixel minimum to neighboring match costs when the best match is unique and well conditioned. Cross-check by matching back from right to left. Reject inconsistent, occluded or low-texture matches. Preserve an unknown state.
- Return position, confidence, time and inverse-depth uncertainty for every accepted point. For small errors, depth uncertainty is approximately Z squared times disparity uncertainty divided by f B. At 0.25 px uncertainty this is about 3 cm at 1 m, 12 cm at 2 m and 1.38 m at 6.8 m. These are illustrative estimates. Measure the actual errors and coverage on held-out images before choosing cutoffs.
- First deliverable is a replay showing synchronized eyes, matched features, depth, confidence, and rejected areas, plus error and valid coverage by distance. Compare estimates at equal coverage to avoid rewarding an estimator that rejects difficult scenes.

### 3. Use swimming motion as a wider baseline

- Track static features across scans. Remove image rotation using eye encoders and gyro, including the camera mount offset when the body rotates. Estimate translation from short inertial integration corrected by stable stereo landmarks. Check reprojection residuals and reject inconsistent motion.
- Use the translation component perpendicular to the viewing ray for triangulation. A 20 cm lateral displacement gives about 4.1 px at 6.8 m for a stationary feature. Pure eye rotation adds no baseline. Forward motion gives little parallax near the image center.
- Fuse estimates in inverse depth, discount repeated correlated views, and increase uncertainty with pose drift and age. Compare stationary, pure rotation, forward and lateral swims under weak current. Only later try a small deliberate side movement when uncertainty matters and the existing map supports a safe maneuver.

### 4. Separate the moving target from coral

- Estimate the target bearing independently in each eye using matched appearance and silhouette. Distinguish the visible surface from the target center. Start with the familiar sphere and evaluate unknown sizes separately. Avoid matching a foreground coral edge to the sphere behind it.
- Keep a static obstacle map and a separate target position and velocity estimate with uncertainty. Use simultaneous stereo for the moving object. Temporal observations must account for both target and fish motion. Never treat target displacement as a static baseline.
- Replace the fixed 6.8 m plane in `interception.py`, including its fixed-range turn and expiry assumptions, once range is reliable. Fall back to bearing-only tracking when range is ambiguous. During full blockage predict a region of possible exits, expand uncertainty and check identity on reacquisition. Preserve foreground obstacles even where the remembered target overlaps them.

### 5. Validate before changing the swimmer

- Run in shadow mode and log estimated clearance, closest surface, target range, uncertainty and braking decisions alongside the existing 36 paths. Keep all Unreal truth channels isolated in the scorer. Check missed hazards, braking caused by the sphere and time per control step against the 50 ms budget.
- Freeze the controller, gaze schedule and motor adaptation settings across paired trials. Compare existing stereo, subpixel stereo, stereo with motion parallax and the separate target tracker. Keep the original fish as an additional reference. Score target bearing and range at reappearance, prediction coverage, contact-free arrivals, total arrivals, contacts, brake time and timeouts.
- Use separate tuning and evaluation reefs. Begin with 12 paired development swims, then at least 50 fresh paired reefs across several ranges, target speeds and occlusion durations. Report paired uncertainty. Require better clean arrivals without increased contacts or reduced arrivals on fresh reefs before promotion. Investigate ambiguous results with more seeds. Resume training on a separate checkpoint only after the frozen perception comparison.

### Stereo implementation status

The first two stages now have an isolated six-reef replay, three gaze settings, calibrated dense and sparse matching, left/right checks and an interactive confidence view. The optics come from the simulator and assume ideal pinhole projection. The next tests should cover moving swims, extreme close-ups, additional optics and repeated patterns. Check edge errors and false obstacle rates beyond 8 m before enabling sparse subpixel matching by default. Keep the separate target tracker unchanged until it can discriminate the sphere from coral.

### Motion parallax replay status

The first static-scene experiment compares two left-eye exposures 350 ms apart against simultaneous stereo on six reefs. See PROGRESS.md for results. The dense version remains offline. Next benchmark a sparse, variable-baseline implementation and correct inertial drift with static visual landmarks. Separate moving objects before applying temporal depth to target interception. Test on fresh seeds and instrument end-to-end latency before changing the default planner.

### Sparse visual-inertial control

Enable --odometry for school training or learned-only evaluation of a passage checkpoint. This selects sparse stereo and parallax, static landmark translation updates, and a learned sphere appearance detector with a transverse velocity fit. It takes precedence over --subpixel. School persists this flag. Existing runs keep their previous settings. Rendering labels never enter control. The 6.8 m familiar sphere plane is still a prior. This does not estimate independent radial motion or handle arbitrary objects.

Next measure longer turns and reacquisition where the target leaves the eye, check the performance of the static landmark filter on thin coral, and reduce the tail of controller latency. Profile Unreal capture and synchronization separately before claiming a 20 Hz wall-clock loop.

## Persistent sphere recognition after a climb

Use --reacquire on the school command or in learned-only evaluation with a stereo checkpoint. It enables odometry, keeps the original long-range detector and adds a separate near-view detector. Saved school checkpoints remember the setting. Use --no-reacquire for a control with the same weights. The default for older checkpoints is unchanged.

Keep a per-swim visual signature, estimate a search bearing from the last sphere position and damped lateral velocity in the odometry frame, and expire prediction after six seconds. Request bounded glances toward the expected bearing during descent. Keep forward vision between glances and preserve the escape override. Search four image scales and rank candidates by appearance, visual evidence and angle. Require two consistent observations in world coordinates within three steps before supplying a new bearing to the world model and terminal pursuit. A prediction on its own cannot confirm a visual return. Keep the original motor adaptation and collision planner active.

Evaluate the current checkpoint, frozen weights with recognition enabled and a separate resumed checkpoint on the same eight reefs. Reacquisition requires initial sighting, sustained loss, return and repeated accurate observations. Track contacts and clean arrivals on the full panel. A single familiar sphere cannot establish identity discrimination against multiple similar objects. Next separate gaze changes from pursuit and measure performance with distractors and different sphere sizes.

## Learned path attention and pursuit

The --decision option starts from a recognition checkpoint. The initial run reads the metrics.jsonl beside the checkpoint to learn an attention prior. Subsequent runs restore decision weights, Adam moments, exploration generator, update counters and recent examples. The --no-decision evaluation option restores the existing scheduler and terminal steering on the same world model. Keep the original checkpoints and their logs available.

Each fish chooses a priority every five control steps (250 ms in simulation). Path centers gaze and suppresses extra terminal steering. Watch aims at the target without extra terminal steering. Pursue can also use bounded terminal guidance after a stable observation. Existing search glances, escape, sensor-only motion compensation and adaptive motor control continue. The existing 36-trajectory planner keeps operating, including predictive alignment, with stronger clearance penalties and smaller intercept bonuses in path and watch modes. A priority describes the requested behavior. When vision is uncertain the fish can still be looking forward in any mode.

The shared 16-input network sees target bearing, angular velocity, confidence, age, size, eye pose, previous speed request, and the last map's clearance validity, clearance, stopping estimate, penalty, support and plan-change flag. A 24-unit tanh hidden layer feeds three prior logits and three short-term value estimates. Prior training uses upcoming observations and contacts only as offline supervision. Path is favored before contact or with weak evidence, pursuit during sustained sightings, and watch otherwise. Online regression predicts the chosen window's reward from progress, visual confirmation, contact and arrival. Only the background swimmer explores. Each fish keeps its own decision window. This contextual bandit estimates reward over one decision window.

Check the previous checkpoint, the resumed weights with decisions off and the resumed weights with decisions on using identical fresh reef seeds. Retain per-tick priorities, timing, verification of visual returns and contact-free arrivals. The user target is 51 ms at the 95th percentile from observation availability to command. Report Unreal's round trip separately.

## Attention during close approaches

Freeze world, motor and vision weights and use prior training swims to fine-tune the decision network. Treat strong fresh tracks with predicted hull clearance below 32 cm and impact in the next 16 ticks as examples for path inspection. This proxy cannot establish the identity of a surface or prove the sphere is visible. Check the policy against both original attention and decisions disabled on new matched seeds.

Separately replay calibrated camera pairs with 49 fixed sites or 49 sites selected by horizontal contrast. Measure both accurate near depths and false near surfaces, including an optional reverse match. Keep ground truth in offline scoring. Require evidence of better obstacle avoidance before changing the live stereo sampler.

## Body-relative opening perception

Use the stereo landmarks retained across four scans with visual-inertial compensation. For each of 36 candidate trajectories project landmarks into a local frame at the nearest of the first 16 future positions. Normalize by the 14 cm longitudinal, 3.6 cm lateral and 4.5 cm vertical half extents in Swimmer.cpp. Estimate clearance in four sectors, opposing spans, nearby sample support and minimum clearance. Sectors can aggregate different slices along a curved path. This is an approximation to the swept box, and sparse stereo can miss a surface.

The shared 8-24-12-1 network predicts contact risk over 0.8 simulated seconds. Train on noisy rectangular openings, then mix these examples with the recent swimming replay. Observed contacts label pending windows within one swimmer. Timeouts and arrivals censor unfinished negatives. Real labels describe a replanning policy following an initial action, not the outcome of following a fixed trajectory open loop. The scores are uncalibrated. Subtract nine times the risk from candidate utility while keeping the collision penalty, emergency escape and adaptive motor control. Skip the learned term without map points. Keep the sampler fixed.

Compare the current attention checkpoint against the resumed checkpoint with obstacle scoring on and off. Use matched fresh reefs and report arrivals, contacts, timing and changes of plan. Check synthetic gap discrimination separately from live navigation. A crossing test in a reef does not guarantee a swim between two known boundaries.

## Spatial memory and cognitive map

Each swimmer builds its own map relative to the starting pose. Use visual-inertial odometry and stereo landmarks only. There is no simulator transform in the map. The existing interception module still has a fixed task range prior. Spatial memory projects occupied endpoints and negative evidence along rays into tagged rolling grids. Read 5 cm cells to 1 m, 15 cm to 4 m and 50 cm to 12 m. Grid evidence has a five-second half-life in simulation. Treat unseen space as unknown. Avoid integrating the apparent disk of the near target when recognition has a measured bearing.

Create a place after moving more than 70 cm, reusing a previous node within 36 cm. Remember connections actually traversed, lengths, counts, escape locations and a compact set of surface points per place. Keep the graph even after local cells are discarded. Reset everything on a reef change. This first version uses estimated proximity for revisits. It has no visual loop closure or global correction of drift.

Augment the 36-trajectory planner with a soft clearance cost for up to 64 nearby surface estimates with repeated support and a cost for approaching previous escape places. Immediate stereo, target memory and motor adaptation remain active. Link information records route history for inspection and future routing. Automatic long-distance route search remains untested. The update logic is deterministic. Online learning updates the existing world model and attention controller.

Use --mapping --map-view during training for a synchronized view of the first fish. The viewer reads output snapshots with the actual left-camera image, two map projections and the selected plan. Scrubbing cannot affect the swimmer. The rendered views combine all depths and can superimpose points that are far apart in the missing dimension. Run python/map_view.py with the training folder to reopen. Add an HTML destination to export a self-contained replay.

## Active perception with a fixed stereo budget

Keep 33 distributed stereo sites for odometry. Every third tick place the other 16 in a 4 by 4 pattern projected into the selected body sector, adjusting each site within a small contrast search while avoiding grid duplicates. A small shared contextual bandit fits ridge regression to the change in evidence in the same world cells between scans. Its inputs include unknown space, alignment with the last intended route, gaze demand, measured patch contrast and sector identity. Five actions cover centre, left, right, up and down. Only the background swimmer explores. Gaze offsets are smaller while pursuing. Search, high pitch rate and escape suppress exploratory eye movements and discard interrupted credit.

The map confidence proxy is the mean of 1 minus exp(-absolute decayed evidence) over fixed probe fans from 1.15 to 2.35 metres ahead on the 15 cm grid. Unknown cells score zero. This measures the strength of the map's belief and does not establish that the map is correct. Check matched accuracy and navigation independently. Compare equal numbers of initial scans across controllers.

Use --active --decision --mapping --map-view to train and view sample placement. The green sites move and blue sites stay fixed. --no-active selects the original 49-site grid and gaze policy for comparison. Use python/bench_robot.py with a full diagnostic JSON and matching NPY to measure open-loop CPU control from recorded inputs without Unreal. The --bundle option writes a self-contained source and input archive for use with an installed Python environment.

## Map calibration against physics

Use an isolated offscreen slot 9 worker with -MapAudit and -SwimCrossing. Replay original images, eye angles, selected scan sectors and inertial measurements offline. Query Unreal blocking overlaps for boxes in metres relative to the fixed start at (0,0,450) cm. Exclude the swimmer and target. Physics labels remain on disk outside the sensor transport. An overlap anywhere in a box counts as occupied, even if a ray could pass through another part of that box. Position drift contributes to error.

Train a 14-24-12-1 occupancy network on prior swims using local evidence, age, relative range, scale, elevation and six-neighbour statistics. The original signed evidence w maps to 0.5 + 0.5 sign(w) (1 - exp(-abs(w))). The readout limits learned confidence to the original strength of evidence. It adjusts remembered surfaces for planning and display, leaving the ray fusion buffer, active sampling reward and immediate collision controller unchanged. Evaluate both maps on identical observations and compare independent swims with the planner using the new readout. Check fixed confidence and equal coverage. Preserve the current controller pending a demonstrated navigation gain.

## Adaptive spatial resolution and reinspection

Use --refine with a calibrated map, active gaze, stereo odometry and learned attention. Every stereo scan, rank recent low-confidence surface candidates within the forward view by confidence magnitude, age and distance to the swimming axis. Split up to six current 15 or 50 cm cells and retain the current inspection if it has fallen off that list. Recompute the eight 7.5 or 25 cm octants from the last eight stereo scans in the odometry frame. Each scan gives at most one vote per child, and unobserved children have no vote. The planner uses repeated occupied evidence as additional landmarks alongside the original stereo checks. Children use the original signed-evidence score. Their parent calibration model has not been fitted at those sizes.

Keep a selected location in the estimated world frame for up to 12 ticks. Redirect the 16 movable sites and add bounded eye motion as swimming translates the camera. The body planner continues handling swimming without a dedicated sidestep. A change in viewpoint requires 12 cm of estimated translation and a 3 degree bearing change. Separately count a stereo return within one parent width at the second view. This is a local support check and does not establish exact surface correspondence. Suppress inspection for escape, target search and fast pitch. Never give the sector learner credit for a forced glance. The subdivision and inspection rules are fixed while world, attention and sector weights continue training.

Audit the main grids at the same five times and resolutions. Report measured children separately against Unreal overlaps at the finer scale. Compare these estimates with assigning each child the original parent estimate for the same camera input. Changes in the set of observed voxels across independent swims limit direct comparison. The matched navigation panel includes both retrained modes to isolate the effect of enabling inspection.

## Lateral inspection with pectoral fins

Build with .\build-school.ps1. Use --lateral with --refine and the calibrated active mapper in school.py or eval_fovea.py. Use --no-lateral on the same checkpoint to disable the fin controller. Old checkpoints default to disabled. The simulator keeps four original motor inputs. In the school command packet, FIN1 carries gaze like AIM1 and adds signed pectoral demand at offset 124. The worker acknowledges FIN2 in that slot. Study workers retain SKIP and legacy gaze has zero lateral demand. In manual play Z moves left and C moves right after rebuilding.

A paired stroke applies up to 1.55 N at the hull center along local Y. This is a design assumption for the simulator. The model includes drag, weak current, 90 ms motor response and no additional yaw torque. The fin mesh follows the command. This does not simulate individual blade hydrodynamics. The 24-step geometric planner includes predicted lateral speed and coasting in every candidate path. The learned world model still takes speed, pitch and yaw commands. The pectoral controller is a separate feedback rule. Steering adaptation remains enabled.

After 18 startup ticks, check every third tick for an active uncertain cell. Prefer the side opposite the cell's horizontal offset and check both recent stereo points and occupied memory for clearance. Block the maneuver if neither side passes. A scan can request up to ten 50 ms strokes with a 24 tick minimum gap between starts. Project displacement and velocity onto the initial right axis and taper thrust approaching a 14 cm displacement including estimated coasting. Pursuit, loss of inspection and obstruction suppress thrust. Escape takes priority even when selected after planning. The map replay displays the direction and signed estimated displacement during a stroke and subsequent coasting.

Use score_sidestep.py ON OFF --checkpoint python/runs/geo-cal1/latest.pt --audits BASE_LABELS ON_LABELS OFF_LABELS for the paired audit. The body displacement window starts at each enabled inspection maneuver and spans up to 18 ticks in both swims. Positive means travel toward the requested side. Each arm uses its own initial right vector. The measured perpendicular camera baseline also includes forward swimming and rotation of the offset camera. Only inspect.direct counts a second viewpoint during active inspection. Offline geometry checks pair standard cells by reef, tick, center and size and check label agreement. Interpret common cells alongside all observed cells because selecting only common locations can exclude new observations.

## Planned experiment — keep the same reef patch in view through a fin stroke

The fin checkpoint school-1798412186426060900 added a median 10.7 cm of sideways travel in 11 matched windows. Only one of seven second views had a nearby stereo return. Test whether inspection ends too early, whether the patch leaves stereo overlap, or whether the matcher cannot recognize it. Keep this checkpoint frozen for the first comparison.

1. Diagnose the missed returns. Replay the 11 windows with the original stereo frames, measured eye angles and odometry. Plot gaze error, time of last directed scan, lateral displacement, camera motion perpendicular to the original sightline, and match confidence. Separate lost gaze, insufficient translation, occlusion, weak texture and safety interruptions where the evidence permits. Leave ambiguous cases unclassified.
2. Coordinate Inspect, Look and Sidestep. Store the chosen cell, original eye position, bearing and a small image patch. Reproject the cell into both eyes every tick using measured pose. Keep directing adaptive samples through coasting without extending the thrust window. Start with a maximum of 18 ticks from stroke onset. Give escape, collision risk, pursuit, search and rapid pitch priority. Release fixation on timeout, excessive pose uncertainty or loss of stereo overlap. Preserve motor adaptation and the fixed safety samples.
3. Verify the second look. Initially test 8 cm of perpendicular camera travel and 3 degrees of bearing change at a stereo scan. Log the fin-directed component separately. Require a consistent image correspondence, stereo depth and reprojection before counting a matched surface. Distinguish a nearby return from a verified match. Treat failed matching as unknown. Fuse each scan once and cap repeated evidence. Test rotation alone, drift, occlusion, repeated textures, left and right strokes, cancellation and reset. Display fixation, coasting and confirmation in the replay.
4. Run a frozen comparison. Use the previous eight reefs for debugging. Compare fins off, existing fins and coordinated fixation with identical weights, moving targets, weak current and matched seeds. Keep the existing terminal conditions and input resolution. If timing is the limiting factor, tune the delay on development reefs only. If correct fixation still yields poor matches, improve correspondence before extending dwell time.
5. Resume training only after the safety checks. Fork equal-budget control and coordinated runs from the fin checkpoint with matched training seeds. Keep forced inspections out of the gaze learner's reward. Evaluate on at least 32 fresh paired reefs and extend the panel if strokes are rare. Reserve simulator geometry for offline scoring. Preserve both checkpoints and export the paired replay.
6. Decide using verified matches per attempted stroke, occupied fine-cell recall, false-free errors, coverage, common-cell Brier score, clean arrivals, contacts, target reacquisition and p95 control time. Report raw counts and paired uncertainty by reef. Keep the controller experimental unless better second looks improve obstacle mapping without sacrificing navigation or safety. Retain the 51 ms p95 target and profile scan ticks separately.

## Coordinated inspection controls

Use --coordinate with --lateral --refine in school.py or eval_fovea.py. The checkpoint stores the flag. Existing checkpoints stay unchanged and --no-coordinate disables the coupling. An inspection gets nine ticks to acquire a cell. The controller aims both conjugate eyes at the estimated patch, projects it into the measured parallel stereo rig, and asks for lateral thrust only within 28 pixels of center. The estimated patch may move to a measured surface inside the cell before onset. One of the 16 movable stereo sites follows that fixed anchor. All 33 safety sites remain. The audit replays the pin that was active when the scan was taken.

Keep projecting the anchor while coasting, for up to 18 ticks from onset. The fin controller retains its ten tick thrust limit, motion feedback and obstruction check. Cancel gaze on priority changes, invalid stereo overlap or three scans with fewer than three tracked landmarks. Report a changed viewpoint at 8 cm perpendicular camera displacement and 3 degrees of bearing change. An endpoint within a parent width is weak support. Require texture, correlation at least 0.78 on a 9 by 9 patch, depth proximity and a 3 pixel binocular reprojection check for the stronger match label. The matcher is diagnostic. Fuse ordinary stereo observations once and never convert an unmatched patch into a free-space vote. These rules are fixed while the existing learners train.

Use fixation_view.py EVAL_FOLDER OUTPUT.html for the recorded stereo clips. score_fixation.py accepts paired evaluation folders and optionally --attribution FILE. Use --checkpoint python/runs/geo-cal1/latest.pt with label folders instead for common-cell metrics. The scorer uses each stroke's initial cell center for both controllers and pools ticks where that cell stays selected. Short and abandoned attempts matter when interpreting the distribution.

The raw physics counter includes goal touches. Build the separate logging worker with .\build-school.ps1 -ContactAudit. Use contact_replay.py CHECKPOINT NEW_OUTPUT EVAL_FOLDERS... on nominal crossing runs with the same body. Isolated slot 6 replays the recorded sensor and command histories with exposures disabled, checks the distance trajectory, arrival and counts, then labels each reproduced impact by the actor hit. Escape overrides and extra actuator delay require saved motor outputs and are rejected. This attribution is for offline scoring only. The training reward still uses all contacts. Separate goal touches from penalties before interpreting clean-arrival gains in later work.

## Learned surface correspondence

The local stereo descriptor takes 11 × 11 grayscale samples, centers and scales them, applies 64 hidden units and returns a normalized 32-value vector. fit_descriptor.py trains a shared encoder with contrastive loss, separate from navigation. Positives are projections into earlier views checked for visibility against the isolated Unreal depth and pose logs. Negatives include features shifted two to five pixels and other sampled patches. Training excludes the sphere and restricts depth to 0.6–8 m. These are static scene samples with no semantic coral labels.

Pass --descriptor-weights PATH to school.py to attach a frozen descriptor. Resumed checkpoints store the weights. eval_fovea.py can override them with --descriptor-weights, require them with --descriptor or disable them with --no-descriptor. A local descriptor.pt beside evaluation traces allows audit_map.py to reproduce descriptor updates. No depth or pose labels enter the pilot.

After the original stereo and visual odometry update, search 13 inverse-depth candidates along the projected line in the previous keyframe. Require static texture, enough parallax, plausible disparity, an interior peak above 0.80 with at least 0.09 margin over competing peaks and a bounded correction. Apply 70% of the disparity correction. Leave uncertain samples at the original estimate. Use the learned feature for comparison during coordinated fixation as well. The local descriptor is independent of sphere identity and is not a whole-object classifier.

## Recognition-only pilot

[Multi-view reef object recognition](REEF_RECOGNITION_PLAN.md) covers the dataset, isolated training, split by geometry, angle evaluation and observation-only replay. Train only the new recognition component in that experiment.

The expanded comparison is complete. Next evaluate [matched surface appearances](REEF_APPEARANCE.md), tire-like distractors and individual recognition regressions before considering navigation integration.

Matched surface training and evaluation completed. Investigate unfamiliar-object rejection across lighting and surface variations before any planner integration.

## Next recognition experiment

[Landmark identity under appearance changes](REEF_IDENTITY_PLAN.md) starts with frozen cross-appearance retrieval, followed by controlled recognition-only training and observation-only replay.

## Navigation with object classification

Identity comparison complete. Use the frozen observer package for navigation diagnostics. Prioritize the two missed moving-sphere crossings and the 51 ms latency goal. Leave identity map writes disabled.
Preserve school-1798431570914732100 as the predictive pursuit reference for the GPU retinal experiment.

## GPU retinal projection

The [stereo retinal experiment](RETINA.md) includes the original sensor, the original foveated baseline, and GPU-warped stereo. Keep the predictive reference and the initial visual training checkpoints separate. Tests should include fine low-contrast openings at the edge of visibility, unpredictable target emergence, negative trials without a sphere and off-axis small obstacles. Before adopting a new default, compare calibrated precision and coverage, failure cases, repeated independent training runs and timing under a fixed hardware load.

## Native stereo and recognition

[Challenge pilot complete](NATIVE_RETINA.md). Keep the default fish. Isolate native stereo and train the visual detector across retinal eccentricities before the next navigation decision.

## Paired recognition

[Five detectors and the independent reef classifier comparison](PAIRED_RECOGNITION.md) completed. Prioritize small, off-axis, occluded targets in real swim sequences and calibrate warped classifier rejection on additional unseen reefs before enabling new weights for navigation.

## Temporal recognition

[Recognition-only replay](TEMPORAL_RECOGNITION.md) completed. Check full control latency and closed-loop tracking on independent swims before changing steering defaults.

## Full control loop integration plan

The goal is to improve collision-free moving-sphere interception with the [temporal recognizer](TEMPORAL_RECOGNITION.md) while keeping the existing controller as the default until a live comparison passes. No policy training during this experiment.

### 1. Establish the baseline and timing budget

- [x] Pin school-1798433936357327900/latest.pt and temporal-1/best.pt, worker build, optics, current strength and evaluation settings in a run manifest. Freeze learned weights and keep online motor adaptation enabled in every arm.
- [x] In python/eval_fovea.py measure observation to action issue (control_ms), simulator-inclusive cycle_ms, recognition, odometry, mapping and planning separately. Report median, p95, p99, fraction over 80 ms and steps/s on the same hardware. The standalone 22.2 ms p95 is not a full-loop measurement.
- [x] Reserve six development reefs and 30 untouched test seeds, ten per challenge (46 cm sphere, narrow opening, foreground occluder). Exclude every earlier training, calibration and replay seed. Balance crossing directions and lock the test manifest before tuning.

### 2. Add an opt-in shadow path

- [x] Add tracker modes current, shadow and temporal to evaluation and school configuration. Keep current as default. Require matching warped optics and checkpoint metadata when explicitly enabled. Load weights once and isolate history by fish. Reset on episode boundaries, worker restart and frame discontinuity.
- [x] In Fish.look in python/school.py capture the raw stereo G8 pair before rectification. Run TemporalRecognizer.detect once per tick. Its output is already in calibrated rectilinear pixels. Keep existing rectified stereo, mapping and reef classification unchanged.
- [x] Log frame ID, candidate, confidence, accepted source, rejection reason, track age and timing. Keep simulator geometry and blockage in offline scoring only. On a fixed replay verify identical legacy commands with shadow on and off, streaming parity and no history leakage between fish.

### 3. Connect sightings to pursuit

- [x] During the far approach, arbitrate one observation per tick before Odometry.target in python/odometry.py. Start with the saved 0.626 threshold. Keep motion consistency and existing range-prior gates. Fall back to the current detector on abstention or invalid input. Resolve conflicting candidates before mutating track state. Never infer range from confidence.
- [x] During close pursuit in python/reacquire.py, use the temporal center to rank local image candidates. Retain measured radius, template, angular consistency and multi-frame confirmation. Keep the original search available on disagreement. Require current image evidence for a new lock, particularly after a full occlusion.
- [x] Feed accepted bearings through existing interception memory, gaze, planner and motor controls. Keep predicted bearings distinct from sightings. Preserve obstacle clearance, braking, reverse, escape priority and mandatory adaptation. Test full blockage, sudden turns, conflicting sightings, missing frames and resets.
- [x] Reject stale results and log fallback frequency. If the full loop misses budget, profile duplicate detection work and CPU threading first. Revalidate replay and timing after any optimization. Avoid skipping frames silently because this changes the temporal window.

### 4. Run a paired live trial and decide

- [x] Use development reefs for current, shadow, then temporal control. Watch one fish with confidence, source, predicted versus confirmed bearing, gaze, contacts and timing displayed. Verify transitions through loss and reappearance. Freeze settings before opening test results.
- [x] Run current and temporal on the same 30 fresh seeds in alternating order, one fish at a time. Closed-loop paths will diverge. Compare by seed and report paired wins, losses and uncertainty at the swim level. Keep failures and timeouts. Report actual partial and full blockage exposure per arm.
- [x] Primary measure is arrivals without obstacle contact per attempted swim. Also compare arrivals, swims with contact, contacts per swim, time to intercept, acquisition delay, sustained reacquisition after occlusion, missed returns, false locks, 8-degree recall and 4-degree accuracy. Report small targets and partial occlusions separately. Count unrecovered episodes explicitly.
- [x] Promote only with a higher clean arrival rate with a positive paired 95% confidence interval for the improvement, no increase in contact or fully hidden false-lock rates, and control p95 at most 80 ms. Check each challenge for regressions. If inconclusive, retain current and gather additional independent swims before deciding. If slower or less safe, switch back to current without touching saved weights.
- [x] Save commands, manifests, per-swim traces and results in PROGRESS.md.
- [ ] Benchmark concurrent fish separately before resuming parallel navigation training.

[Results and reproduction](TRACKER_TRIAL.md). Original 51 ms results preserved. Revised 80 ms p95 passed. Keep the original tracker until the clean-arrival advantage is reliable. Four directional reef families passed collision sweeps. Next, expand the early route choices beyond the two climb profiles.

## Eight-direction navigation

[Eight-way training and paired evaluation](DIRECTIONAL_NAVIGATION.md) complete. Keep the learned route checkpoint opt-in for these reefs. Test different distances, multiple passages and less predictable target trajectories to separate visual pursuit from range priors.

## Multi-opening reefs and interception

[Multi-opening results](MULTI_REEF.md) cover wandering, structured paths and stationary first-touch trials. Next follow the [interception plan](INTERCEPTION_PLAN.md) for sensor-based movement vectors, speed changes and optional timed contact.

## Interception follow-up

Keep the current multi-opening fish as reference. See [paired results](STEREO_INTERCEPTION.md) and the [performance plan](CONTROL_PERFORMANCE_PLAN.md). Profile the stereo and spatial fusion refresh first. Measure any pipeline change against frozen recordings and closed-loop trials before deployment.

## Control budget

See [CPU control results and reproduction commands](CONTROL_PERFORMANCE_RESULTS.md). All 32 live condition and checkpoint combinations met the 80 ms control p95 goal. The current fish kept 10/30 unseen moving arrivals. The interceptor changed from 11 to 10. Keep the optimized path opt-in pending further live repeats and investigation of tail latency.
