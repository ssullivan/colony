# Closed-loop sphere tracking and directional reefs

Keep the current controller as the default. The temporal controller reached two more goals and had one more obstacle-free arrival in 30 pairs. It improved partial-occlusion recall, but the difference in clean arrivals is too uncertain for promotion. Both controllers met the revised 80 ms p95 processing budget. This was a frozen-policy evaluation. No navigation training was resumed.

The 80 ms rule was adopted after the trial. The original 51 ms manifest and score.json are preserved alongside score-80ms.json. The score uses observation-to-command latency. It excludes camera exposure, simulator stepping and physical actuation. The 50 ms simulated timestep and the six-tick recognition history are unchanged. The strongest concentration of temporal overruns was on stereo update ticks, which account for 140 of the 155 ticks over 80 ms. Profile staggering the map update and route scoring before adding more concurrent fish.

## Held-out results

| Metric | Current | Temporal |
|---|---:|---:|
| Arrivals | 23/30 (76.7%) | 25/30 (83.3%) |
| Arrivals without obstacle contact | 23/30 (76.7%) | 24/30 (80.0%) |
| Swims with obstacle contact | 6/30 (20.0%) | 6/30 (20.0%) |
| Obstacle impacts | 9 | 8 |
| Goal impacts | 9 | 10 |
| Steps | 5539 | 5474 |
| Missing frame resets | 0 | 0 |
| Live recall within 8 degrees | 1593/2336 (68.2%) | 1875/2592 (72.3%) |
| Within 4 degrees | 1555/2336 (66.6%) | 1826/2592 (70.4%) |
| Partial occlusion recall | 175/400 (43.8%) | 216/343 (63.0%) |
| Fully hidden sightings | 57/641 (8.9%) | 28/560 (5.0%) |
| Swims with a sighting | 28/30 (93.3%) | 30/30 (100.0%) |
| Median first sighting, ticks | 84.0 | 0.0 |
| Median successful interception, seconds | 8.05 | 8.10 |
| Sustained recoveries / opportunities | 14/19 | 25/29 |
| Median recovery, ticks | 2.0 | 3.0 |
| Ticks beyond 80 ms | 81/5539 (1.5%) | 155/5474 (2.8%) |
| Ticks beyond 51 ms | 1332/5539 (24.0%) | 2195/5474 (40.1%) |
| Average steps per second within swims | 14.78 | 12.91 |

Temporal won 2 paired reefs, lost 1 and tied 27 on obstacle-free arrival. The difference was +3.3 percentage points with a paired 95% bootstrap interval of -6.7 to +13.3.

### Challenge breakdown

| Metric | Current | Temporal |
|---|---:|---:|
| 46 cm sphere clean arrivals | 8/10 (80.0%) | 9/10 (90.0%) |
| 46 cm sphere swims with obstacle contact | 1/10 (10.0%) | 1/10 (10.0%) |
| 46 cm sphere obstacle impacts | 1 | 1 |
| 80 cm opening clean arrivals | 5/10 (50.0%) | 6/10 (60.0%) |
| 80 cm opening swims with obstacle contact | 5/10 (50.0%) | 4/10 (40.0%) |
| 80 cm opening obstacle impacts | 8 | 6 |
| Foreground coral clean arrivals | 10/10 (100.0%) | 9/10 (90.0%) |
| Foreground coral swims with obstacle contact | 0/10 (0.0%) | 1/10 (10.0%) |
| Foreground coral obstacle impacts | 0 | 1 |

### Milliseconds per tick, median / p95 / p99

| Metric | Current | Temporal |
|---|---:|---:|
| Control | 38.7 / 67.4 / 85.4 | 47.8 / 75.1 / 90.1 |
| Simulator-inclusive cycle | 63.2 / 95.3 / 117.6 | 73.5 / 104.1 / 122.1 |
| Temporal inference | 0.0 / 0.0 / 0.0 | 22.1 / 28.4 / 33.6 |
| Wait for temporal inference | 0.0 / 0.0 / 0.0 | 6.9 / 9.9 / 12.0 |
| Odometry and legacy recognition | 7.8 / 18.2 / 22.6 | 8.1 / 18.2 / 21.8 |
| Reef recognition and mapping | 0.3 / 16.5 / 20.9 | 0.3 / 16.3 / 20.6 |
| Route and planning | 16.4 / 22.9 / 31.1 | 16.4 / 22.5 / 29.2 |

| Metric | Current | Temporal |
|---|---:|---:|
| Stereo update ticks over 80 ms | 62/1856 (3.3%) | 140/1833 (7.6%) |
| Stereo update median / p95, ms | 55.3 / 75.1 | 63.5 / 83.9 |
| Other ticks over 80 ms | 19/3683 (0.5%) | 15/3641 (0.4%) |
| Other median / p95, ms | 35.4 / 48.5 | 44.3 / 57.3 |

### Promotion checks

- Positive lower confidence bound failed
- No increase in obstacle-contact rate passed
- No increase in fully hidden sighting rate passed
- Control p95 at most 80 ms passed

# Temporal recognition in closed-loop swimming

## Method

The opt-in tracker uses the frozen weights in python/runs/temporal-1/best.pt with the school-1798433936357327900 controller. Vision uses 1024 source textures, 256-square warped stereo G8 observations, 85 degree FOV, 6 cm baseline, 0.25 center scale and cubic falloff. Gaze, motor adaptation, the world model, spatial map and the escape controller remain active. All network weights remain fixed.

Each fish has a separate history. Fish.look submits the raw stereo pair to a CPU worker while the existing vision and gaze computations run. Odometry joins the same tick's result before target selection. A reset or skipped acknowledgment clears history. The temporal head sees images only. The returned center is already rectilinear. It must clear the saved confidence threshold and the far track's geometry and motion checks. If the legacy detector agrees within eight pixels, keep its refined center. During close pursuit a temporal cue can boost a candidate by up to four score units. It cannot create a near detection or supply a radius. The existing template checks, confirmation, memory, obstacle avoidance, reverse and escape logic remain in place.

Use `--tracker current` for the original behavior, `--tracker shadow` for passive measurement and `--tracker temporal` to enable steering. Both school.py and eval_fovea.py accept these options and `--tracker-weights`. A newly trained checkpoint records the mode and weights path and digest. The original school checkpoint defaults to current. Evaluation alone supports development and paired trial modes.

## Controls and reproducibility

The development run used six seeds with all three arms and synchronous recognition. The held-out run overlaps recognition with the first stages of control. On fixed replay of the first development swim, all 164 commands (four motors, both eye angles and lateral input) matched exactly between current and shadow. Temporal steering changed 159 commands. On the six development reefs all three arms reached five goals without hitting obstacles and hit an obstacle on one swim. These six runs are excluded from the primary comparison.

The main trial uses 30 independent seeds absent from the 277 previously logged evaluation seeds checked. Each challenge has five crossings in each direction. Current and temporal alternate which goes first, using the same worker and the same seed per pair. The simulation is in lockstep. The two controllers may choose different paths, so their visibility and occlusion exposures differ. The primary unit is a paired reef. Timing samples and video frames are correlated. The confidence interval uses 20,000 paired bootstrap resamples of the per-reef difference in clean arrivals. The comparison is specific to the moving-sphere crossing task.

### Contact audit

The simulator's per-swim hits and the raw evaluator's clean field include goal sphere impacts. Use score_tracker.py for obstacle-only results. It assigns COLONY_IMPACT events to the preceding CORAL_SCORE observation, checks the counter after every step and fails if any impact remains unattributed. A clean arrival means the sphere was reached within the trial limit without an obstacle impact. The engine debounces contacts for 0.2 seconds. Timeouts stay in the denominator. The controller's sensor stream is unchanged.

### Timing and visual metrics

Control time runs from the start of Fish.look through motor command preparation and trace capture. Cycle time also includes the simulator exchange. The monitor publishes after the measured cycle. Recognition runs concurrently, so its duration cannot be added to the other stages. Wait is the portion spent joining the result. Mapping time includes reef recognition and spatial updates. Every third tick runs stereo updates, starting on tick zero. The original 51 ms acceptance criterion applies to control p95.

Visual scoring follows score_reacquire, counting live observations before tick 40 and confirmed sightings thereafter. The target center must lie inside the four-pixel margin with at most 256 of 512 coral probes blocked. Partial means 1 through 256 blocked. Fully hidden calls are live sightings when all 512 probes are blocked. Predictions alone do not count. Recovery requires a prior hit, at least six invisible ticks, then two hits within three ticks. Delays use 50 ms simulation ticks. Report medians only among successful events.

## Commands from D drive project root

```powershell
$python = '.venv\Scripts\python.exe'
$policy = 'python/runs/school-1798433936357327900/latest.pt'
& $python python/eval_fovea.py $policy --learned-only --swim-crossing --challenges --first 1032000000 --count 6 --slot 8 --tracker development
& $python python/replay_tracker.py python/runs/fovea-eval-1798462742723708300/gaze-0-current.json $policy
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798433936357327900/latest.pt --learned-only --swim-crossing --challenges --first 1134000000 --count 30 --slot 8 --tracker paired --watch-tracker
& $python python/score_tracker.py python/runs/fovea-eval-1798463118508863700
```

Use the newly printed directory when rescoring a rerun. In a second PowerShell window run `.venv\Scripts\python.exe python/tracker_view.py 8` to see both eyes during a trial with --watch-tracker. The viewer shows the same estimated center bearing on both images, without a stereo disparity adjustment. The diagnostic stream is separate from the simulator's control interface. The viewer was opened partway through the main run. For live monitoring its hit count includes goal contacts.

- Development traces in `python/runs/fovea-eval-1798462742723708300`
- Primary manifest, controller and original worker digests, per-frame logs, stereo recordings and score.json in `python/runs/fovea-eval-1798463118508863700`
- The development command now uses the same overlapped implementation as the primary trial. Its timing will differ from the original synchronous development run.

## Directional reef curriculum

All 60 trajectories selected the longer climb at tick six. Fish.route uses one of two scripted climb and dive schedules. The long one starts its descent command at tick 67 and its scheduled turn at tick 104. Pursuit.guide defers terminal visual steering until six ticks later. The planner and pectoral controller can still make smaller adjustments. In the first 40 ticks, median peak vertical displacement was about 1.29 m versus 0.12 m lateral in both arms, using visual-inertial estimates. The climb bias limits the experiment's relevance to free choice of route.

The opt-in `--directional-reefs` option in school.py and eval_fovea.py enables moving-sphere crossing and substitutes a physical ridge with one opening. Use it separately from --challenges. Seed modulo four selects up, dive, left or right. A different seed bit controls crossing direction. Openings vary from 116 to 144 cm wide with centers displaced 125 to 145 cm from the approach line. The body must move through the passage. Direction labels and collision sweeps stay in Unreal's log and never enter policy observations.

The school worker was rebuilt after the 30-reef run. In 32 resets, eight per direction, exactly one of four candidate two-segment routes cleared an 18 cm radius sphere sweep from the spawn to the far side, and the straight route was blocked in every case. The sphere encloses the fish's collision box. This verifies clearance against Unreal physics along those paths. Dynamic maneuverability and learned route selection remain untested. Next, give the route policy early up, dive, left and right choices and test with independent seeds before promoting weights.

```powershell
.\build-school.ps1
.venv\Scripts\python.exe python/directional_reefs.py --count 32 --first 1248000000
.venv\Scripts\python.exe python/eval_fovea.py python/runs/school-1798433936357327900/latest.pt --learned-only --directional-reefs --first 1256000000 --count 8 --slot 8 --tracker paired
```

Raw stereo arrays and the four-view contact sheet are in `python/runs/directions-1798464187768823700`. The third command is a suggested separate pilot for the existing controller.
