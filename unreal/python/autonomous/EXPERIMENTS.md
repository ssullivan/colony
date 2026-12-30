# From teacher corrections to independent swimming

Start with the [Phase 1 cache and weights](TRAINING.md). The commands use the existing local recordings. Substitute fresh output names for a second run. Use one Unreal worker at a time. The ordinary launch command is still the rollback path. None of these scripts rewrites the teacher, World or an earlier student checkpoint.

## One independent tick

Read [Independent.step](runtime.py) first. The stereo cameras supply two current images. World also expects a pair from four ticks ago to help it see motion. The encoder combines images with body measurements and measured eye angles. The teacher's extrapolated target position is absent, including inside World.

The recurrent network remembers past exposures. Its actor requests pitch and yaw rates in radians per second, a speed in meters per second and whether to glide. Its critic estimates success. The optional gaze network asks the eyes to turn in degrees. The normal independent path centers the eyes.

A sensor-driven retreat can override the request. The pilot turns the applied request into four motor commands. Course holding controls the side fin. The next memory update sees the previous applied request, sent motors, fin and the new measured response. This distinction matters when the water delays a motor. The pilot gets no future route. A new swim clears all these histories.

The independent runner retains stereo frames, actions, measured responses and timestamps by exposure. It writes only between swims. After the worker closes, [live.score](live.py) matches commands to recorded physical contacts. The bridge's distance reward is ignored. A fish can pass close to a torus through its hole without touching it.

## Transfer in stages

Run the following from the project root. The three transfer modes still use the teacher harness. Use them for training and diagnosis. Only the independent runner below deploys the small World export and motor weights alone.

~~~powershell
.\rotate.cmd Local\assist-drive --first 27951312 --repeats 1 --controller student --student-weights python/runs/phase1-1/recurrent.pt --transfer drive --experience --varied-water
.\rotate.cmd Local\assist-joint --first 27951208 --repeats 1 --controller student --student-weights python/runs/phase1-1/recurrent.pt --transfer joint --experience --varied-water
.\rotate.cmd Local\assist-correct --first 27951268 --repeats 1 --controller student --student-weights python/runs/phase1-1/recurrent.pt --transfer corrections --experience --varied-water
~~~

| Mode | Who decides | What to check |
|---|---|---|
| drive | Teacher heading and gaze, student speed and glide | No drive replacement before escape |
| joint | Student heading and drive, existing tracking and gaze | No route, launch scheduler, candidate scoring or pilot preview |
| corrections | Student movement, teacher gaze and a separate teacher suggestion | Only the executed request enters next-step history |

The assisted training command below uses the existing fresh recordings. Reusing their seeds for additional training runs will correctly trigger the overlap check. For new collections choose new generator seeds. Never train on a pilot panel. The optional flag **--absolute-steering** removes the direct addition of the previous turn to the predicted turn. The network can still learn continuity from its history.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$data = '../Local/phase1-sequences-1'
& $py -m autonomous.corrections $data runs/new-student ../Local/phase2-assisted-drive-1 ../Local/phase2-corrections-1
& $py -m autonomous.live runs/school-1798556952534389800/latest.pt ../Local/phase2-teacher-1 runs/new-student/world.pt
$world = 'runs/new-student/world.pt'
$fish = 'runs/new-student/corrected.pt'
~~~

The export reads the original checkpoint once. It checks the exact World and optics, drops the Lead tracking branch and records the body, surge and course file hashes. The saved student must match this World. The independent path creates no teacher planner, recognition map, pursuit controller, launch scheduler or route selector.

## Learn from outcomes

Continue in the python directory. Each collection gets its own output directory. Change the training seed to collect a new series. Longer runs progress from stationary, crossing and temporarily obscured targets to rotating, moving and obstructed targets. Each new stage retains the earlier lessons. Use **--through reef --rounds 4** for all stages.

~~~powershell
& $py -m autonomous.reinforce $world $fish $data runs/new-rl ../Local --seed 892130 --through moving
~~~

Proximal policy optimization (PPO) compares the probability of each sampled action before and after a small update. It clips the incentive to make a large change. The complete sequence reproduces the old probabilities before the first update. The fish samples continuous movements inside the physical range and separately samples whether to coast. Forced retreats train the critic only. During multiple rounds an additional imitation loss fades to zero.

An early lesson rewards first contact anywhere. The later paint cue requires first contact within 180/7 degrees of the mark. All other outcomes earn zero. A real deadline ends the return. A deliberately shortened training prefix can use the estimated value of the next observation. A long wait carries no penalty. Motor effort and requested speed remain diagnostics.

## Forecast and compare alternatives

~~~powershell
& $py -m autonomous.dynamics $world $fish $data runs/new-forecast runs/new-student/assisted.pt ../Local/ppo-892130-0-open/swims.pt
& $py -m autonomous.gaze $data $fish runs/new-gaze
~~~

World advances its original 64 numbers through a proposed movement. [Forecast](foresight.py) adds a learned adjustment for glide and delayed motor response. Its separate transition predicts the student's next memory. Only that predicted memory goes to the critic. The event head estimates continuation, painted contact, off-mark contact, deadline and obstacle contact. A trajectory ending now receives no future value.

The training command measures 1, 4, 8, 12 and 24 tick errors. If a four-tick forecast fails to beat simply remembering the current state on development data, it disables imagined training and live lookahead. Otherwise it creates a separate actor with short imagined updates anchored to real demonstrations. The online comparison scores eight proposals together. It keeps the unused portion of the previous winner as one candidate on the next tick. Neither experiment changes PPO's collection.

Gaze is an isolated experiment with frozen body control. It learns eye angles and auxiliary estimates of visible bearing, angular motion and confidence. Teacher tracks are labels only. Losing a visual measurement must not turn the teacher's extrapolation into a fresh detection. The gaze model is tied to the exact memory checkpoint that produced its training inputs.

## Repeat a pilot and verify commands

~~~powershell
& $py -m autonomous.evaluate $world $fish ../Local/new-panel --teacher ../Local/paired-teacher-1 --others imitation runs/phase1-1/recurrent.pt --others rl runs/new-rl/policy-1.pt --others imagined runs/new-forecast/imagined.pt --forecast runs/new-forecast/forecast.pt
& $py -m autonomous.replay $world $fish ../Local/new-panel
& $py -m autonomous.evaluate $world $fish ../Local/new-stress --first 601135 --lessons moving --disturb --masks --gaze runs/new-gaze/gaze.pt
& $py -m autonomous.evaluate $world $fish ../Local/new-drive-test --first 608871 --lessons fixed --intervention
& $py -m autonomous.evaluate $world $fish ../Local/new-reef --first 601138 --lessons reef --gaze runs/new-gaze/gaze.pt
Pop-Location
~~~

If the forecast check disabled imagination, omit the imagined and forecast arguments. The replay checks exact inputs, requests and sent commands for the direct arm. The disturbance adds a brief high-contrast spot followed by a 0.9 second camera blackout. This is a synthetic distractor, with no guarantee it causes a false detection. Reset clears memory each tick. History masking removes the previous request and sent commands. Vision masking removes the entire frozen encoding, which also includes body information. The explicit body readings remain available.

The drive test forks two live swims after three seconds. Both request zero speed for eight ticks. One permits active braking and the other coasts. Verify the prefix before comparing the two measured responses. These interventions cannot supply on-policy training samples.

Inspect **experiment.json**, **report.json**, **comparison.json**, **swims.pt** and each stereo recording. Trials are paired by seed. A small pilot can expose failures. It cannot establish safe replacement of the teacher. See the [results and decision](../../AUTONOMOUS_RESULTS.md).

## Learn to turn toward a visible target

The [visual steering experiment](../../VISUAL_STEERING_RESULTS.md) tests why a fish that can imitate small course corrections still loses the target at the beginning of a real swim. It adds one learned path for turning. The existing World and recurrent policy still control speed and glide. The normal fish is unchanged.

1. [Sight](sight.py) applies the existing trained rim detector to one stereo exposure. Measured eye angles rotate the detected image location into body coordinates. A centered image can mean the eyes have turned to follow a target that the body is still missing.
2. [TurnHead](steering.py) sees current pitch and yaw to the detection, apparent radius and confidence. The model shares parameters across axes and evaluates mirrored bearings together. It learns the size and direction of the turn. No track, future label or deadline enters the turn head.
3. [Independent.step](runtime.py) sends these rates and the recurrent actor's drive through the normal physical bounds and emergency check. The next observation includes the command actually applied. The critic stays frozen, so its probability describes an older policy.

Use a fresh output path for each step. Extracting the detector observations is the expensive part of training. Fit subsequent heads from the same small cache. The extraction reads the original training and development eyes only. The held-out action test remains separate.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$data = '../Local/phase1-sequences-1'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
& $py -m autonomous.observe_rims $data runs/school-1798556952534389800/latest.pt ../Local/new-rims.pt
& $py -m autonomous.train_steering $data ../Local/new-rims.pt $actor runs/new-turn
$turn = 'runs/new-turn/steering.pt'
& $py -m autonomous.evaluate $world $actor ../Local/new-fixed --teacher ../Local/paired-teacher-1 --steering $turn
& $py -m autonomous.replay $world $actor ../Local/new-fixed --steering $turn
& $py -m autonomous.evaluate $world $actor ../Local/new-mixed --lessons fixed moving --repeats 4 --first 982431 --steering $turn
& $py -m autonomous.evaluate $world $actor ../Local/new-folding --teacher ../Local/paired-teacher-1 --steering $turn --compare-folding
& $py -m autonomous.replay $world $actor ../Local/new-folding --steering $turn --folded
Pop-Location
~~~

The mixed scheduler skips previous families, so running the same generator again will yield new cases. Replay uses saved exposures for exact comparisons. Each visual recording stores the four detector measurements and the steering checkpoint hash. The folding comparison runs the same head twice. One detector uses the original convolution and normalization operations. The other combines their weights once at startup. Tiny rounding differences can change later images, so check contact outcomes as well as latency.

## Learn when to reach a rotating mark

The [arrival experiment](../../PAINT_TIMING_RESULTS.md) keeps the existing World, recurrent student, turn head and motor controller. It adds a learned speed request for a fixed sphere with a rotating painted cap. The experiment assumes centered eyes, a known sphere radius and the original 20 Hz camera clock.

1. [Paint sensing](paint.py) measures where a dark cap sits on the visible disk. The fish sees two unsigned offsets and a detection flag. An invisible mark and one facing straight at the fish both have zero offsets. The flag tells those cases apart. The outer edge of the sphere supplies range and corrects the bearing used by the turn head.
2. [Arrival](timing.py) reads the last seven seconds of measurements, newest first. It predicts how closely the mark will face the fish at quarter-second intervals. Its speed network reads that curve, remaining range, measured speed and the recurrent actor's speed request. All three learned controllers run once per tick. The pilot keeps speed feedback engaged, including when it needs to slow the fish down.
3. [Training](train_timing.py) generates partial views, including missing frames, and tries different speeds in a simple straight-line simulation. This gives examples of speeds that bring the fish to the mark at the right time. The real swimmer never receives the simulator's rotation, a launch time, a list of speeds to try or a teacher command.

Use fresh output names. Training needs only the steering checkpoint and a CPU. The three-way comparison needs the Unreal worker and the matching World and actor. Omitting `--track` runs the stereo detector on every frame. With `--track`, a fresh fit to the current outline can replace a detector pass. Both paths process the current image each tick.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
$turn = 'runs/visual-turn-1/steering.pt'
& $py -m autonomous.train_timing $turn runs/new-timing
$timing = 'runs/new-timing/timing.pt'
$panel = '../Local/new-paint-pairs'
& $py -m autonomous.arrival_trial $world $actor $turn $timing $panel --first 724812 --track
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $timing
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $timing --masked
Pop-Location
~~~

[Paired trials](arrival_trial.py) skip previously scheduled families. Use `--repeats 2` to double the number of pairs and rotate water settings. Each pair changes the initial paint angle by 180°. The visual student, the timing student and a copy with the paint measurements zeroed all swim both cases. Only the explicit paint measurements are masked. The copy keeps the same camera images, range corrections, World input and pilot.

Read `report.json` for each first contact and `arrival.json` for differences in arrival time, control latency and errors when the mark went undetected. To reproduce a specific swim use its original panel in the replay commands. Replay restores the recorded tracking setting and checks the model inputs, bearings, timing forecasts and applied motor commands. In `swims.pt`, each timing row stores the two offsets and detection flag, range in meters, speed and actor preference in m/s, then 29 alignment predictions starting at the current exposure.

## Learn to intercept a moving sphere

The [interception experiment](../../PURSUIT_RESULTS.md) adds two learned operations to the timed fish. [Pursuit](pursuit.py) first predicts where the center of the sphere will move. A second network decides how to turn, using those predictions and the fish's motion. Both operations share weights between horizontal and vertical motion. If the target has yet to be acquired, the earlier visual turn head can still turn toward a detection.

The movement of a mark across an image can have three causes. The fish may turn, the sphere may move, and the paint may rotate. [Motion.observe](pursuit.py) combines the gyro, acceleration and magnetic field to estimate the fish's orientation and position relative to its starting pose. Using these axes consistently lets the networks distinguish a camera turn from movement in the outside world. A dark cap is visible only part of the time. A sphere's outline can still be measurable when the cap is hidden.

[Training](train_pursuit.py) starts with noisy examples of moving and fixed centers. It then simulates the final seconds of approaches, including the delay between moving the fins and turning the body. A miss at the end can change the weights that selected a turn several steps earlier. The speed controller learns separately from [partial views of rotation](train_timing.py). No steering commands or spin rates from the Unreal worker enter either network during a swim.

Start in the repository root and choose unused output paths. The baseline needs the original timing checkpoint. The commands below reuse the [measured turn weights](../runs/pursuit-2/pursuit.pt) and train a new motion predictor. To train both parts from scratch, omit `--reuse-turn` and its path. That trains a different candidate. The timing and pursuit checkpoints must use the same steering model.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
$turn = 'runs/visual-turn-1/steering.pt'
$original = 'runs/paint-speed-1/timing.pt'
& $py -m autonomous.train_pursuit $turn runs/new-pursuit --forecasts 3000 --reuse-turn runs/pursuit-2/pursuit.pt
& $py -m autonomous.train_timing $turn runs/new-clock --varied --stabilized --steps 4800
$lead = 'runs/new-pursuit/pursuit.pt'
$clock = 'runs/new-clock/timing.pt'
$panel = '../Local/new-pursuit-panel'
& $py -m autonomous.pursuit_trial $world $actor $turn $original $lead $panel --first 812031 --new-timing $clock
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $clock --pursuit $lead
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $original
Pop-Location
~~~

[The paired trial](pursuit_trial.py) alternates which fish goes first. It includes four moving spheres with six-second rotations, four with varied rotation and translation periods, and four fixed spheres. The worker verifies the path, water and first physical touch. The scorer measures the forecast along the moving axis only, comparing the estimate from one second earlier to the recorded center when that second has passed.

Use `--repeat-panel $panel` in place of `--first 691083`, with a new output directory, to swim only the candidate on the same cases. These are then development cases. Use a fresh panel for a final comparison. The scheduler excludes previously recorded families. Replay uses the exact frames of an existing recording and checks the new motion forecasts as well as the inputs, paint predictions and motor commands. `report.json` contains individual outcomes and `pursuit.json` summarizes accuracy and speed.

## Learn when the paint will return

The [rotation and shape study](../../SWEEP_RESULTS.md) keeps the previous World, actor, steering and speed weights fixed. [Sweep](timing.py) learns the angle at the last sighting, the angular speed and how much to trust that estimate. One curve then predicts how directly the paint will face the fish at 29 times over the next seven seconds. The speed head already understands this curve. No search, period label, seed or mesh identifier enters a decision.

Use the same private Unreal worker for every comparison. From the repository root, rebuild it once with `& .\build-school.ps1` before starting any swims. A worker built before the addition of the spiky mesh would quietly show a smooth sphere. [The scorer](live.py) now checks which mesh Unreal reported and verifies each spike impact against the [collision triangles](../spiky.py).

The examples below use the earlier local checkpoints. Choose unused output directories for each run. The first live command measures the three misses again. The second reserves new families and alternates which clock swims first. Its `prior` arm shares the same pursuit network, so changing the timing forecast is the only difference in the two fish. The shape trial uses only the moving paths.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
$turn = 'runs/visual-turn-1/steering.pt'
$lead = 'runs/pursuit-3/pursuit.pt'
$prior = 'runs/intercept-clock-2/timing.pt'
$original = '../Local/pursuit-pairs-3'
& $py -m autonomous.train_sweep $prior runs/new-sweep --optics moving
$clock = 'runs/new-sweep/timing.pt'
$panel = '../Local/new-sweep-pairs'
& $py -m autonomous.pursuit_trial $world $actor $turn $prior $lead ../Local/new-sweep-repeat --repeat-panel $original --new-timing $clock
& $py -m autonomous.pursuit_trial $world $actor $turn $prior $lead $panel --first 915655 --compare-timing --new-timing $clock
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $prior --pursuit $lead --prior
& $py -m autonomous.replay $world $actor $panel --steering $turn --timing $clock --pursuit $lead
& $py -m autonomous.shape_trial $world $actor $turn $prior $lead $original ../Local/new-shapes-prior
& $py -m autonomous.shape_trial $world $actor $turn $clock $lead $original ../Local/new-shapes-sweep
Pop-Location
~~~

[Training](train_sweep.py) samples short, noisy glimpses of a rotating mark. The `--optics` setting changes the training examples only. The `ideal` setting uses horizontal sweeps, `mixed` varies tilt and apparent width, `moving` includes the worker's common periods with narrower apparent arcs and `wide` also includes arcs that appear too wide. All use the same input and output dimensions. The separate [speed experiment](refine_drive.py) is unnecessary for this model.

For the original tests, replay from the existing recording directories using the exact checkpoint named in the [results](../../SWEEP_RESULTS.md). A new run with the same `--first` automatically skips previously scheduled families. In `pursuit.json`, `hidden_one_second` compares the predicted alignment to the logged direction a second later. Only camera frames with no current detection and at least four samples in memory qualify. A lower error is better. This is a measure of foresight and a swim can still miss because of lateral position.

[Shape trials](shape_trial.py) record the original sphere seed alongside a separate recording key for the torus. Both shapes keep the center path, initial phase and water. The torus has a painted sector around its hole. The spiky sphere has a painted cap on its raised surface. Read `shapes.json` for hits, contacts, timeouts, accepted paint samples and speed. Individual contact angles and radii in centimeters are in `report.json`. The same pursuit replay command works for either shape directory.

## Detect paint on moving shapes

The [crossing and vision study](../../SURFACE_INTERCEPTION.md) uses two independent experiments. One changes the rotation forecast and retrains the turn network on ordinary spheres. The other trains a small [surface reader](surface_reader.py) and tests it with the original steering weights on the torus and spiky sphere. Both retain the existing World and actor. These examples use local recordings from the [previous study](../../SWEEP_RESULTS.md) and the private Unreal worker built by `build-school.ps1`. Choose unused output paths for new runs.

### Repeat the two moving misses

From the project root, set up the existing checkpoints. The previous `wide` model is available at `runs/sweep-clock-4/timing.pt`. The training command below reproduces it. The turn refinement freezes the learned position forecast and changes only how the fish steers.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
$turn = 'runs/visual-turn-1/steering.pt'
$lead = 'runs/pursuit-3/pursuit.pt'
$previous = 'runs/sweep-clock-3/timing.pt'
& $py -m autonomous.train_sweep runs/intercept-clock-2/timing.pt runs/new-wide --optics wide
$wide = 'runs/new-wide/timing.pt'
& $py -m autonomous.train_pursuit $turn runs/new-drift --refine-turn $lead --swims 320
$drift = 'runs/new-drift/pursuit.pt'
$cases = '../Local/sweep-pairs-1'
& $py -m autonomous.pursuit_trial $world $actor $turn $previous $lead ../Local/new-clock-repeat --repeat-panel $cases --new-timing $wide
& $py -m autonomous.pursuit_trial $world $actor $turn $previous $lead ../Local/new-turn-repeat --repeat-panel $cases --new-timing $wide --new-pursuit $drift --moving-only
$fresh = '../Local/new-cross-pairs'
& $py -m autonomous.pursuit_trial $world $actor $turn $previous $lead $fresh --first 982307 --compare-timing --new-timing $wide --new-pursuit $drift --moving-only
& $py -m autonomous.pursuit_trial $world $actor $turn $previous $lead ../Local/new-cross-wide --repeat-panel $fresh --new-timing $wide --moving-only
& $py -m autonomous.replay $world $actor $fresh --steering $turn --timing $previous --pursuit $lead --prior
& $py -m autonomous.replay $world $actor $fresh --steering $turn --timing $wide --pursuit $drift
~~~

Use `../Local/pursuit-pairs-3` for the earlier three misses. The paired scheduler reserves previously unused families, so the same starting number will select new paths on later runs. Use the existing recordings for exact replay. Changing a fin command changes the later images, so testing new weights requires a live swim.

### Train and evaluate the reader

Continue in the same PowerShell session. Training reads previous camera images and uses the worker's direction labels only as supervision. The two source panels cover the same moving paths across the three shapes. The trainer reserves whole families across shapes before augmenting the images. A frame comparison checks both readers on exactly the same outlines. The last shape trial uses other paths that never contributed images to training.

~~~powershell
$cache = '../Local/new-surface-crops.pt'
& $py -m autonomous.train_surface collect $actor $turn $cache ../Local/shape-transfer-1 ../Local/sweep-dev-3
& $py -m autonomous.train_surface train $cache runs/new-reader
$reader = 'runs/new-reader/reader.pt'
& $py -m autonomous.audit_surface $actor $turn $reader ../Local/shape-transfer-2 ../Local/new-reader-audit.json
& $py -m autonomous.shape_trial $world $actor $turn $wide $lead ../Local/pursuit-pairs-3 ../Local/new-shape-repeat --reader $reader
$transfer = '../Local/new-shape-holdout'
& $py -m autonomous.shape_trial $world $actor $turn $wide $lead $cases $transfer --reader $reader
& $py -m autonomous.replay $world $actor $transfer --steering $turn --timing $wide --pursuit $lead --reader $reader
Pop-Location
~~~

In `shapes.json`, `paint_samples` counts accepted directions across all frames. The `directions` block measures their angular error independently of whether the swim ended in a hit. Each row of `surface` in `swims.pt` contains the inferred shape class and a signed three-dimensional direction. A zero vector means that no paint direction was trusted at that exposure. A tube observation can move the pursuit target without entering the sphere's rotation clock. Replay checks the reader checkpoint and each recorded direction as well as the final controls.


## Predict hidden torus paint

See [torus rotation results](../../TORUS_ROTATION.md) for the live comparison. The commands use the original World, actor, turn, timing, pursuit and image reader checkpoints. Run them from the project root. Training needs the reader file to identify the camera model. The examples themselves are generated on the CPU. No Unreal labels enter the controller.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$world = 'runs/phase2-1/world.pt'
$actor = 'runs/phase2-1/corrected.pt'
$turn = 'runs/visual-turn-1/steering.pt'
$clock = 'runs/sweep-clock-4/timing.pt'
$lead = 'runs/pursuit-3/pursuit.pt'
$reader = 'runs/reader-1/reader.pt'
& $py -m autonomous.train_ring $reader runs/new-spin --short --varied --updates 3200
$spin = 'runs/new-spin/spin.pt'
$pair = '../Local/new-ring-pair'
& $py -m autonomous.shape_trial $world $actor $turn $clock $lead $pair --reader $reader --spin $spin --ring-drive --torus-only --paired --first 908127
& $py -m autonomous.ring_report $pair $spin "$pair/forecast.json"
& $py -m autonomous.replay $world $actor $pair --steering $turn --timing $clock --pursuit $lead --reader $reader --prior
& $py -m autonomous.replay $world $actor $pair --steering $turn --timing $clock --pursuit $lead --reader $reader --spin $spin

# Isolate the two motion forecasts with a shared speed policy and no
# measured paint after the first three seconds of each live swim.
$hidden = '../Local/new-ring-hidden'
& $py -m autonomous.shape_trial $world $actor $turn $clock $lead $hidden --reader $reader --spin $spin --ring-drive --torus-only --paired same-speed --first 411023 --hide-after 3
& $py -m autonomous.ring_report $hidden $spin "$hidden/forecast.json"
Pop-Location
~~~

Use unused output directories for each training run and live panel. The live worker uses slot 8. `--first` excludes previously scheduled families, so reusing the number generates different paths as the archive grows. To repeat the recent eight paths instead, remove `--first 908127` and insert `../Local/sweep-pairs-1` before the output directory. The earlier paths come from `../Local/pursuit-pairs-3`. You can also supply an existing torus-only panel directly.

The short-glimpse checkpoint used here is `runs/ring-spin-3/spin.pt`. The first training run used the defaults. The second used `--varied --updates 3600`. For an exact replay use the checkpoint named in that panel's `experiment.json`. Training creates a new file with its own fingerprint.

`--paired` alternates the order of two swims on each path. The `prior` swimmer uses the existing reader and pursuit model. The `pursuit` swimmer adds the learned spin estimate. Omitting `--ring-drive` keeps the old speed controller in both swims. Otherwise the new swimmer uses the World-backed actor's speed when its reader recognizes a ring. The same model can run a mixed panel by omitting both `--paired` and `--torus-only`.

`surface` stores actual measurements, while `orbit` stores predicted right and up components and the learned rate in radians per second. Replay checks these separately, along with steering and executed commands. In `forecast.json`, hit counts and aim distances refer to the recorded swims. The angular scores apply the supplied rotation checkpoint offline to **both** sets of observations. The `masked` rows hide the last one, three or five seconds of measurements without altering the recorded swim. Each row counts only cases with some earlier evidence. A shorter history can make the five-second test especially hard.
## Intercept a rotating painted sphere

The default sphere controller in `rotate.cmd` uses the same options as `autonomous.interception.Interceptor`. Create the pilot once and a fresh swim after each reset. Supply two 256 × 256 monochrome eye images, 15 sensor readings and the eye pose. Each step is 50 ms. Stop at the first physical touch or the configured deadline.

```python
import torch
from autonomous.interception import Interceptor

torch.set_num_threads(1)
pilot = Interceptor()
fish = pilot.new_swim(limit_ticks=1355)
with torch.inference_mode():
    decision = fish.step(obs["eyes"], obs["sensors"], env.eye_pose)
    motors = decision["executed"][4:8].numpy()
    env.aim = decision["aim"]
    env.sway = float(decision["executed"][-1])
    obs, reward, done, truncated, info = env.step(motors)
```

The shared budget of 67.75 seconds covers two full rotations at 25.5 seconds per turn plus the initial approach allowance. Do not pass the rotation period, target pose or paint labels into the pilot. This path is for painted spheres in open water. Use `--previous-rotation` for the hybrid planner.

To compare with the adaptive controller from the `python` directory, choose new output paths for each run.

```powershell
$py = '..\.venv\Scripts\python.exe'
$manifest = '../Local/paired-rotation.json'
$run = '../Local/paired-rotation'
& $py -m autonomous.outer_split $manifest --mixed --n 48 --seed 140537
$digest = (Get-FileHash $manifest -Algorithm SHA256).Hash.ToLower()
& $py -m autonomous.outer_trial $manifest $digest $run --panel mixed --paths rotating --arms adaptive intercept --slot 7
& $py -m autonomous.outer_report $run $manifest --check --jobs 2
& $py -m autonomous.intercept_time $run
& $py -m autonomous.interception $run
```

## Test the same policy on other painted meshes

Rebuild the isolated worker from the repository root with `./build-school.ps1`. From `python`, run `..\.venv\Scripts\python.exe -m autonomous.solid_trial ../Local/new-solids --seed 897521`. Each block shares translation, water, spin period, sign and phase across the torus, spiky sphere, cube, octahedron, cylinder and sphere. The torus spins about its hole. Other shapes rotate about the same tilted axis. The policy receives no shape code. The scorer checks the recorded mesh selection and first contact against physical geometry. See [results](../INTERCEPTION_MODELS.md).
