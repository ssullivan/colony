# Time to painted interception

## Default sphere controller

`rotate.cmd` now uses Intercept on ordinary painted-sphere swims. Explicit historical studies and non-spherical comparisons keep their controllers. Use `--previous-rotation` for the old hybrid planner. The [Python API and commands](python/autonomous/EXPERIMENTS.md#intercept-a-rotating-painted-sphere) use the independent actor, rotation memory, motion adapter and steering weights. Intercept reserves space for intermediate rotations and accounts for forward drift on slow turns.

The [48-case comparison](Local/mixed-intercept-1/times.csv) used 24 periods, each with opposite spin directions and two different paths. Intercept scored 45/48 versus Adaptive 25/48. The earlier launcher used a different hybrid planner. Each controller timed out once. The three Intercept failures were vertical crossings at 4.5, 13.5 and 19 seconds per turn. The other paths scored 12/12 each. Moving hits rose from 19/36 to 33/36, a paired gain of 38.9 points with a 95% bootstrap interval of 22.2–55.6 points.

Mean cost dropped from 37.79 to 18.11 s. Intercept averaged 14.80 s on hits. It took 4.06 s longer on the 24 shared hits, and 15 of its hits were after 16.75 s. The 15,074 control ticks had p95 32.51 ms, p99 40.30 ms, worst 119.90 ms, 33 over 50 ms and one over 85 ms. This comparison covers open water and natural loss of visibility. It does not establish an improvement on imposed blackouts.

The [Linux CPU screen](Local/rotation_v5/integrated-intercept.csv) used 768 separately generated cases. Adaptive hit 483, Guard hit 766 and Intercept hit 765. The simplified screen overstates reliability in Unreal.

During development the [guard comparison](Local/mixed-guard-1/scores.json) scored 22/24 each for Guard and Anchor versus Adaptive 13/24. The [eight-case repeat](Local/mixed-reserve-1/scores.json) scored 8/8 each for Reserve and Repeat versus Guard 6/8. On [another 24 cases](Local/mixed-stride-1/scores.json), Guard scored 22 and Stride 21. [Forward travel compensation](Local/mixed-inertia-1/scores.json) brought hits to 11/12 on the slow subset of the first panel. Those comparisons passed replay and informed the combined controller.

## What transferred to other shapes?

The [matched shape test](python/autonomous/solid_trial.py) ran the same Intercept controller on six meshes. The four scenarios were horizontal at 6.0 s, vertical at 1.6 s, horizontal at 12.5 s and vertical at 25.5 s per turn. Each used normal water and a 67.75 s deadline. The first pair turned in one direction and the second pair reversed. The torus rotates about its hole and uses an angular sector. The other meshes rotate a polar cap around a tilted axis. The controller received no shape code. A separate six-swim smoke test is excluded.

| Target | Hits | Off paint | Timeout | Frames with outline | Frames with paint estimate | All frames |
|---|---:|---:|---:|---:|---:|---:|
| Sphere | 4 | 0 | 0 | 1,325 | 202 | 1,348 |
| Spiky sphere | 3 | 0 | 1 | 2,088 | 607 | 2,496 |
| Cube | 1 | 0 | 3 | 1,185 | 145 | 5,321 |
| Octahedron | 2 | 0 | 2 | 498 | 122 | 3,692 |
| Cylinder | 1 | 3 | 0 | 1,422 | 288 | 3,841 |
| Torus | 0 | 0 | 4 | 4,131 | 0 | 5,420 |

The [individual first touches](shape-transfer.csv) show the cube’s single hit took 62.77 s. The cylinder was touched every time but three touches missed the paint. The torus never produced a paint estimate. Neither the cube nor the octahedron produced an accepted paint reading on the two faster periods. Accepted readings are detector outputs, not verified sightings. These four cases per mesh reveal failure modes and do not establish population hit rates. Torus-specific models were not used.

## Recognizing a moving ring

The ring experiment selected a ring controller after three high-confidence torus readings in the first 20 frames. Other targets kept Intercept. The camera alone made that choice. All 20 recorded solid approaches retained their original commands through the decision window. The sphere launcher remains unchanged.

On the same four toruses the original ring network hit 1/4. Fitting a constant angular velocity to signed paint directions hit 2/4. Predicting one sector at the estimated time of contact hit 3/4. The combined controller uses this steering above 0.75 rad/s and follows the full predicted arc at lower rates. With automatic recognition it hit 3/4, missing at 6 s per turn by 2.25° beyond the sector boundary.

On a fresh panel it hit **11/12** with first contacts in 5.33–5.87 s. The miss at 2.7 s per turn was 67.38° from the mark. Exact replay matched all 1,323 decisions. These are small samples in normal water with constant spin, alternating horizontal and vertical translation. [All 28 trials](ring-transfer.csv) separate development from fresh results.

```powershell
# Run from python with the calibrated reader-1, steering, timing and pursuit checkpoints.
& ..\.venv\Scripts\python.exe -m autonomous.solid_trial ../Local/shapes-base --seed 897521 --baseline
& ..\.venv\Scripts\python.exe -m autonomous.solid_trial ../Local/rings-new --torus-only --variant routed --seed 178347 --periods 1.3 1.9 2.7 3.8 5.6 7.2 9 11 14 17 21 25.4
& ..\.venv\Scripts\python.exe -m autonomous.interception ../Local/rings-new --arm routed
```

## Intercepting painted faces

The [reader](python/autonomous/facets.py) predicts shape, center, scale, paint visibility and direction from a 32 × 32 image. During training, logged poses and surface normals supply the answers. During a swim, [the controller](python/autonomous/facet_control.py) finds edges in the left image and checks the displacement between eyes. It chooses a route using the first five usable crops. No mesh code, rotation setting or target pose enters the controller.

The [development panel](facet-development.csv) used three shapes, four rotation periods and identical seeds for each variant. The first reader trained on the original 24 shape recordings. All 20,519 decisions across the following 36 swims matched replay.

| Controller | First touches on paint | Mean time charging failures 67.75 s |
| --- | ---: | ---: |
| Single eye | 2/12 | 58.58 s |
| Stereo scale | 4/12 | 54.07 s |
| Stereo, inertial depth and repeated sightings | 9/12 | 34.39 s |

The last variant limits changes in estimated depth when the mesh turns. It combines separate glimpses of the painted face and fits the rotation in a plane. The CSV also compares median 1.5-second forecast errors on each recording. Each estimator reports its own number of confident forecasts. These subsets may differ.

The second reader trained on 35,952 crops including the single-eye and stereo runs above. It samples more frames with visible paint. A new speed schedule reserves the last 0.65 s for acceleration on fast turns. On [18 fresh swims](facet-fresh.csv) at 1.8, 2.3, 5.3, 9.6, 14.8 and 23.8 seconds per turn, the fish hit 6/6 cubes, 3/6 octahedrons and 4/6 cylinders. All 18 reached the object. The 13 hits averaged 15.59 s and replay matched all 5,242 commands.

On the six fastest cases, ordinary and accelerated finishes each hit 3/6. A third approach stopped updating the center from close-up outlines below 1.65 m when the motion fit was reliable and maintained thrust through the crossing. It hit [6/6 on these reused cases](facet-fast.csv). This comparison changed both steering inputs and thrust.

The six-shape follow-up for this third approach failed the contact check. One off-paint cube impact was reported 1.18 cm inside the nearest face. The tolerance is 1 cm. The run is excluded from validated results, and no complete replay was available. The accelerated finish with continued visual updates scored [10/12 on the corresponding solid cases](facet-followup.csv), including all four cubes and all four cylinders. Both misses were octahedrons. Replay matched all 2,787 commands. The installed reader therefore uses the accelerated finish with continued visual updates by default.

### Spiky targets

On a [six-shape panel](facet-mixed.csv) with periods 2.1, 3.6, 8.7 and 21.2 seconds, the speed controller and stereo reader together scored 19/24. The spiky sphere still followed the original cap controller. It hit only 1/4, accounting for three of the five misses. Replay matched 5,649 commands.

The [spiky comparison](facet-spikes.csv) routed the spiky outline to the same controller as the faceted solids. It hit 7/8, including all four of the previous panel's spiky cases. The other four scenarios reused seeds from the earlier rejected panel. The spiky comparison was scored independently and replay matched 1,950 commands. At 1.5 seconds per turn the impact was 49.5° from the paint center. The installed shape trial now uses this route automatically. The regular sphere launcher is unchanged.

### Fresh mixed evaluation

The [new six-shape panel](facet-all.csv) scored **18/24** with no timeouts. It used four new speeds, two spin directions and alternating horizontal and vertical motion. The fish hit 4/4 spheres, 3/4 each on torus, cube, octahedron and cylinder, and 2/4 spiky spheres. These are different cases from the 19/24 panel above. The two totals cannot isolate the effect of changing the spiky route. Successful approaches took 13.45 s on average. All 5,941 control decisions matched replay and were under 85 ms on this machine, with a maximum per-swim p95 of 36.33 ms.

On the two spiky misses, the camera supplied just one continuous arc. Two seconds before the final exposure the estimated paint direction at that exposure was off by 57.8° and 61.1°. On the fast cube miss the comparable error was only 4.5°, but contact landed 28.8° from the paint center, beyond the 25.71° limit.

### Waiting for more evidence

After a short first arc, a biased angular speed can put the next appearance too early or too late. The confirm variant holds near a 1.95 m gap while the sightings span less than 65% of an estimated turn. It does this only above 0.34 rad/s with enough time remaining to swim and observe another turn. It does not wait indefinitely for an invisible target.

On the [eight repeated cases](facet-confirm.csv) at 4.4 and 11.7 seconds per turn this improved hits from 4/8 to 8/8. Mean time with each failure charged 67.75 seconds fell from 39.50 to 16.49 seconds. On the four cases both controllers hit, waiting cost 2.44 seconds on average.

On [12 new matched cases](facet-delay.csv) at 2.4, 5.7 and 10.3 seconds per turn, the default hit 7/12 and confirm hit 6/12. Mean time to first physical contact including misses increased from 11.39 to 16.73 s. Charging failures the full deadline increased mean cost from 35.78 to 43.73 s. The extra wait remains an experiment.

### Following paint around a moving ring

The new reader samples 14 radii at each of 64 angles. Circular convolutions share filters across the seam. A weighted mean of unit vectors gives the sector direction, and a short resultant suppresses ambiguous sightings. The original classifier still identifies the ring. The existing circular fit estimates spin and advances the last observations through gaps.

On [12 matched swims and 12 fresh swims](ring-polar.csv), the new reader hit **23/24**. On the matched set, both readers hit 11/12. Median angular error across all first contacts fell from 18.94° to 9.96° and mean contact time from 5.50 to 5.42 s. At 2.7 s per turn the miss narrowed from 67.38° to 27.85°, still outside the 25.71° limit. The fresh panel scored 12/12 at 1.4–24.3 s per turn. Each period used a single start and path. Both the tested polar configuration and the hybrid configuration reproduced all 2,624 recorded decisions on those 24 ring swims.

With the facet and polar checkpoints installed, the mixed launcher automatically uses the circular reader for rings. The hybrid configuration retains the spikes controller for other shapes. With only the facet checkpoint it falls back to spikes. The original sphere launcher is unchanged.

### Thrust and the price of another observation

The terminal controller integrates motor lag, reserves up to 8 cm for a foreshortened outline and keeps thrust through predicted contact. The repeat_arc controller also waits for a longer sighting history when the schedule allows. Each miss costs the complete 67.75 s budget. [First contacts and costs](facet-finish.csv) include both panels.

| First panel, 12 matched swims | Hits | Mean seconds to contact | Mean cost in seconds |
| --- | ---: | ---: | ---: |
| Spikes | 7 | 11.39 | 35.78 |
| Confirm | 6 | 16.73 | 43.73 |
| Terminal | 9 | 11.21 | 25.32 |
| Repeat arc | 10 | 16.56 | 23.46 |

On the second panel, terminal hit 10/16 against 11/16 for spikes. Restricting both to 4.4 and 11.7 s per turn gave 3/8 and 4/8 respectively. Confirm scored 8/8 and repeat_arc scored 7/8 on that subset. A single finishing rule did not consistently win.

### Five moving shapes on the same starts

The **selective** controller uses the circular ring reader, freezes the shape vote after five stereo observations, and chooses the final approach from that vote and the estimated angular speed. It applies extra thrust on cubes, octahedrons and fast spiky targets. It skips the extra sighting on octahedrons and slower cubes. Neither the generator's shape label nor its rotation period goes to the controller.

On [20 new matched swims](facet-selective.csv) the old spikes controller hit **12/20** and selective hit **19/20**. The seven recoveries included four cubes, a torus, an octahedron and a cylinder. No previous hit was lost. The remaining miss was the 2.2 s cylinder, 32.0° from center. Median first-contact error fell from 24.54° to 11.91°. Mean time to contact rose from 12.37 to 15.61 s. With the full deadline charged for a miss, mean cost fell from 35.44 to 18.54 s. The selective replay matched all 6,250 commands and none exceeded 85 ms during collection.

This is one start per shape at each of four periods, with alternating horizontal and vertical crossings. Spin direction and starting angle vary across the schedule. These trials did not impose extra blackouts. The hit rate describes this panel only.

### Following one slow pass through a short gap

The **continuous** controller combines selective control with the short gap check. On the 19 selective recordings other than the slow octahedron, continuous reproduced all 5,073 control commands exactly. Replay of the two live repeats matched all 720 commands.

The continuous variant adds a check for an interrupted face observation. It joins glimpses only after at least a second of motion slower than 0.65 rad/s, with a gap of at most 0.9 s and a phase residual below 0.3 rad. It never inserts a synthetic sighting. On two live repeats at 20.7 s per turn, the octahedron went from 58.82 to 18.25 s and the cube stayed at 17.75 s. Both hit. These are repeats of the selected cases above. They add no new independent starts.

### Fast cylinders

The earlier **trim** variant retains continuous control and adds up to 12 cm to the motor planner's remaining distance for fast, predominantly lateral cylinder crossings. This adjustment ramps in from 1.35 to 0.85 s before predicted contact. It uses the variation in the predicted camera trajectory and the estimated spin rate above 1.5 rad/s. Scoring and collision geometry are unchanged.

On six [development cases](cylinder-approach.csv), continuous hit 4/6, repeat_arc 2/6 and three exploratory adjustments each hit 4/6. The latter were a 0.17 m/s increment near contact and two distance allowances of 6.5 and 12 cm on both axes. The 12 cm allowance recovered both horizontal misses but lost two vertical hits. That observation motivated the lateral check. The three exploratory settings are recorded as measurements only.

On eight fresh matched starts, continuous hit 5/8 and trim **6/8**. Mean cost with misses charged at the deadline fell from 30.65 to 23.30 s. The change recovered 1.6 and 3.1 s, lost 2.6 s and left 2.9 s outside the paint. The 2.2 s horizontal miss from the five-shape panel hit on a separate repeat at 5.60° versus 31.99° originally. This repeat does not change the original panel score.

### Measuring depth before the rim fills the eye

At close range, a partial outline can move the estimated center of a crossing cylinder toward the swimmer by 20 cm. On these courses the target travels in a plane perpendicular to the launch axis. The depth controller keeps that plane once the estimated center is within 2.15 m, subtracts 6.5 cm of cylinder range bias and advances the remaining distance with inertial motion. New images still update the bearing. The anchored controller also uses this approach for cubes, with a 3.5 cm correction and no extra corner thrust allowance.

On [eight development cylinders](cylinder-depth.csv), the depth controller hit 8/8 against 6/8 for trim. The [balanced comparison](facet-balanced.csv) used new starts. For each of two periods it crossed horizontal and vertical travel with both spin directions. Each group of four used all four starting phase quadrants and four different tilt bands. The cube and cylinder shared the same conditions in each pair.

| Balanced starts | Trim | Anchored |
| --- | ---: | ---: |
| Cylinder | 4/8 | 8/8 |
| Cube | 3/8 | 3/8 |
| Mean contact time, including misses | 7.89 s | 7.95 s |
| Mean cost, failures charged 67.75 s | 41.69 s | 26.80 s |

At 1.5 seconds per turn both controllers missed all four cubes. At 2.5 seconds each hit three cubes, with different misses. All 2,529 trim and 2,550 anchored decisions matched replay. The data files include spin direction, initial phase and tilt from the worker schedule for evaluation only.

### Slow face reacquisition and fast corner clearance

Two 40-swim development runs with seed 852391 were rejected. At 1.3 s per turn in the first and 2.0 s in the second, an octahedron contact failed the existing surface check. Neither run contributes a hit rate. Both retained their diagnostic recordings. The 67.75 s deadline and geometry tolerances are unchanged.

The first run also exposed a timeout at 25.5 s per turn. A short false sighting between two long views of the octahedron face had changed the estimated time between passes. The sustained tracker ignores groups containing fewer than 12% of the sightings in the longest group. On a separate live repeat the octahedron hit 1.79° from center after 28.78 s. All 576 commands matched replay. Applying this filter indiscriminately produced a timeout on a slow spiky sphere in the second development run.

Adding a delay based on the maximum cube vertex radius recovered two of four previously missed starts at 1.5 s per turn. The clearance variant also lost three successful cube starts at 1.3, 1.6 and 2.0 s. It remains experimental.

The guided variant uses the short-sighting filter only for octahedrons and anchors cylinder and cube depth only when the measured spin exceeds 2 rad/s. It halves the extra travel allowance above 1.5 rad/s for spiky targets and above 3.5 rad/s for octahedrons.

### Guided mixed controller

The **guided** controller's [20 new matched starts](facet-guided.csv) at 1.7, 2.6, 8.5 and 22.7 seconds per turn gave 14 hits against 13 for trim. It recovered the fast cube and the slow octahedron, lost the fast cylinder and timed out on the same slow spiky sphere. Mean deadline cost fell from 30.10 to 29.18 seconds. Median error on physical contacts went from 21.63° to 13.42°. All 7,483 guided commands matched replay.

Guided also reproduced the anchored controller's 2,550 decisions on the 16 balanced recordings and the depth controller's 1,370 decisions on the eight development cylinders. Those are replay checks of the same trajectories. The 19/20 result from the earlier selective panel is not a general success rate. The sphere launcher remains unchanged.

### Can a student learn the same approaches?

The first experiment asks how well a network can copy a controller from recorded swims. Training used 76 swims and 18,866 decisions from five scored panels, including both hits and misses. The demonstrations mix earlier controllers, so the experiment tests imitation of a family of approaches. They do not provide an exact copy of the latest controller for every training start. Rejected panels were excluded. A separate 20 swims selected the epoch. The 20 guided swims above supplied the test set. Training, development and test use disjoint periods and disjoint starts, including the corresponding starts on other meshes.

All networks used 64 hidden units, 45 epochs and seed 73. Each student saw its body sensors, eye poses, remaining time, task cue and earlier executed commands. The World variants used the frozen visual encoding. The observer experiment replaced it with the camera bearing, paint observation, estimated range and speed, and seven predicted crossing positions. Those inputs were collected before the teacher's current motor request. The student never receives the target label, rotation period or worker pose.

| Input and speed request | Network | All decisions | Command changes |
| --- | --- | ---: | ---: |
| Repeat last command | None | 0.457% | 3.055% |
| World, absolute | Feedforward | 1.620% | 4.480% |
| World, absolute | GRU | 1.442% | 4.677% |
| World, change | Feedforward | 0.598% | 3.054% |
| World, change | GRU | 0.640% | 3.073% |
| Observer, change | Feedforward | 0.654% | 2.971% |
| Observer, change | GRU | 0.548% | 2.960% |

[Command errors](shape-student-errors.csv) are mean absolute errors normalized by the physical span of each of pitch rate, yaw rate, speed and glide, then averaged. Lower is better. There were 7,367 eligible decisions after removing the first tick and forced overrides. The 544 changes had a pitch or yaw change of at least 0.1 rad/s, a speed change of at least 0.4 m/s or a glide switch. The observer GRU improved on repeat by about 3% relative on those changes, while repeat had the lowest overall error. The observer and speed-change experiments followed inspection of the first results, so they require a new untouched test before deployment.

In this offline comparison the preceding action came from the recorded trajectory. A student that steers itself has to recover from its own errors. A low prediction error on those recordings cannot establish its first-touch accuracy.

### What happened with the students in control?

We ran the two World students trained to request absolute speed on all five horizontal crossings at 1.7 s per turn from the held-out set. The frozen World encoder, emergency reflex and pilot ran normally. The networks chose steering and speed without the separate visual pursuit or timing controllers. Both students timed out on all five attempts. Guided hit four of those five starts. All arms had the same 67.75 s limit.

The [live comparison](shape-student-live.csv) includes the closest distance between centers at recorded exposures. The recurrent student came no closer than 1.25 m and ended more than 17 m away on every swim. The feedforward student reached 0.73 m on the torus. Neither made physical contact. These tests expose a problem reaching and tracking the target before paint timing can be evaluated. They cover only the two absolute-speed students on one period and one starting phase.

The next comparison should retain visual pursuit and train the student to request speed only, collecting recovery examples where its own actions change the camera view. Compare on fresh starts and score physical contact, painted first touch, and time separately.

### Reproducing the student study

From the python directory, use scored local recordings and fresh output paths. The scripts check recording hashes, action timing and split separation. The observer probe saves metrics only because its input layout differs from the World policy.

```powershell
$py = '..\.venv\Scripts\python.exe'
$data = '../Local/shape-imitation-new'
$models = '../Local/shape-student-new'
& $py -m autonomous.distill_shapes $data --train ../Local/facet-all-1 ../Local/selective-1 ../Local/balanced-anchored-1 ../Local/facet-repeat-1 ../Local/mixed-anchor-fast-1 --dev ../Local/facet-default-1 --test ../Local/guided-mixed-1
& $py -m autonomous.imitation $data $models --hidden 64 --epochs 45
& $py -m autonomous.imitation $data ../Local/delta-new --hidden 64 --epochs 45 --residual-speed
& $py -m autonomous.observer_probe $data ../Local ../Local/observer-new.json
& $py -m autonomous.student_trial $data $models ../Local/guided-mixed-1 ../Local/direct-new --periods 1.7
```

### Learning the last 1.30 seconds on a moving cube

The direct students failed before contact. This experiment leaves pursuit and steering in place. A small network controls speed near a cube. Its five inputs are estimated gap, time to the selected face crossing, closing speed, spin rate and the largest transverse component of the spin tangent. The two hidden layers have 32 and 24 units. The network can ask for a speed between −0.08 and 1.60 m/s.

Each fit uses 700 batches of 384 synthetic approaches. Gradients pass through 26 motor steps. The loss penalizes touching a corner early, missing the desired depth, arriving too slowly and changing speed abruptly. We vary depth bias, phase error, spin, tilt, motor gain and lag. Neither network sees recorded starts or teacher commands. Unreal supplies the independent first-contact test.

| [Eight development starts](cube-speed-variants.csv) | 1.5 s/turn | 2.5 s/turn |
| --- | ---: | ---: |
| Anchored depth | 0/4 | 3/4 |
| Learned with center ray | 1/4 | 2/4 |
| Learned with corner clearance and adjusted motor ranges | 1/4 | 2/4 |
| Keep the selected crossing | 2/4 | 2/4 |
| Also allow one 50 ms control step for actuation | 4/4 | 2/4 |
| Also steer harder toward the crossing | 2/4 | 4/4 |

The last four rows share one set of weights. The additional steering helped at 2.5 s and hurt at 1.5 s. On [16 more starts](cube-speed-fresh.csv) at 1.4, 1.8, 2.4 and 2.9 s, the guided controller hit 11/16. Both versions with the 50 ms adjustment hit 14/16. Without extra steering, the fast group improved from 3/8 to 7/8 and the slower group fell from 8/8 to 7/8.

We used that split to choose the `fast_cube` rule. The fish must identify a cube and estimate a rate above π rad/s before handing speed to the network. It holds the selected crossing through brief fluctuations in the estimate. The rule has no access to the test period, shape label or starting pose. The CSV column `neural_ticks` counts network commands. A blank means the controller had no speed network installed.

The switch scored 15/16 on those same starts. It cut the mean cost from 26.31 to 11.33 s with each miss charged 67.75 s. Contact on the 11 starts both hit averaged 0.014 s later. The only miss was 25.97° from center with a 25.71° limit.

We excluded the first confirmation panel (947215) in full. Unreal reported the first impact on start 950835841 at 41.340 cm along the cube's local face axis. That is 1.160 cm inside the 42.5 cm face. We kept the 1 cm tolerance and repeated the schedule with seed 947216.

On the [independent confirmation](cube-speed-confirmation.csv), the switch hit 12/12 versus 10/12 for guided. The network ran on all eight starts at 1.6 and 1.9 s and none at 2.2 s. It recovered both horizontal crossings at 1.6 s. Mean deadline cost fell from 17.56 to 7.45 s. On the ten shared hits the switch averaged 0.020 s slower. Replay reproduced all 3,566 decisions. Twelve starts are too few to establish a near-perfect hit rate.

The [five-shape check](cube-speed-mixed.csv) repeated the guided 1.7 s starts. Only the cube used the network, for 27 decisions. Both controllers hit the torus, spiky sphere, cube and octahedron and missed the cylinder. All 716 commands of the new run matched replay.

The fast cube approach needs both readers and the swept speed model. Without that model the mixed trial uses **guided** when both readers are available. The sphere launcher is unchanged. From the python directory after installing the readers, use new output paths for each run. The two network files are local training outputs. Replay checks their SHA-256 hashes.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.face_speed runs/face-speed-1/model.pt
& $py -m autonomous.face_speed runs/face-speed-2/model.pt --swept
foreach ($arm in 'guided','fast_cube') {
    & $py -m autonomous.solid_trial ../Local/check-$arm --balanced --seed 947216 --periods 1.6 1.9 2.2 --shapes cube --variant $arm
    & $py -m autonomous.interception ../Local/check-$arm --arm $arm
}
& $py -m autonomous.facet_report ../Local/check.csv ../Local/check-guided ../Local/check-fast_cube --contacts-only --shapes cube
```

### Can the fish avoid waiting another turn?

The fast cube model improved high spin rates. A different problem showed up at 8.5 and 22.7 seconds per turn. The fish could see a suitable crossing, hesitate, then spend a full revolution waiting for the next one. In one spiky sphere swim it exhausted the 67.75 s trial.

We tested two ways to keep the next crossing within reach. Both use the camera's rotation estimate, with a ceiling of 1.15 rad/s and an estimated gap at most 3.3 m. A recent glimpse over a sufficient observation span or a longer history with low forecast uncertainty lets the fish choose a crossing. It then keeps the date even when it loses sight of the paint. The original controller can take over again after a missed crossing. Both variants retain the learned fast cube approach.

| [Eight development starts](slow-face-development.csv) | 8.5 s/turn | 22.7 s/turn | Mean cost |
| --- | ---: | ---: | ---: |
| Guided | 1/4 | 2/4 | 55.30 s |
| Wait at 1.48 m (`stage`) | 3/4 | 4/4 | 26.96 s |
| Wait at 1.18 m and accelerate 0.14 s earlier (`close`) | 4/4 | 4/4 | 21.49 s |

The 1.48 m approach missed the 8.5 s spiky sphere at 25.82°. The shorter approach hit at 25.31° after another turn. On the 22.7 s spiky sphere, both caught the first opening in about six seconds. Each miss or timeout costs 67.75 s. The CSV columns `wait_ticks` and `cross_ticks` count 50 ms commands from the new waiting and crossing logic. The existing controller can also spend time waiting outside those modes.

On [12 fresh swims](slow-face-fresh.csv) the earlier fast cube controller hit 10/12. Both waiting distances hit 11/12. The 1.48 m approach recovered the 18.8 s octahedron and retained every earlier hit. The spiky sphere missed at 25.716° against a limit of 180/7°. The 1.18 m approach recovered the spiky sphere too, but lost a 6.7 s cube. Mean deadline costs were 27.56, 22.58 and 22.86 s respectively.

We also tested choosing the shorter approach only for a visually recognized spiky sphere. On [ten separate swims](standoff-check.csv) at 7.8 and 16.4 s per turn, this variant hit seven targets. Both rings and one spiky sphere missed. [Repeating the spiky starts](stand-spiky.csv) from 1.48 m gave the same one hit in two attempts.

### Two failures on the moving ring

On the 16.4 s torus, the initial range estimate of 9.56 m caused the outline tracker to reject every plausible rim. Five stereo views already identified the torus. Forcing a switch to ring control without fixing range led to a timeout. Instead, when the summed torus probability exceeds 4.5 across those five observations and there is no fitted outline, the fish initializes the tracker from the image edges. This gave an estimated gap of 6.34 m and a hit after 5.87 s. The 7.8 s torus had a valid outline and still missed at 44.86°. [Compare all three approaches](ring-reacquire.csv).

### Six rotation speeds across all five shapes

The [five valid groups](rotation-six-speeds.csv) from seed 830271 scored 19/25 using `stage`. Each group was collected separately. The first 1.3 s group failed validation because the spiky impact was 1.54 cm inside the reconstructed surface. We excluded all five swims at that speed. The [replacement group](rotation-rapid-repeat.csv) used seed 830272 and scored 5/5. Each speed has one particular pose and travel direction. This design cannot separate the effect of spin from the effect of that crossing.

| Seconds per turn | 1.3 repeat | 2.1 | 3.6 | 5.4 | 10.2 | 24.8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First touch on paint | 5/5 | 5/5 | 4/5 | 4/5 | 1/5 | 5/5 |

The previous mixed controller, `reacquire`, combines the 1.48 m approach, fast cube network and stereo range recovery. It reproduced all 6,845 commands from those 30 swims exactly. This is a replay check on the same recordings. The 24.8 s spiky sphere needed 42.20 s to make contact.

The [10.2 s comparison](slow-crossing.csv) is a regression. The earlier fast cube controller hit 4/5, missing the octahedron. The 1.48 m approach missed all four solids. Keeping the steering forecast and accelerating 0.25 s earlier (`surge`) restored the cube, octahedron and cylinder but still missed the spiky sphere.

Across the 25 paired swims in the development, fresh and 10.2 s comparisons, the 1.48 m approach recovered six earlier misses and lost four hits. Its mean deadline cost fell from 36.19 to 30.52 s. On the 13 shared hits it was 2.92 s faster on average. These comparisons mix two earlier baselines and include starts used to choose the waiting position.

Run the mixed trial from the python directory with the installed readers and speed network. Without the speed network the existing guided fallback remains available. Each trial needs a new output folder.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'fast_cube','stage','close','surge') {
    & $py -m autonomous.solid_trial ../Local/slow-new-$arm --seed 561903 --periods 6.7 11.6 18.8 --shapes spiky cube octahedron cylinder --variant $arm
    & $py -m autonomous.interception ../Local/slow-new-$arm --arm $arm
}
& $py -m autonomous.facet_report ../Local/slow-new.csv ../Local/slow-new-fast_cube ../Local/slow-new-stage ../Local/slow-new-close ../Local/slow-new-surge --contacts-only
foreach ($period in '1.3','2.1','3.6','5.4','10.2','24.8') {
    $seed = if ($period -eq '1.3') { 830272 } else { 830271 }
    & $py -m autonomous.solid_trial ../Local/six-new-$period --seed $seed --periods 1.3 2.1 3.6 5.4 10.2 24.8 --period-filter $period --shapes torus spiky cube octahedron cylinder --variant stage
    & $py -m autonomous.interception ../Local/six-new-$period --arm reacquire --recorded-arm stage
}
```

Earlier acceleration dropped from 11/12 to 8/12 on the [same three slower periods](slow-surge.csv). It lost three of four hits at 6.7 s and is experimental. Explicit `--variant reacquire` selects the earlier controller.

### Timing uncertainty and late approaches

**Solid timing.** Keep the timing from `reacquire` for the four solid shapes. On [20 matched validation starts](timing-matched-validation.csv) the two controllers hit the same 16 targets. Mean time on those hits was 16.48 s for `reacquire` and 20.10 s for `inbound`. Charging misses the full 67.75 s gave mean costs of 26.74 and 29.63 s respectively. The late approach rule delayed a spiky sphere by 25.68 s at 13.6 s per turn and by 20.42 s at 21.4 s per turn. These four periods each represent only one start per shape.

On the [10.2 s development crossing](timing-margin-development.csv), a fixed 250 ms advance recovered three misses. On [three other periods](timing-margin-fresh.csv), applying that advance to every turn lost three hits at 6.7 s. The camera's fitted phase uncertainty offered a way to distinguish them.

The `margin` variant converts the angular standard deviation at the chosen crossing to seconds by dividing by the estimated spin rate. It advances the speed request by the amount above 170 ms, capped at 250 ms. The allowance stays fixed during the approach. The steering model keeps the original arrival time. When nearly stationary with time for another turn, this variant also waits for at least one second of history. The 170 ms allowance and cap were chosen using the development examples.

| Moving targets | Original timing | Always 250 ms | Uncertainty |
| --- | ---: | ---: | ---: |
| 6.7 s | 4/4 | 1/4 | 4/4 |
| 10.2 s, including torus | 1/5 | 4/5 | 4/5 |
| 11.6 s | 4/4 | 4/4 | 4/4 |
| 18.8 s | 3/4 | 3/4 | 3/4 |

The ring uses a separate steering path. The `first_lead_s` column gives the allowance at the first committed slow crossing. A blank means no such crossing. A zero means a crossing with no timing adjustment.

On [20 additional starts](timing-inbound.csv), the previous default scored 13/20 and `margin` scored 14/20. Its extra waiting delayed two hits by almost 20 seconds each. We then used these starts to develop `inbound`. It keeps the uncertainty adjustment but restricts extra waiting to visually identified cubes and spiky spheres. Below 0.3 m/s closing speed, when another turn fits the remaining budget and the earliest forecast already puts the paint over 0.07 radians past center, the fish waits for a better crossing.

On those same 20 starts, `inbound` scored 17/20 and kept every earlier hit. Three recovered hits took 8.8–18.0 s longer than the original misses. The 13 common hits averaged 0.03 s faster. Mean cost, counting each miss as 67.75 s, fell from 33.11 to 25.15 s. This was a tuning comparison. On the [10.2 s repeat](timing-inbound-turn.csv), the spiky sphere hit in 19.02 s, bringing the total to 5/5. Replay matched all 1,669 decisions.

Two alternatives informed this choice. The `pole` variant counted recent sightings before committing on a late spiky sphere. It recovered the [10.2 s miss](timing-spikes-turn.csv), [16.4 s miss](timing-spikes-pair.csv) and [18.8 s miss](timing-spikes-fresh.csv), sometimes waiting almost a full extra turn. The `paint_lead` variant also steered toward the projected paint instead of the center. It hit [two of four solids at 12.4 s](timing-paint-lead.csv). Both the cube and octahedron still missed.

On fresh starts with seed 739253, `inbound` scored 3/5 at 7.6 s, 3/5 at 9.4 s and 5/5 at both 13.6 and 21.4 s. At 7.6 s the torus timed out and the octahedron made contact outside the paint. At 9.4 s the cube and cylinder touched just outside the 25.71° limit. Replay reproduced all 8,796 commands. The `first_lead_s` column reports the first acceleration adjustment on a solid. The ring has a separate controller.

On 25 earlier swims at 1.3, 1.7, 2.1, 3.6 and 5.4 s per turn, `inbound` reproduced all 4,058 commands. Replay checks that a change preserves those trajectories. It supplies no additional independent starts.

Run from the python directory with the installed readers and speed model. To repeat the tuning panel, substitute seed 458112 and periods 7.2, 9.6, 12.4 and 19.6 in fresh directories.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'reacquire','inbound') {
    $out = "../Local/validation-new-$arm"
    & $py -m autonomous.solid_trial $out --seed 739253 --periods 7.6 9.4 13.6 21.4 --shapes torus spiky cube octahedron cylinder --variant $arm
    & $py -m autonomous.interception $out --arm $arm
}
& $py -m autonomous.facet_report ../Local/validation-new.csv ../Local/validation-new-reacquire ../Local/validation-new-inbound --contacts-only
```

### Carrying speed through the ring

The previous mixed default was `rim`. Once the visual controller has selected ring pursuit and the estimated gap is between 0 and 1.1 m, it requests at least 1.2 m/s. Otherwise it follows `reacquire`. The checkpoint requirements and fallbacks are unchanged.

On [seven development starts](timing-rim.csv) the original approaches hit four and the new approach hit six. This set deliberately includes three known failures. At 5.4 and 7.8 seconds per turn, the new approach hit in 5.45 and 5.42 seconds. At 7.6 seconds a timeout became an unpainted contact at 33.93°. The original recordings use several earlier controllers. The ring experiment was recorded as `carry`, which also changes solid timing. The final `rim` controller reproduced all 859 commands on those seven ring recordings.

On [eight fresh torus starts](timing-rim-validation.csv) both controllers hit 8/8 in 5.38 s on average. Both reproduced all 863 commands each. This small sample shows no gain on fresh starts. To repeat, use the previous comparison commands with `reacquire` and `rim`, fresh output directories, seed 613417, periods 1.6 2.7 4.9 6.3 7.4 8.6 12.9 22.6 and `--shapes torus`.

### Learning speed after launch

The `student_speed` experiment keeps the `rim` camera tracking, steering, launch decision, ring pursuit and fast cube network. A small network replaces the final speed formula on slow solid crossings. It reads estimated gap, time to the selected crossing, closing speed, motor delay and speed feedback. It has no input for the simulator's shape, period or pose. The timing version also gets the gap left after traveling at 1.32 m/s for the remaining time and a flag for the last 300 ms. Those features encode two choices from the original controller.

We trained on 566 commands from the 16 solid swims of the 458112 tuning panel. The 739253 comparison used 589 commands from separate starts and periods. Both panels included misses. Training excludes forced commands and the initial tick. Each fit used seed 73, 600 full passes over the training set, AdamW and a learning rate of 0.01. Each nonlinear network has two layers of 32 units with SiLU activations.

| [Recorded command error](timing-student.csv) | Mean absolute error (m/s) | On 54 changes of at least 0.1 m/s |
| --- | ---: | ---: |
| Repeat previous proposal | 0.060 | 0.468 |
| Linear regression | 0.105 | 0.070 |
| Five-input network | 0.043 | 0.083 |
| Seven-input timing network | 0.029 | 0.056 |

We chose the timing network after seeing these errors. On [the same starts in Unreal](timing-student-live.csv), it hit 12/16 compared with 13/16 for the original controller. Both hit all eight starts at 13.6 and 21.4 s per turn. The 7.6 s spiky sphere went from 23.03° to 26.05°, just outside the 25.71° limit. On the twelve shared hits both averaged 19.14 s. Including the misses at 67.75 s raised the average cost from 28.09 s to 31.29 s. The network controlled 588 of the 5,759 decisions. Exact replay checked every decision against the recorded student commands and required the original checkpoint hash.

On [eight fresh starts](timing-student-fresh.csv) the frozen student and `rim` each hit 7/8 and averaged 17.74 s on the same seven hits. Both hit all four targets at 8.2 s per turn. At 15.8 s both touched the cube at 26.53° after 35.23 s. With the miss charged the full deadline, mean cost was 23.99 s for each. This checks only two new speeds and two initial orientations. The earlier loss on the spiky sphere and the small sample leave equal accuracy unproven. We kept the original speed formula.

In the result tables, `student_ticks` counts requests by the new network, `cross_ticks` counts all slow crossing requests, and `neural_ticks` counts the separate fast cube network. The torus is excluded because the new model never controls the ring approach.

Run from the python directory. Use the two original `reacquire` recordings described above, with the same shape order. The checkpoint is local and training refuses to overwrite it.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.crossing_student ../Local/uncertainty-reacquire ../Local/reacquire-validation ../Local/errors-new.csv --checkpoint runs/crossing-1/model.pt
$out = '../Local/student-new'
& $py -m autonomous.solid_trial $out --seed 739253 --periods 7.6 9.4 13.6 21.4 --shapes spiky cube octahedron cylinder --variant student_speed
& $py -m autonomous.interception $out --arm student_speed
& $py -m autonomous.facet_report ../Local/live-new.csv ../Local/reacquire-validation $out --contacts-only --shapes spiky cube octahedron cylinder
foreach ($arm in 'student_speed','rim') {
    $dir = "../Local/student-new-$arm"
    & $py -m autonomous.solid_trial $dir --seed 843921 --periods 8.2 15.8 --shapes spiky cube octahedron cylinder --variant $arm
    & $py -m autonomous.interception $dir --arm $arm
}
& $py -m autonomous.facet_report ../Local/fresh-new.csv ../Local/student-new-rim ../Local/student-new-student_speed --contacts-only
```

### Rechecking a launch after 300 ms

**Installed mixed default** — With the existing readers and speed head installed,
`autonomous.solid_trial` selects `glimpse`. It builds on `horizon` and `follow`, which keep
the speed formula and torus approach from `rim` and adds a course correction
after launch. Choose `--variant horizon` for the preceding controller.

The first forecast sometimes improves while the fish accelerates. In the 7.6 s octahedron recording the predicted angular gap grew from about 7° at launch to 44° just 300 ms later. A fish following the original plan touched 59.41° from the center. The revised controller estimates this gap from the difference between the remaining plan time and the nearest fitted paint crossing, multiplied by the observed rotation rate and wrapped to one turn. It can steer in the direction of rotation while advancing the speed request. It leaves the original steering deadline intact.

We compared three rules on moving targets. The changes apply only to slow solid crossings with more than 550 ms left to steer. Each controller keeps the ring approach and fast cube network.

* `revise` checks at 300 ms and acts when the projected paint has moved at least 0.16 radians past the desired contact. It shifts aim by up to 18 cm and advances acceleration by up to 220 ms.
* `calibrated` uses a ridge regression trained on 28 contacts to predict the absolute contact error of the unchanged approach. Its inputs are signed angular gap, fitted spin rate, lateral speed estimate, forecast uncertainty and remaining crossing time. It intervenes on late approaches when predicted error reaches 0.41 radians. [Recorded predictions](launch-error.csv) include the two rules' proposed shifts.
* `follow` allows a 22.5 cm correction if the projected gap exceeds half a radian. If the first check made no adjustment, it checks again at 700 ms. It never adds two corrections on the same approach.

On [16 development starts](launch-calibrated.csv) the learned rule preserved all 13 hits and recovered the cube and cylinder at 9.4 s per turn. The octahedron improved from 59.41° to 27.51° at 7.6 s and still missed. Average cost with the 67.75 s miss penalty fell from 28.09 to 21.63 s. Replay reproduced all 5,768 commands. The 16 starts use periods and seeds outside training, but we examined the misses while designing the correction.

On [the first eight starts](launch-follow.csv), `follow` improved from 5/8 to 8/8 and reduced mean cost from 36.68 to 16.49 s. The octahedron hit at 19.21° after 9.82 s. Replay reproduced 2,641 commands. Separate checks preserved the earlier 2,894 commands across 16 solid swims at 1.3, 2.1, 3.6 and 5.4 s and all 863 commands on eight ring swims.

The [slower eight starts](launch-follow-slow.csv) at 13.6 and 21.4 s per turn retained all eight hits. The combined 16/16 is a development result on four moving solids. It excludes rings and uses the same initial conditions as the earlier 13/16 and 15/16 comparisons.

The [balanced 8.9 s experiment](launch-balanced.csv) crossed horizontal and vertical motion with both spin signs. It used four starting phases and four tilt bands across five shapes. `rim` scored 16/20 and `revise` scored 17/20 in live swims. Both reproduced their commands on replay. We used the misses to design `follow`.

We compared `follow` with the same 20 original recordings. For [17 unchanged swims](launch-changes.csv), every one of 5,934 commands was identical. These included 16 hits and one miss. At the first changed command we stopped using that recording and [ran the entire start again in Unreal](launch-retest.csv). All three reruns hit, including the vertical cylinder at 25.33°. Replay reproduced all 743 commands from the reruns. Combining unchanged trajectories with new runs gives 19/20 and a mean cost of 18.70 s against 27.01 s originally. This is a development comparison using mixed evidence. The remaining octahedron missed at 90.11° after swimming past the planned contact.

In a separate [leave-one-period-out analysis](launch-periods.csv), 60 contacts span 12 periods. Each fit excludes the evaluated period and any matching physical starts on other shapes. Predicting the training mean gave 10.54° mean absolute error. Linear ridge gave 9.71° and a Gaussian kernel gave 9.62°. These are estimates of uncorrected contact error. Only the linear fit was used for live steering. The offline comparison includes the 8.9 s panel, which was excluded from the frozen live fit.

From the python directory, use the original unmodified recordings and fresh output paths. The `stage` training panel has the same solid approach as `reacquire`. The fitter skips rings, timeouts and approaches without a usable observation at the decision tick.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.solid_trial ../Local/launch-balanced-rim --seed 517043 --balanced --periods 8.9 --shapes torus spiky cube octahedron cylinder --variant rim
& $py -m autonomous.launch_error ../Local/estimates.csv runs/launch-error-1/model.pt --train ../Local/uncertainty-reacquire ../Local/rotation-830271-10.2-stage ../Local/student-fresh-rim --test ../Local/reacquire-validation ../Local/launch-balanced-rim --comparison ../Local/periods.csv
& $py -m autonomous.solid_trial ../Local/launch-calibrated --seed 739253 --periods 7.6 9.4 13.6 21.4 --shapes spiky cube octahedron cylinder --variant calibrated
& $py -m autonomous.interception ../Local/launch-calibrated --arm calibrated
& $py -m autonomous.facet_report ../Local/learned.csv ../Local/reacquire-validation ../Local/launch-calibrated --contacts-only --shapes spiky cube octahedron cylinder
& $py -m autonomous.solid_trial ../Local/launch-balanced-revise --seed 517043 --balanced --periods 8.9 --shapes torus spiky cube octahedron cylinder --variant revise
& $py -m autonomous.facet_report ../Local/balanced.csv ../Local/launch-balanced-rim ../Local/launch-balanced-revise --contacts-only
foreach ($arm in 'rim','revise') {
    & $py -m autonomous.interception "../Local/launch-balanced-$arm" --arm $arm
}
& $py -m autonomous.changed_swims ../Local/launch-balanced-rim rim follow ../Local/changes.csv
$seeds = Import-Csv ../Local/changes.csv | Where-Object first_change -ne '' | ForEach-Object { $_.seed }
& $py -m autonomous.solid_trial ../Local/launch-follow-retest --seed 517043 --balanced --periods 8.9 --shapes torus spiky cube octahedron cylinder --variant follow --only-seeds $seeds
& $py -m autonomous.interception ../Local/launch-follow-retest --arm follow
foreach ($group in 'quick','slow') {
    $periods = if ($group -eq 'quick') { 7.6,9.4 } else { 13.6,21.4 }
    $dir = "../Local/follow-new-$group"
    & $py -m autonomous.solid_trial $dir --seed 739253 --periods 7.6 9.4 13.6 21.4 --period-filter $periods --shapes spiky cube octahedron cylinder --variant follow
    & $py -m autonomous.interception $dir --arm follow
    & $py -m autonomous.facet_report "../Local/follow-new-$group.csv" ../Local/reacquire-validation $dir --contacts-only --period-filter $periods --shapes spiky cube octahedron cylinder
}
```

### Fresh starts for the wider correction

On [20 new moving starts](launch-fresh.csv) the installed `follow` controller hit 18/20. It hit 4/5 at 6.4 s per turn, 5/5 at 11.2 and 17.3 s, and 4/5 at 24.3 s. Mean time on hits was 14.45 s. Charging both failures the full 67.75 s gave a mean cost of 19.78 s. Replay matched 6,825 commands. With only one start per shape at each speed, this panel cannot establish reliability at every orientation.

The only two failures were a cube at 6.4 s and an octahedron at 24.3 s. We ran [the previous controller on those two starts](launch-original-misses.csv). Its cube touched at 47.08° compared with 37.80° for `follow`. Both timed out on the octahedron. The original controller did not run the other 18 new starts.

We then treated the two failures as development cases. The [retry experiment](launch-retry.csv) allows one brake and another pass if the forecast shifts too far during a fast launch. On the cube, time to contact increased from 13.02 to 18.40 s and error fell to 29.17°. Both were misses. For the slow octahedron, the original fit placed the spin rate near 0.51 rad/s. The actual rate was 0.259 rad/s. Using only sustained views brought the estimate to 0.238 rad/s, but the tracker never became confident enough to commit. The [short return experiment](launch-relock.csv) accepted a partial view consistent with that arc. It committed near 0.245 rad/s, but at the scheduled time the fish still estimated 0.75 m to go. The swim timed out.

```powershell
$py = '..\.venv\Scripts\python.exe'
$panel = @('--seed','634381','--periods','6.4','11.2','17.3','24.3','--shapes','torus','spiky','cube','octahedron','cylinder')
& $py -m autonomous.solid_trial ../Local/fresh-all @panel --variant follow
& $py -m autonomous.interception ../Local/fresh-all --arm follow
foreach ($arm in 'rim','retry') {
    & $py -m autonomous.solid_trial "../Local/fresh-$arm" @panel --variant $arm --only-seeds 1055148048 784024734
    & $py -m autonomous.interception "../Local/fresh-$arm" --arm $arm
}
foreach ($arm in 'relock','finish_pass') {
    & $py -m autonomous.solid_trial "../Local/fresh-$arm" @panel --variant $arm --only-seeds 784024734
    & $py -m autonomous.interception "../Local/fresh-$arm" --arm $arm
}
```

In the [extended pursuit test](launch-finish_pass.csv), steering continued toward the estimated center while forward thrust stayed high. The octahedron made physical contact after 47.25 s at 65.99° from the paint. This remained a miss. All three follow-up strategies remain experimental.

### Can the network drive the entire approach?

The actor chooses pitch rate, yaw rate, speed and glide from the first
decision through first contact. The existing low-level pilot still turns
requests into body motion and handles reflexes. Two models use fixed World
features with a feedforward network or a GRU. Both predict turn rates
directly. Three others learn vision and control together. Each reduces
two 256 × 256 eyes to 32 × 32 by averaging, then uses three convolutions,
64 visual features and a GRU with 96 hidden units. They also receive
body and eye state, timing and motor feedback. Previous requested actions
are masked. A bearing prediction loss helps train the image encoder.
The network gets no teacher bearings during live swims.

Training used 44,195 decisions from 152 swims. Checkpoint selection used
20 development swims. The 28 held-out swims use different starts and
rotation periods (1.7, 2.6, 8.2, 8.5, 15.8 and 22.7 seconds per turn).
The stereo runs selected epochs 19/20 (CPU), 33/60 and 29/40 (RTX 3070).
The last run also shifts both images gradually by up to three reduced
pixels per axis and trains a compensating turn on clear distant views.

[Offline errors](full-policy-test.csv) cover 10,549 decisions including
732 changes. On changes, repeating the previous speed had 0.108 m/s mean
absolute error. Every trained policy exceeded 0.20 m/s. In the
[vision check](full-vision-probe.csv), freezing the visual features at
the first frame while replaying all other inputs raised the 60-epoch
model's mean turn error from 0.027 to 0.042 rad/s. The fish uses the
images, but this check cannot show whether it can recover from a bad turn.

[Live Unreal results](full-policy-live.csv) use the same five starts at
1.7 seconds per turn for each controller. The reference is the recorded
guided teacher. The broader follow evaluation uses different starts.
Only first contact counts, with a 67.75 s timeout. Exact replay matched
22,793 student decisions. The short stereo torus timeout included 34
forced ticks. Every other student swim had zero overrides.

| Controller | Painted | Off paint | Timeout |
| --- | --- | --- | --- |
| Guided reference | 4 | 1 | 0 |
| World · feedforward | 0 | 1 | 4 |
| World · GRU | 0 | 0 | 5 |
| Stereo · 20 epochs | 0 | 4 | 1 |
| Stereo · 60 epochs | 1 | 3 | 1 |
| Stereo · shifted views | 0 | 0 | 5 |

The 60-epoch model hit the torus at 5.37 s, matching the teacher's time.
It reached the cube and octahedron about 1.5 s earlier than the teacher
and missed both. The shifted-view model had the lowest turn error during
the first two seconds of replay yet timed out on every live swim. For
the next trial, collect teacher corrections on the student's own
trajectories and test paint phase and contact timing explicitly.

#### Reproduce the training and live trials

Use fresh output paths from `python` with the original Unreal recordings
under `Local`. The recordings and checkpoints stay local. For CUDA commands
use a CUDA build of PyTorch (tested with 2.11.0+cu128). On this desktop
the training shell used `$env:PYTHONPATH=(Resolve-Path ../Local/gpu-torch).Path`
for the GPU commands only. Live trials use the usual CPU environment.

```powershell
python -u -m autonomous.distill_shapes ../Local/pilot-data-1 --train ../Local/facet-all-1 ../Local/selective-1 ../Local/balanced-anchored-1 ../Local/facet-repeat-1 ../Local/mixed-anchor-fast-1 ../Local/launch-follow-fresh ../Local/launch-balanced-rim ../Local/launch-follow ../Local/launch-follow-slow ../Local/uncertainty-reacquire --dev ../Local/facet-default-1 --test ../Local/guided-mixed-1 ../Local/student-fresh-rim
python -u -m autonomous.imitation ../Local/pilot-data-1 ../Local/pilot-full-1 --hidden 96 --epochs 24 --absolute-steering --window-steps 40
python -u -m autonomous.pixel_policy ../Local/pilot-data-1 ../Local ../Local/pilot-eyes-1
python -u -m autonomous.train_pixel ../Local/pilot-data-1 ../Local/pilot-eyes-1 ../Local/pilot-stereo-2 --device cpu
python -u -m autonomous.train_pixel ../Local/pilot-data-1 ../Local/pilot-eyes-1 ../Local/pilot-stereo-gpu-1 --device cuda --epochs 60 --steps 50
python -u -m autonomous.train_pixel ../Local/pilot-data-1 ../Local/pilot-eyes-1 ../Local/pilot-stereo-recover-1 --device cuda --epochs 40 --steps 50 --recovery
python -m autonomous.policy_probe ../Local/pilot-data-1 ../Local/pilot-eyes-1 ../Local/pilot-full-1 ../Local/pilot-stereo-2 ../Local/pilot-stereo-gpu-1 ../full-vision-probe.csv --device cuda --recovery ../Local/pilot-stereo-recover-1
python -u -m autonomous.student_trial ../Local/pilot-data-1 ../Local/pilot-full-1 ../Local/guided-mixed-1 ../Local/full-live-1 --periods 1.7
python -u -m autonomous.student_trial ../Local/pilot-data-1 ../Local/pilot-stereo-2 ../Local/guided-mixed-1 ../Local/full-stereo-1 --periods 1.7 --students stereo
python -u -m autonomous.student_trial ../Local/pilot-data-1 ../Local/pilot-stereo-gpu-1 ../Local/guided-mixed-1 ../Local/full-stereo-gpu-1 --periods 1.7 --students stereo_extended
python -u -m autonomous.student_trial ../Local/pilot-data-1 ../Local/pilot-stereo-recover-1 ../Local/guided-mixed-1 ../Local/full-stereo-recover-1 --periods 1.7 --students stereo_recovery
python -m autonomous.full_report ../full-policy-live.csv ../Local/guided-mixed-1 ../Local/full-live-1 ../Local/full-stereo-1 ../Local/full-stereo-gpu-1 ../Local/full-stereo-recover-1 --errors ../full-policy-test.csv ../Local/pilot-full-1 ../Local/pilot-stereo-2 --extended ../Local/pilot-stereo-gpu-1 --recovery ../Local/pilot-stereo-recover-1
```

#### Replay both camera pairs

The [paired viewer](https://ssullivan.github.io/colony/unreal/guide/interception/arrival.html#full)
uses the same simulation clock for both swims. The graph shows the distance
between centers and the magnitude of fish displacement per 50 ms, derived
from Unreal positions for scoring only. The controller sees the original
camera samples. The guide uses compressed copies of the two eyes, holding
the last decision frame after each swim ends.

From `python`, regenerate the published assets with the original panels
and the guide checkout as the destination.

```powershell
python -m autonomous.export_policy_guide ../Local/pages-publish-e9490cb/unreal/guide/interception/data/policy ../Local/guided-mixed-1 ../Local/full-stereo-gpu-1
```

### How well does follow transfer to new angles?

With seed 903177, each period had four starts per shape across the torus,
spiky sphere, cube, octahedron and cylinder. Varying the axis, direction,
phase and tilt gave **52 painted first contacts in 60 swims**. Replay
matched all 16,052 decisions. The small samples per combination leave
uncertainty about performance at other angles.

| Seconds per turn | Painted | Remaining failures |
| --- | --- | --- |
| 1.9 | 20/20 | None |
| 6.8 | 15/20 | Three cubes, one spiky sphere and one cylinder |
| 22.1 | 17/20 | One cube timeout and two octahedra |

In a separate diagnostic on two earlier failures, the experimental
`diagonal` variant allows an earlier retry on a fast cube and counts
lateral travel when planning a slow approach. The cube at 6.4 s per
turn scored narrowly (25.08° at 18.27 s). The octahedron at 24.3 s
changed from a timeout to a miss (65.63° at 46.77 s). These selected
retries in [launch-diagonal.csv](launch-diagonal.csv) do not enter the
60-swim score.

Run from `python` in PowerShell with the Unreal workers ready.

```powershell
foreach ($period in '1.9','6.8','22.1') {
    $dir = "../Local/angle-follow-$period"
    python -m autonomous.solid_trial $dir --seed 903177 --balanced --periods 1.9 6.8 22.1 --period-filter $period --shapes torus spiky cube octahedron cylinder --variant follow
    python -m autonomous.facet_report "../angle-follow-$period.csv" $dir --contacts-only
    python -m autonomous.interception $dir --arm follow
}
python -m autonomous.solid_trial ../Local/launch-diagonal --seed 634381 --periods 6.4 11.2 17.3 24.3 --shapes torus spiky cube octahedron cylinder --variant diagonal --only-seeds 1055148048 784024734
```

### What changed with Horizon?

Horizon keeps the existing speed network. A large phase error can move
the aim by up to 34 cm (51 cm on a cube). If no correction was made,
a low-uncertainty estimate with 0.45–0.8 s left can bring contact forward
or delay it by up to 160 ms. For octahedra, a gap of up to 1.8 s between
glimpses can belong to one slow pass if a single slope fits both sides.
After a long observed arc the planner can also use the fitted constant
rate uncertainty to attempt one return during a blackout.

On the [60 development starts](horizon-matched.csv) Horizon scored
20/20, 19/20 and 19/20 at 1.9, 6.8 and 22.1 seconds per turn. This
recovered six misses without losing a hit. A cube still missed at 6.8
and another timed out at 22.1. With misses and timeouts charged 67.75 s,
mean cost fell from 18.78 to 13.28 s. Replay reproduced every command
on 49 starts. We reran the other 11 in Unreal and verified all 3,844
decisions. The paired viewer includes all 11, including both failures.

The [fresh panel](horizon-fresh.csv) scored 19/20. The cylinder at 1.4 s
missed at 44.96°. [Follow matched all 5,641 commands](horizon-fresh-changes.csv)
on these swims. This checks for regressions but leaves the size of the
improvement on new starts uncertain. The 60-start panel informed tuning.

Run from `python` using fresh output paths. Use the original Follow panels
above. For the matched table, join the original and rerun CSVs by seed,
carrying forward only starts with an empty first_change field.

```powershell
foreach ($p in '1.9','6.8','22.1') {
    $csv = "../Local/horizon-diff-$p.csv"
    python -m autonomous.changed_swims "../Local/angle-follow-$p" follow horizon $csv
    $ids = @(Import-Csv $csv | Where-Object first_change -ne '' | ForEach-Object { $_.seed })
    if (!$ids.Count) { continue }
    $dir = "../Local/horizon-run-$p"
    python -m autonomous.solid_trial $dir --seed 903177 --balanced --periods 1.9 6.8 22.1 --period-filter $p --shapes torus spiky cube octahedron cylinder --variant horizon --only-seeds $ids
    python -m autonomous.facet_report "../Local/horizon-results-$p.csv" $dir --contacts-only
    python -m autonomous.interception $dir --arm horizon
    python -m autonomous.export_policy_guide ../Local/pages-publish-e9490cb/unreal/guide/interception/data/policy "../Local/angle-follow-$p" $dir --period $p
}
python -m autonomous.solid_trial ../Local/horizon-fresh-1 --seed 392763 --periods 1.4 6.5 12.7 23.6 --shapes torus spiky cube octahedron cylinder --variant horizon
python -m autonomous.facet_report ../horizon-fresh.csv ../Local/horizon-fresh-1 --contacts-only
python -m autonomous.interception ../Local/horizon-fresh-1 --arm horizon
python -m autonomous.changed_swims ../Local/horizon-fresh-1 horizon follow ../horizon-fresh-changes.csv
```

### Catching an inbound cube and avoiding the cylinder rim

Glimpse uses four consecutive observations of a near-front painted cube
after at least ten seconds with no fitted spin rate. A narrowing angle
and a short remaining approach can justify accelerating before a full
rate fit. For a faster moving cube it first gives the existing course
correction 300 ms to act, then increases steering toward the predicted
intercept if no positive time advance was requested.

On [five selected cube starts](glimpse-cubes.csv), all scored, including
the slow timeout at 19.47 s and the 6.8 s miss at 18.77° from center.
In the [80-start comparison](glimpse-matched.csv) the 60-angle set went
from 58 to 60 hits. The earlier transfer set stayed at 19/20. Both sets
now include tuning cases. Four command sequences changed. All four
and three additional controls were rerun. The remaining 73 outcomes
are supported by exact replay. Mean time charging failures 67.75 s
fell from 14.23 to 12.96 s.

For cylinders above 4 rad/s, Tangent offsets aim by up to 9.5 cm along
the outgoing paint direction and adds up to 25 ms to the speed planner's
time allowance. [Eight tuning cases](tangent-cylinders.csv) went from
5/8 to 8/8. Glimpse reproduced all 1,233 Tangent commands. A separate
55 ms delay-only trial failed geometry validation on a cylinder contact
1.002 cm inside the surface and was excluded. The 1 cm tolerance is unchanged.
On the [new cylinder starts](glimpse-fast-check.csv) Horizon scored 5/8 and
Glimpse 7/8. Neither controller scored on the earlier 1.4 s miss.

From `python` with the original recorded panels, run in a clean output
directory tree. The paired guide uses the Horizon and Tangent recordings
for the cylinder tuning set and Horizon and Glimpse for the cube comparisons.

```powershell
foreach($p in 'angle-follow-1.9','angle-follow-6.8','horizon-run-6.8','angle-follow-22.1','horizon-run-22.1','horizon-fresh-1'){
 $source=if($p.StartsWith('angle')){'follow'}else{'horizon'}
 python -u -m autonomous.changed_swims "../Local/$p" $source glimpse "../Local/diff-glimpse-$p.csv"; if($LASTEXITCODE){throw 'diff'}
}
python -u -m autonomous.solid_trial ../Local/glimpse-cubes-3 --seed 903177 --balanced --periods 1.9 6.8 22.1 --shapes torus spiky cube octahedron cylinder --variant glimpse --only-seeds 1066394684 886994857 649484627 629481071 778428184
python -u -m autonomous.solid_trial ../Local/glimpse-fast-2 --seed 392763 --periods 1.4 6.5 12.7 23.6 --shapes torus spiky cube octahedron cylinder --variant glimpse --only-seeds 1097845537
python -u -m autonomous.solid_trial ../Local/glimpse-vertical-1 --seed 392763 --periods 1.4 6.5 12.7 23.6 --shapes torus spiky cube octahedron cylinder --variant glimpse --only-seeds 844076712
python -m autonomous.glimpse_report ../Local ../glimpse-matched.csv
python -u -m autonomous.solid_trial ../Local/fast-angles-horizon --seed 813897 --balanced --periods 1.3 1.5 --shapes cylinder --variant horizon
python -u -m autonomous.solid_trial ../Local/fast-angles-tangent --seed 813897 --balanced --periods 1.3 1.5 --shapes cylinder --variant tangent
python -u -m autonomous.solid_trial ../Local/fast-check-horizon --seed 649271 --balanced --periods 1.2 1.4 --shapes cylinder --variant horizon
python -u -m autonomous.solid_trial ../Local/fast-angles-glimpse --seed 649271 --balanced --periods 1.2 1.4 --shapes cylinder --variant glimpse
python -m autonomous.interception ../Local/fast-angles-tangent --arm glimpse --recorded-arm tangent
python -u -m autonomous.export_policy_guide ../Local/pages-publish-e9490cb/unreal/guide/interception/data/policy ../Local/horizon-run-6.8 ../Local/horizon-run-22.1 --compare ../Local/glimpse-cubes-3 ../Local/fast-angles-horizon ../Local/fast-angles-tangent ../Local/horizon-fresh-1 ../Local/glimpse-fast-2
python -u -m autonomous.solid_trial ../Local/glimpse-holdout-1 --seed 415683 --balanced --periods 1.1 --shapes torus spiky cube octahedron cylinder
```

### Contact checks at 1.1 seconds per turn

The first 20-swim panel at 1.1 seconds per turn with seed 415683 was
rejected. Unreal logged first impact points on two octahedra where
the sum of absolute local coordinates differed from 42.5 cm by 1.083
and 1.176 cm. This is the octahedron's local surface equation residual,
not perpendicular distance to the face. The validation limit is 1 cm.
An isolated rerun requesting a 4.17 ms maximum physics substep still
failed on one of the two starts. [Out-of-tolerance points](glimpse-contact-audit.csv)
also include the rejected delay-only cylinder trial. Neither rejected
experiment contributes to a success count. The controller never sees
these simulator contact coordinates.

Independent runs using the same seed and one mesh per panel isolated the
geometry failure to the octahedron. [Valid first contacts](glimpse-independent.csv)
scored 4/4 on the torus, 3/4 on the spiky sphere, 2/4 on the cylinder and
1/4 on the cube. All 2,248 commands on these four panels replayed exactly.
The octahedron run failed separately. The 16 valid swims give no estimate
for that shape. The mixed panel remains unscored.

The original cube speed model trained on 1.5–5.6 rad/s. A 1.1 s turn
requires about 5.71 rad/s. Rapid keeps the same network but samples
3–8 rad/s and penalizes lateness in angular units. It trained for 700
steps of 2,048 synthetic approaches on an RTX 3070. At seed 784148,
on 20 batches of 1,024 synthetic swims, mean loss on the rapid objective
fell from 0.04437 to 0.02472. On the original swept objective the loss
rose from 0.00368 to 0.00535. Compare models only within an objective.

In [four paired cube swims](rapid-cubes.csv), Rapid scored 2/4 versus
1/4 for Glimpse. It recovered two misses, lost the previous hit and
missed the fourth by a wider angle. All 592 Rapid decisions replayed
exactly. Keep Rapid experimental.

```powershell
foreach ($shape in 'torus','spiky','cube','cylinder','octahedron') {
    python -m autonomous.solid_trial "../Local/glimpse-independent-$shape" --seed 415683 --balanced --periods 1.1 --shapes $shape --variant glimpse
}
python -m autonomous.face_speed runs/face-speed-rapid-1/model.pt --swept --rapid --device cuda
python -m autonomous.solid_trial ../Local/rapid-cube-1 --seed 415683 --balanced --periods 1.1 --shapes cube --variant rapid
python -m autonomous.facet_report ../rapid-cubes.csv ../Local/glimpse-independent-cube ../Local/rapid-cube-1 --contacts-only
python -m autonomous.export_policy_guide ../Local/pages-publish-e9490cb/unreal/guide/interception/data/policy ../Local/glimpse-independent-cube ../Local/rapid-cube-1 --speed
```

### Blending two trained speed models

The experimental `entry` variant uses Glimpse for steering. It blends
the two cube speed requests using measured closing speed and angular
rate when the fish starts its final approach. At 5.65 rad/s or above,
Rapid has full weight below 0.78 m/s, tapering to zero at 0.96 m/s.
The weight also tapers to zero between 5.65 and 5.4 rad/s. The controller
holds the weight through the approach to avoid switching during acceleration.

On [the four tuning starts](entry-cubes.csv), Entry scored 4/4 versus
1/4 for Glimpse and 2/4 for Rapid. A separate panel with seed 818417
was rejected because cube 1198409064 had a surface residual of 1.015 cm.
On [a second group](entry-fresh.csv), Entry scored 2/4 versus 1/4 for
Glimpse. Both missed the two horizontal crossings. This small result
leaves the reliability of the blend uncertain. Glimpse stays the default.

With both speed checkpoints installed, run from `python`.

```powershell
python -m autonomous.solid_trial ../Local/entry-cube-1 --seed 415683 --balanced --periods 1.1 --shapes cube --variant entry
python -m autonomous.facet_report ../entry-cubes.csv ../Local/glimpse-independent-cube ../Local/entry-cube-1 --contacts-only
python -m autonomous.export_policy_guide ../Local/pages-publish-e9490cb/unreal/guide/interception/data/policy ../Local/glimpse-independent-cube ../Local/entry-cube-1 --speed
foreach ($arm in 'entry','glimpse') {
    python -m autonomous.solid_trial "../Local/entry-check-$arm" --seed 503291 --balanced --periods 1.1 --shapes cube --variant $arm
    python -m autonomous.interception "../Local/entry-check-$arm" --arm $arm
}
python -m autonomous.facet_report ../entry-fresh.csv ../Local/entry-check-glimpse ../Local/entry-check-entry --contacts-only
```

### Fast cube steering

These experiments reuse the two trained speed heads in Entry. Steering and the
limits on the Rapid blend are hand-written. Only first contact counts, with the
same 25.71° paint limit throughout. Glimpse remains the default.

| Controller | 1.1 s development | 1.1 s follow-up | 1.0 s |
| --- | --- | --- | --- |
| glimpse | 2/8 | 4/4 | rejected |
| entry | 6/8 | — | — |
| tangent_cube | 4/8 | — | — |
| sweep | 6/8 | 3/4 | 0/4 |
| aligned | 7/8 | 3/4 | 0/4 |
| edge | — | 3/4 | 1/4 |
| arc_cube | — | 3/4 | 2/4 |

Tangent shifts the aim 11 cm along paint travel. Sweep adds steering for
oblique approaches and limits the Rapid blend using predicted lateral offset.
Aligned gates the steering and shift on agreement between that offset and
paint travel. Edge and Arc change braking as well as increasing the shift
to 16.5 and 26 cm. The follow-up includes tuning runs. Each column uses
different starts, so avoid attributing differences across columns to speed alone.
The one-second Glimpse panel failed the 1 cm surface tolerance and has no score.

The [development](cube-directions.csv) and [follow-up](cube-extremes.csv)
tables give signed impact angles. Positive along-track means ahead of the
paint. Clearance measures distance to the second nearest face. On start
610313406 Aligned touched an edge 0.17 s earlier than Glimpse and missed.

From `python`, use balanced moving cube trials with seeds 415683 and 503291
for development, 291735 for follow-up and 708533 for one second. Repeat with
each tested variant in a separate directory. For example

```sh
python -m autonomous.solid_trial ../Local/arc-708533 --seed 708533 --balanced --periods 1.0 --shapes cube --variant arc_cube
python -m autonomous.interception ../Local/arc-708533 --arm arc_cube
```

To rebuild both tables and the stereo comparisons from the original run
directories, group only scored panels with identical ordered tasks.

```sh
python -m autonomous.cube_approach ../cube-directions.csv --group ../Local/glimpse-independent-cube ../Local/entry-cube-1 ../Local/tangent-cube-415683 ../Local/sweep-415683 ../Local/aligned-415683 --group ../Local/entry-check-glimpse ../Local/entry-check-entry ../Local/tangent-cube-503291 ../Local/sweep-503291 ../Local/aligned-503291
python -m autonomous.cube_approach ../cube-extremes.csv --group ../Local/glimpse-fresh-291735 ../Local/sweep-fresh-291735 ../Local/aligned-291735 ../Local/edge-291735 ../Local/arc-291735 --group ../Local/sweep-fresh-708533 ../Local/aligned-708533 ../Local/edge-708533 ../Local/arc-708533
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/glimpse-independent-cube ../Local/aligned-415683 --speed-panels ../Local/entry-check-glimpse ../Local/aligned-503291 ../Local/glimpse-fresh-291735 ../Local/aligned-291735
```

### Stereo outline refinement on fast cubes

Arc SR passes native warped stereo samples and two proposed outlines to
`ObjectSR(history=1)` before the frozen facet reader. Each eye retains its
original proposal on rejection. The controller still estimates depth from
stereo disparity. Refinement fits the object's outer boundary and cannot
recover paint hidden behind the cube.

In 975 scorable proposed views from the eight Arc swims (708533 and 291735),
single-frame refinement changed 525 left proposals and up to eight frames
of history changed 197. Median center errors in pixels were 0.689 original,
0.724 single and 0.703 temporal. The reader accepted 237, 237 and 236 paint
readings respectively. On the same 231 readings accepted by all three,
median angular errors were 4.44°, 4.44° and 4.49°. Frames share trajectories.

The [matched live runs](cube-outline.csv) scored 3/4 for both Arc and Arc SR
at 1.1 s (291735) and 0/4 for both at 1.0 s (362913). The separate 708533
SR run failed the surface check by 0.095 cm beyond tolerance. Its four
swims are unscored. Only the single-frame method drove the fish.

The first_touch experiment fine-tunes the swept speed network for 700 GPU
updates using a soft first-entry probability at three samples per motor tick.
It integrates over uncertain lateral motion and contact margins. The model
does not observe the sampled lateral position. On 65,536 synthetic trials
(seed 663245) mean loss fell from 0.505 to 0.230. In Unreal it arrived late
on all four 708533 starts and scored 0/4. The 291735 panel failed the
surface check at 1.018 cm. Glimpse remains the default.

Run from `python` with the original camera and speed checkpoints.

```sh
python -m autonomous.outline_trial ../Local/outline-fast.csv ../Local/arc-708533 ../Local/arc-291735
python -m autonomous.first_touch runs/face-speed-2/model.pt runs/first-touch-1/model.pt --device cuda
python -m autonomous.solid_trial ../Local/sr-362913-arc_sr --seed 362913 --balanced --periods 1.0 --shapes cube --variant arc_sr
python -m autonomous.interception ../Local/sr-362913-arc_sr --arm arc_sr
python -m autonomous.cube_approach ../cube-outline.csv --group ../Local/arc-291735 ../Local/arc-sr-291735 --group ../Local/sr-362913-arc_cube ../Local/sr-362913-arc_sr
```

The [deadline comparison](cube-deadline.csv) advances Arc's speed request by
up to one physics tick (16.7 ms) with `--variant arc_early`. At one turn
per second it moved from 0/4 to 1/4 on 362913 and from 2/4 to 1/4 on
708533. The requested advance does not guarantee an earlier impact.

### Rotation-aligned paint readings

The `paint_detail` controller samples the native stereo pair on a 65×65
grid centered on the estimated front plane. It measures the dark patch
centroid when contrast, size and position are plausible. The temporal
version translates up to three recent probability maps by apparent cap
motion, using the previous rotation estimate and the camera poses.
The approximation ignores changes of slant and drops samples more than
0.62 radians away. The gate requires a track spanning at least 5 radians,
an original discrepancy over 0.14 in unit-vector distance and an improvement
over 0.045. The original neural reading determines visibility throughout.

In each replay, four independent trackers consume identical accepted frames.
The following are median errors in degrees on matched observations. Forecasts
begin after two seconds. Each forecast propagates the current estimate with
no later images, scored against a future logged orientation. Samples overlap.
This tests prediction during missing observations, without simulating
closed-loop steering in a blackout.

| Recordings | Measure | Samples | Original | Native | Aligned | Gated |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Cube 708533 and 291735 | Reading | 238 | 4.53 | 4.95 | 4.95 | 4.37 |
| Same | 1 s | 710 | 3.45 | 3.95 | 3.94 | 3.28 |
| Same | 3 s | 390 | 4.75 | 5.58 | 5.64 | 4.47 |
| Cube 362913 and cylinder 415683 | Reading | 251 | 4.13 | 4.66 | 4.20 | 3.79 |
| Same | 1 s | 735 | 2.12 | 2.45 | 2.45 | 2.21 |
| Same | 3 s | 415 | 2.70 | 2.77 | 2.77 | 2.52 |

In live trials, gated refinement preserved all 12 hit or miss outcomes.
Cube starts 708533 and 362913 at 1.0 s scored 2/4 and 0/4 with both Arc
and refinement. Cylinder starts 415683 at 1.1 s scored 2/4 with Glimpse
and refinement. All 1,811 commands across the 12 refined swims replayed
exactly. A separate steering experiment, `late_turn`, ramped the lateral
offset to 36 cm from 1.15 to 0.60 s before planned arrival. Both cube
groups failed the surface check (maximum deviations 1.040 and 1.814 cm
respectively). All eight steering swims remain unscored.

```sh
python -m autonomous.detail_audit ../Local/blind-gate.csv ../Local/arc-708533 ../Local/arc-291735
python -m autonomous.detail_audit ../Local/blind-validation.csv ../Local/sr-362913-arc_cube ../Local/glimpse-independent-cylinder
python -m autonomous.solid_trial ../Local/detail-live-362913 --seed 362913 --balanced --periods 1.0 --shapes cube --variant paint_detail
python -m autonomous.interception ../Local/detail-live-362913 --arm paint_detail
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/arc-708533 ../Local/detail-live-708533 --detail-panels ../Local/sr-362913-arc_cube ../Local/detail-live-362913 ../Local/glimpse-independent-cylinder ../Local/detail-live-415683
```

### First contact along the hull

The optional `--hull` audit uses the simulator's collision pose to transform
the first hit into swimmer coordinates. Positive X is toward the nose.
These logged poses are used for scoring only. The pressure hull extends
14 cm either side of the center along X. The logged point can differ from
the ideal box surface during solver penetration.

On eight [one-second development starts](cube-turns.csv), Arc scored 2/8.
Directing the last 0.4 seconds of turns along the painted patch at 0.95 rad/s
scored 1/8, with five hits on the rear half of the hull including misses.
Turning against it at 1.15 rad/s scored 2/8. Aiming 22 cm along paint motion
and up to 10 cm across it while advancing the speed request 38 ms scored
4/8. Advancing speed alone with the original Arc steering also scored 4/8,
all on seed group 362913. The advance changes a network input, so the
actual contact time can shift by a different amount.

Velocity Arc projects inertial lateral velocity onto the observed direction
of paint travel when the speed network takes control. It freezes a linear
advance from zero at 0.04 m/s to 38 ms at 0.12 m/s. Both speed experiments
scale the adjustment from zero to full over 5.4 to 6.05 rad/s. On the
development starts this rule reproduced all commands of the fixed advance
on 362913 and Arc on 708533, equivalent to 6/8 in replay.

In the [separate live comparisons](cube-velocity.csv) the fixed advance
scored 1/12 and Velocity Arc scored 4/12. Both missed all four 0.9 s starts.
Each period used a different balanced group. The fixed results were seen
before testing Velocity Arc, so these are exploratory comparisons. A further
0.9 s test, Rate Arc, raised the maximum advance to 75 ms by 6.9 rad/s.
It missed twice ahead and twice behind the paint. Glimpse remains the default.

From `python`, run both `arc_38` and `velocity_arc` with the same seed at
each period (482360 at 0.9 s, 482361 at 1.0 s, 482362 at 1.1 s).

```sh
python -m autonomous.solid_trial ../Local/velocity19-10 --seed 482361 --balanced --periods 1.0 --shapes cube --variant velocity_arc
python -m autonomous.interception ../Local/velocity19-10 --arm velocity_arc
python -m autonomous.cube_approach ../cube-turns.csv --hull --group ../Local/sr-362913-arc_cube ../Local/follow_through-362913 ../Local/cut_back-362913 ../Local/bevel-362913 ../Local/arc_38-362913 --group ../Local/arc-708533 ../Local/follow_through-708533 ../Local/cut_back-708533 ../Local/bevel-708533 ../Local/arc_38-708533
python -m autonomous.cube_approach ../cube-velocity.csv --hull --group ../Local/check38-10 ../Local/velocity19-10 --group ../Local/check38-11 ../Local/velocity19-11 --group ../Local/check38-9 ../Local/velocity19-9
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/check38-10 ../Local/velocity19-10 --velocity-panels ../Local/check38-11 ../Local/velocity19-11 ../Local/check38-9 ../Local/velocity19-9
```

### Which motion inputs predict contact?

We measured one snapshot per recorded swim, beginning at tick 10 and
taking the first positive gap at or below 1.6 m. This is a predictive
study across existing controllers. It cannot establish the consequences
of changing their actions. Labels were paint at first touch, angle in
degrees and seconds to first contact. We excluded 27 timeouts and one swim
without a qualifying observation, so hit probability is conditional on
recorded contact. The 1,243 retained swims include 505 cubes, 277 cylinders,
159 octahedra, 153 spiky spheres, 136 tori and 13 spheres at 89 periods.

| Group | Count | Measurements available by the decision tick |
| --- | ---: | --- |
| Timing | 5 | Gap, planned time or distance estimate, closing speed, absolute spin, largest transverse component of fitted axis |
| Object | 25 | Lateral position and three seconds of forecasts, finite differences for velocity and acceleration, range, bearing, miss distance and closest approach |
| Paint | 46 | Spin estimate, fitted axis, phase, tangent, predicted mark, contact window and 29 forecasts spaced by 250 ms |
| Quality | 18 | Age, visibility, uncertainty, confidence, outline tracking and recent detections |
| Body | 17 | Inertial velocity, heading, angular rates, motor state, estimated delay and bias |
| Relative | 14 | Projected offsets, relative velocity along and across paint travel, residual closing distance |
| History | 44 | Recent observations, speed, bearing and changes in target estimates |

The first five are reconstructed timing features. For solids, recent visible
normals determine a principal axis whose sign comes from observed motion.
Tori use the ring track. Missing quantities use zeros or the defined
fallback estimates. The relative paint displacement uses a nominal 42.5 cm
radius. The pursuit forecast can include a ring contact offset. These are
sensor-derived proxies. Neither object metadata, future frames, simulator
positions nor the result of the swim are model inputs.

We used five folds with equal total weight per start group. Start IDs are
reduced modulo the shape offset to group related scenarios. The speed test
withholds complete periods and also removes matching starts from training.
Each fold fits its own normalization. [Individual rankings](motion-screen.csv)
add one channel at a time to a ridge regression with penalty 0.25.
[Group comparisons](motion-inputs.csv) add and remove groups using 80 AdamW
updates. [Regularized comparisons](motion-compact.csv) average three networks
trained for 45 updates with 25% dropout. The neural loss combines binary
cross entropy, smooth L1 on angle divided by 30 and smooth L1 on log(1+time).

| Larger regularized predictor on unseen speeds | Brier score | Angle MAE | Time MAE |
| --- | ---: | ---: | ---: |
| Five timing inputs | 0.15511 | 9.678° | 0.785 s |
| Ten selected inputs | 0.15048 | 9.359° | 0.831 s |
| All 169 inputs | 0.21444 | 10.538° | 0.841 s |

The compact set adds paint uncertainty, gap minus closing speed times planned
time, estimated forward component of paint direction, horizontal bearing and
yaw rate. Selection followed the individual screen on these folds. Treat
the compact results as exploratory. On held-out starts the larger five-input
predictor had a slightly better Brier score (0.14837 versus 0.15049).

### Wider terminal speed policy

Separately, Rapid grew from 32 and 24 hidden units to 128, 96 and 64.
Both runs used the same five live features, swept clearance objective,
training seed, 700 updates and RTX 3070. Mean synthetic loss on the same
131,072 examples (seed 48831) fell from 0.02450 to 0.01963. In Unreal the
larger speed policy arrived late. The calibrated variant advances its
speed deadline by another 80 ms, based on the observed 1.6 s misses.

| Period and start group | Rapid | Wide | Wide with advance |
| --- | --- | --- | --- |
| 1.6 s · 482367 | 4/4 | 0/4 | 4/4 |
| 1.3 s · 482364 | 3/4 | rejected | — |
| 1.1 s · 415683 | 2/4 | rejected | — |
| 1.1 s · 482362 | rejected | 0/4 | 1/4 |
| 1.0 s · 482361 | rejected | rejected | — |
| 0.9 s · 482360 | rejected | rejected | — |

Rejected groups failed the surface tolerance and remain unscored. Only
one group supports a direct comparison of the two network sizes. The
timing adjustment recovered hits without outperforming the original.

```sh
python -m autonomous.face_speed runs/face-speed-wide-rapid-1/model.pt --swept --rapid --wide --device cuda
python -m autonomous.solid_trial ../Local/size20-wide_rapid-482367 --seed 482367 --balanced --periods 1.6 --shapes cube --variant wide_rapid
python -m autonomous.motion_study ../Local ../Local/motion-inputs20.json
python -m autonomous.motion_study ../Local/motion-inputs20.json ../motion-inputs.csv --evaluate cuda
python -m autonomous.motion_study ../Local/motion-inputs20.json ../motion-compact.csv --evaluate cuda --regularize
python -m autonomous.motion_screen ../Local/motion-inputs20.json ../motion-screen.csv
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/size20-rapid-482367 ../Local/size20-wide_rapid-482367 --capacity-panels ../Local/size20-wide_rapid-482362 ../Local/size20-wide_lead-482362
```

### Ten-input deadline policy

Five networks trained on the GPU choose an adjustment when Arc commits
to a fast cube approach. Each uses a 10 → 24 → 16 → 5 MLP with SiLU and
15% dropout during training. Inputs are measured gap, planned time, closing
speed, spin speed, largest transverse axis component, angular uncertainty,
gap minus projected closing travel, paint facing, horizontal bearing and
yaw rate. The live optical track supplies the axis and phase at commitment.
This is a new fit at the decision tick, distinct from the earlier
1.6 m outcome study.

Each network predicts a corner threshold, angular lag, transverse error,
time offset and response slope. A monotone model converts those quantities
into early-contact risk, angle conditional on clearing the corner and
time to first touch for 16 advances from zero to 75 ms. The expected miss
score adds 0.2 times the ensemble standard deviation and 0.15 times the
predicted time offset in seconds. The selected advance is frozen for that
approach and scales in with measured spin. Arc retains steering, its two
speed networks and the low-level pilot. The model has no scene IDs as inputs.

Training used 54 distinct start and action combinations from 24 starts.
An early contact means a positive signed angle along the rotation path.
The risk estimate is uncalibrated. In [matched Unreal swims](cube-deadline-live.csv)
on eight new starts, both policies scored 2/4 at 1.1 s and 1/4 at 1.0 s.
The same three starts succeeded. We reproduced the ten inputs from
recorded sensor traces and checked separation modulo the shape offset.
Glimpse scored 1/4 at 1.1 s. Its 1.0 and 0.9 s groups and the learned
0.9 s group failed the surface check. A separate deadline_wait experiment
permitted one extra turn above 60% estimated early-contact risk when time
and clearance allowed. Its 1.0 s group failed the same check (1.165 cm
inside the cube). No rejected panel contributes a hit rate.

```sh
python -u -m autonomous.deadline_policy runs/deadline-1/model.pt ../Local/arc-708533 ../Local/arc-291735 ../Local/sr-362913-arc_cube ../Local/arc-early-708533 ../Local/arc-early-362913 ../Local/arc_38-708533 ../Local/arc_38-362913 ../Local/check38-9 ../Local/check38-10 ../Local/check38-11 ../Local/velocity19-9 ../Local/velocity19-10 ../Local/velocity19-11 ../Local/rate19-9
python -m autonomous.solid_trial ../Local/compact21-deadline-11 --seed 639153 --balanced --periods 1.1 --shapes cube --variant deadline
python -m autonomous.interception ../Local/compact21-deadline-11 --arm deadline
python -m autonomous.cube_approach ../cube-deadline-live.csv --hull --group ../Local/compact21-arc_cube-11 ../Local/compact21-deadline-11 --group ../Local/compact21-arc_cube-10 ../Local/compact21-deadline-10
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/compact21-arc_cube-11 ../Local/compact21-deadline-11 --deadline-panels ../Local/compact21-arc_cube-10 ../Local/compact21-deadline-10
```

### Learning high-level steering and speed together

Every 50 ms, the recurrent controller receives 81 measurements derived
from this exposure and previous observations. The split network uses
three GRUs.

| Stream | Inputs | Memory units |
| --- | --- | ---: |
| Target (23) | Stereo sight, gap, seven forecast positions in two axes, radial and centering cues, loss duration and side | 64 |
| Paint (44) | Paint timing and forecasts, rate, uncertainty, confidence, window and phase estimates, ring orbit and estimated normal | 64 |
| Fish (14) | Thirteen body channels and forward speed estimate | 32 |

Two 128-unit SiLU layers fuse the memories. The actor requests pitch
rate, yaw rate and speed. A sigmoid gate interpolates between two speed
outputs for advancing and holding. The comparison uses one 128-unit GRU
and the same heads. These networks have different parameter counts.
Glimpse still computes perception and planning features, and the motor
pilot and escape override remain active. Neither network receives the
simulator's actual rotation period, contact results or future observations.

Both models used 1,800 AdamW updates on an RTX 3070 with 48 sequences
of up to 128 ticks per batch. The dataset contains 305,281 ticks in
1,244 swims from 164 panels. Training used 1,082 swims. We reserved 162
at 1.1, 6.8 and 22.1 seconds per turn and excluded their related starts
from training. Misses receive a quarter of the imitation weight. Forced
actions are masked. Auxiliary supervision covers success, contact angle,
remaining time and forecasts at 0.5 and 1 second.

| Model | Pitch MAE (rad/s) | Yaw MAE (rad/s) | Speed MAE (m/s) | Transverse displacement error at 1 s | Paint direction error at 1 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single | 0.0317 | 0.0343 | 0.0427 | 12.8 cm | 48.6° |
| Split | 0.0281 | 0.0263 | 0.0411 | 10.3 cm | 46.4° |

These are averages over recorded swims. Small command errors can
accumulate when the network controls its next camera view.

The first live comparison uses one new start per period, shared by
torus, spiky sphere, cube, octahedron and cylinder. Per-condition
counts are too small to estimate reliability. The 67.75 s limit
allows just over three turns at the slowest speed. Rotation direction,
phase and tilt also vary across periods, so speed alone cannot explain
differences between rows.

| Seconds per turn | Glimpse | Single | Split |
| --- | ---: | ---: | ---: |
| 1.1 | 4/5 | 0/5 | Rejected |
| 6.8 | 5/5 | 0/5 | 0/5 |
| 22.1 | 5/5 | 0/5 | 0/5 |

The fast split panel failed a solid surface contact check. All five
swims from that panel are excluded from scores and guide replays.
Across the two fully matched periods Glimpse hit 10/10, while each
learned controller hit 0/10. Five of those ten split attempts timed
out, as did four shared-memory attempts. Glimpse remains the default.

The split controller reached the slow cube at 5.97 s with 112.68°
error. Glimpse reached it at 22.30 s with 11.31° error. On 80 of the
120 frames in the learned swim, it requested over 1 m/s while the
Glimpse command computed on the same observations was below 0.5 m/s.
At 6.8 s per turn both controllers touched the cylinder at 16.83 s,
but their errors were 42.89° and 7.29° respectively. Steering and
timing both need work.

Earlier recordings lost the first few solid estimates when a torus
was recognized. The training loader pads missing inputs with zeros.
New recordings preserve that prefix. On all five slow split swims the
saved features reproduce the bounded network outputs within 0.000001.
New recurrent recordings also retain Glimpse commands on the learned
trajectory for later recovery training. For timeouts with those labels,
contact time and angle losses are masked. The initial training set
excluded timeouts and used imitation only, without reinforcement learning.

From `python` with the local panel archive, motion study manifest and
existing visual and motor weights, run the following commands. Checkpoints
and original camera recordings stay local. Use a fresh output path per run.

```powershell
python -m autonomous.swim_memory ../Local ../Local/motion-inputs20.json ../Local/swim-memory-1.pt
foreach ($kind in 'split','single') {
    python -m autonomous.swim_memory ../Local/swim-memory-1.pt "runs/swim-memory-$kind-1/model.pt" --train $kind
}
foreach ($arm in 'glimpse','memory_split','memory_single') {
    foreach ($period in '1.1','6.8','22.1') {
        $dir = "../Local/memory22-$arm-$period"
        python -m autonomous.solid_trial $dir --seed 771083 --periods 1.1 6.8 22.1 --period-filter $period --shapes torus spiky cube octahedron cylinder --variant $arm
        if (Test-Path "$dir/shapes.csv") { python -m autonomous.interception $dir --arm $arm }
    }
}
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/memory22-glimpse-6.8 ../Local/memory22-memory_split-6.8 --memory-panels
```

### Balancing sideways and forward speed on fast cubes

The [recurrent controller plan](RECURRENT_CONTROLLER_PLAN.md) covers
recovery, rotation forecasts, reinforcement learning and capacity tests.
The following separate experiment changes steering while retaining the
two learned speed heads from Arc.

For estimated spin above 5.4 rad/s, steer toward the moving face with
a transverse offset. For idealized constant speed v at radius r, radial
travel per radian of relative rotation is proportional to
`v cos(h) / (rate - v sin(h) / r)`. Its maximum occurs at
`r sin(h) = v / rate` when the paint outruns the fish. Use 1.3 m/s
as a cruise estimate. Subtract 22% of predicted transverse displacement
along the paint tangent at 1.5 s, clamp the lead to 12–30 cm and ramp
it in between 1.6 and 1.1 s before arrival. Retain Arc Early's speed
timing. The geometry is a steering heuristic. The comparison with
Glimpse changes speed and steering together.

| Matched starts | Period | Glimpse | Radial |
| --- | --- | ---: | ---: |
| Development 374801 | 1.1 s | 1/4 | 2/4 |
| Development 374801 | 1.0 s | 0/4 | 3/4 |
| Fresh 626833 | 1.1 s | 2/4 | 3/4 |
| Four historical groups | 1.1 s | 7/16 | 10/16 |

Across [28 matched starts](cube-radial.csv) the radial approach
recovered 14 misses and lost six hits. Only four starts succeeded
under both controllers. Radial averaged 0.133 s slower on those four.
The historical 291735 group fell from 4/4 to 2/4. Keep Glimpse as
the default. The fresh 1.0 s radial group scored 1/4, but the Glimpse
group failed the solid contact check. A fixed 46 cm offset scored 0/4
at 1.1 s, and adding a 100 ms advance scored 0/4 at 1.0 s. Their
respective other periods failed the same geometry check. No rejected
group is included in the CSV.

Run from `python` with the existing speed, perception and motor weights.
For the fresh starts substitute 626833 and use a fresh directory. The
historical schedules each use only 1.1 s and seeds 291735, 415683,
503291 and 639153.

```powershell
foreach ($arm in 'glimpse','wide_arc','wide_dash','radial_entry') {
    foreach ($p in '1.1','1.0') {
        $dir = "../Local/reg23-$arm-$p"
        python -m autonomous.solid_trial $dir --seed 374801 --balanced --periods 1.1 1.0 --period-filter $p --shapes cube --variant $arm
        if (Test-Path "$dir/shapes.csv") { python -m autonomous.interception $dir --arm $arm }
    }
}
python -m autonomous.cube_approach ../cube-radial.csv --hull --group ../Local/reg23-glimpse-1.1 ../Local/reg23-radial_entry-1.1 --group ../Local/reg23-glimpse-1.0 ../Local/reg23-radial_entry-1.0 --group ../Local/fresh23-glimpse-1.1 ../Local/fresh23-radial_entry-1.1 --group ../Local/glimpse-fresh-291735 ../Local/radial23-291735 --group ../Local/glimpse-independent-cube ../Local/radial23-415683 --group ../Local/entry-check-glimpse ../Local/radial23-503291 --group ../Local/compact21-glimpse-11 ../Local/radial23-639153
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/reg23-glimpse-1.1 ../Local/reg23-radial_entry-1.1 --radial-panels ../Local/reg23-glimpse-1.0 ../Local/reg23-radial_entry-1.0 ../Local/fresh23-glimpse-1.1 ../Local/fresh23-radial_entry-1.1
```

### First recovery training round

The split actor proposed commands at every exposure while Glimpse
continued observing the same swim. The actor controlled 12 ticks and
Glimpse controlled 29 ticks in each 41-tick cycle. Safety overrides
remained active. With seed 347012 and periods 1.5, 7.6 and 18.8 seconds,
the mixed policy hit 11/15 and collected 4,866 decisions. Those starts
are disjoint from the original 1,244 swims modulo the shape offset.
Only Glimpse supplied imitation targets. No forced action entered the
loss, and the timeout supplied no fabricated contact angle or time.

On the RTX 3070 we fine-tuned the split checkpoint for 500 updates.
Twelve of 48 sequences per batch came from recovery swims. Corrective
commands retain full weight even on failures. Their weight increases
with steering and speed disagreement, including an extra unit for
asking for over 1 m/s when Glimpse asked for less than 0.5 m/s.
Mean and scale were frozen. At evaluation the actor controlled every
unforced step. Glimpse still ran to provide the original perception
and timing features and to record reference commands.

| Seconds per turn | Original split | Recovery | Glimpse |
| --- | ---: | ---: | ---: |
| 1.1 | Rejected | 0/5 | 4/5 |
| 6.8 | 0/5 | 2/5 | 5/5 |
| 22.1 | 0/5 | 3/5 | 5/5 |

On the ten matched starts timeouts fell from five to two. At 22.1 s,
premature acceleration fell from 303/1,454 to 59/790 slow-command
opportunities. The denominators differ because actions change the view.
At 6.8 s the recovered cube hit took 16.90 s versus Glimpse's 16.82 s.
The spiky sphere took 51.18 s versus 17.07 s. The two available
successes do not establish a time advantage.

Two new split models trained for 1,800 updates each on the same mix.
They subtract the fish's integrated position from all seven forecast
positions and add transverse velocity, heading and calculated pitch and
yaw rates. One learns the whole action and one learns a residual on
the calculated turn. Neither hit any of the five 6.8 s targets. The
training schedules differ from fine-tuning, so these are comparisons
of complete variants. [Swims and command errors](recovery-live.csv)
include the assisted collector, clearly identified by `memory_collect`.
Exact replay verified both proposals, control ownership and executed
commands on all 40 new swims. The 15 evaluation starts are a diagnostic
panel at one training seed. The [promotion gates](RECURRENT_CONTROLLER_PLAN.md)
remain open and Glimpse remains the default.

### Estimating when and where the paint arrives

For each solid, fit sine and cosine coefficients independently in each
coordinate using the last four seconds of observed unit normals and the
current vision-based rate. Require four valid samples and a well-conditioned
fit. For a torus propagate its estimated YZ sector at its signed angular
velocity. When the estimate is unavailable, retain the learned forecast.
At one second the mean error over 162 held-out swims fell from 46.97°
to 29.07° with 69.9% average coverage by the rotation prior.

The contact experiment uses the first frame where the network estimates
at most one second remains. Five 16 → 32 → 16 → 1 networks predict a
time correction from recent sensor, motion and planning features.
They trained on the 1,075 of 1,082 original training swims that reached
the trigger, using the midpoint of the final 50 ms interval as the label.
Evaluation uses the actual collision timestamp and painted direction.
Results are per recorded approach, including repeated starts across
policies. The 15 held-out swims without a trigger remain in the
[forecast table](recovery-clock.csv) with blank prediction columns.

| Turn | Triggered | Rotation fit available | Original time | Refined time | Actual time supplied offline |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.1 s | 92 | 92 | 56.58° | 23.08° | 7.36° |
| 6.8 s | 31 | 13 | 20.84° | 15.35° | 15.68° |
| 22.1 s | 24 | 12 | 17.45° | 16.63° | 16.45° |
| All | 147 | 117 | 42.65° | 20.40° | 10.60° |

Mean absolute timing error dropped from 0.21 s to 0.06 s. The refined
direction errors had a median of 14.88° and 90th percentile of 46.13°.
The actual-time column is diagnostic only. Missing fits use the same
one-second learned fallback in each column. The timing ensemble has
not controlled any live actions. Changing speed can itself change
contact time. A closed-loop test is necessary before adoption.

#### Reproduction

Use the original archive and model paths from the high-level control
experiment, a CUDA-enabled training environment and fresh output paths.
Run from `python`. Each trial below uses all five requested shapes.
Review rejected panels before continuing. Collect only verified swims.

```powershell
function Invoke-MemoryTrial($arm, $seed, $periods) {
    foreach ($p in $periods) {
        $dir = "../Local/recovery24-$arm-$p"
        python -m autonomous.solid_trial $dir --seed $seed --periods $periods --period-filter $p --shapes torus spiky cube octahedron cylinder --variant $arm
        if ($LASTEXITCODE) { throw 'Inspect the failed panel' }
        python -m autonomous.interception $dir --arm $arm
        if ($LASTEXITCODE) { throw 'Replay failed' }
    }
}
Invoke-MemoryTrial memory_collect 347012 @('1.5','7.6','18.8')
Set-Content ../Local/recovery24.json '[{"panel":"recovery24-memory_collect-1.5"},{"panel":"recovery24-memory_collect-7.6"},{"panel":"recovery24-memory_collect-18.8"}]' -Encoding ascii
python -u -m autonomous.swim_memory ../Local ../Local/recovery24.json ../Local/recovery24.pt
python -u -m autonomous.swim_memory ../Local/swim-memory-1.pt runs/swim-memory-recovery-1/model.pt --train split --steps 500 --recovery ../Local/recovery24.pt --parent runs/swim-memory-split-1/model.pt
Invoke-MemoryTrial memory_recovery 771083 @('1.1','6.8','22.1')
python -m autonomous.relative_motion ../Local/recovery24.pt ../Local/recovery24-relative.pt
python -m autonomous.relative_motion ../Local/swim-memory-1.pt ../Local/swim24-relative.pt
foreach ($frame in 'relative','servo') {
    python -u -m autonomous.swim_memory ../Local/swim24-relative.pt "runs/swim-memory-$frame-1/model.pt" --frame $frame --train split --steps 1800 --recovery ../Local/recovery24-relative.pt --parent runs/swim-memory-split-1/model.pt
    $dir = "../Local/recovery24-memory_$frame-6.8"
    python -m autonomous.solid_trial $dir --seed 771083 --periods 1.1 6.8 22.1 --period-filter 6.8 --shapes torus spiky cube octahedron cylinder --variant "memory_$frame"
    python -m autonomous.interception $dir --arm "memory_$frame"
}
python -m autonomous.rotation_prior ../Local/swim-memory-1.pt runs/swim-memory-recovery-1/model.pt
python -u -m autonomous.contact_clock ../Local/swim-memory-1.pt runs/swim-memory-recovery-1/model.pt runs/contact-clock-1/model.pt
python -m autonomous.rotation_prior ../Local/motion-inputs20.json runs/swim-memory-recovery-1/model.pt --contacts ../recovery-clock.csv --clock runs/contact-clock-1/model.pt
python -m autonomous.recovery_report ../recovery-live.csv --group ../Local/memory22-glimpse-6.8 ../Local/memory22-memory_split-6.8 ../Local/recovery24-memory_recovery-6.8 --group ../Local/memory22-glimpse-22.1 ../Local/memory22-memory_split-22.1 ../Local/recovery24-memory_recovery-22.1 --group ../Local/memory22-glimpse-1.1 ../Local/recovery24-memory_recovery-1.1 --group ../Local/recovery24-memory_servo-6.8 ../Local/recovery24-memory_relative-6.8 --group ../Local/recovery24-memory_collect-1.5 --group ../Local/recovery24-memory_collect-7.6 --group ../Local/recovery24-memory_collect-18.8
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/memory22-memory_split-6.8 ../Local/recovery24-memory_recovery-6.8 --recovery-panels
```

### Live contact clocks

The first control test uses the trained one-second contact clock on
Glimpse (`clock_guided`) or the unassisted recovery policy
(`clock_actor`). A separate ensemble (`clock_early`) triggers at
1.5 s on Glimpse. It trained on the 1,080 original training swims
that reached that threshold. A third offline model replaces the early
clock's first linear layer with a 32-unit GRU over 20 observations.
Each observation contains the same 16 features, with time remaining
back-calculated from the current estimate and the 50 ms cadence.

The [forecast window audit](clock-windows.csv) matches by recording
panel and seed. On 147 common triggers, mean absolute contact-time
error rose from 62 to 85 ms when moving earlier. Mean direction error
rose from 20.4° to 24.3°. The later clock never triggered on 15 other
swims. Across all 162 the early feedforward ensemble averaged 24.3°
and the early recurrent ensemble averaged 28.3°. These scores reuse
the recorded validation panel and include repeated starts.

On the 92 fast approaches, 83 had full tail command for all nine
ticks beginning with the later forecast, versus 25 with the earlier
forecast. Full means at least 0.999 on a scale ending at 1. These
are recorded commands before intervention. The forecast windows
measure available thrust, not the effect of a new command.

#### What the controller changes

Use only the first decision below the clock threshold. Require a valid
visual fit on a solid target, a detected spin axis, rate of at least
0.2 rad/s, predicted contact between 0.35 s and the threshold plus
0.35 s, and a mark within 60° of frontal. The torus retains its base
commands. Given signed angular position at predicted contact, aim
0.08 rad beyond frontal and limit the timing change to 65 ms.
Translate it into a speed adjustment up to 0.22 m/s and steer toward
the remaining lateral displacement by at most 0.12 rad/s per axis.
The correction tapers to zero by two thirds of the predicted interval.
The escape guard and physical limits remain active.

On seed 771083, the one-second clock adjusted four of 15 Glimpse
swims. It changed no outcomes or first-touch times. The fast cube's
error fell from 26.50° to 26.30° but the tail remained at full thrust.
On the recovery actor only two swims received a correction. The fast
cube timed out originally and now missed by 133.88° at 13.10 s. The
fast cylinder regressed from 42.33° to 144.72°. Glimpse remained at
14/15 and the recovery policy at 5/15. These counts include unchanged
controls. At 1.1 s per turn a solid failed the geometry check for
the early clock, so the entire five-shape group is excluded.

The early clock left the two slower panels unchanged. On a separate
balanced panel of four moving cubes at 1.1 s per turn (seed 519804),
the early clock hit 3/4 versus Glimpse's 2/4. One miss became a hit
at 23.24° instead of 33.65°. First touch came one physics substep
earlier. The two shared hits had unchanged first-touch times. This
small panel does not establish a reliable gain. The early clock retained
all five Glimpse hits in eight additional valid historical swims (seeds
291735 and 639153). The other two historical groups (415683 and 503291)
failed the solid surface check, excluding eight more swims. Across
the twelve valid fast cubes the early clock intervened eleven times and
hit 8/12 versus 7/12. All seven shared hits were unchanged in time or
one physics substep faster. Glimpse stays the default.
The [live report](clock-live.csv) checks applied commands through
the last tick before the clock acted and measures the change in tail
command over up to nine ticks beginning at the trigger. Replay verified
all 56 valid new swims against their recorded commands and, where
applicable, clock events. Among 52 clock swims the maximum per-swim
95th percentile of control latency was 41.6 ms. One individual tick
exceeded the 85 ms budget. All measured trigger ticks took at most
46.6 ms on this machine.

#### Reproducing the clock tests

From `python`, use the original motor and visual checkpoints,
the recovery actor, the one-second clock and the archived recordings.
Train in the CUDA environment. Use fresh output paths and inspect
geometry failures before comparing any results.

```powershell
python -u -m autonomous.contact_clock ../Local/swim-memory-1.pt runs/swim-memory-recovery-1/model.pt runs/contact-clock-early-1/model.pt --horizon 1.5
python -u -m autonomous.contact_clock ../Local/swim-memory-1.pt runs/swim-memory-recovery-1/model.pt runs/contact-clock-temporal-1/model.pt --horizon 1.5 --temporal
python -m autonomous.rotation_prior ../Local/motion-inputs20.json runs/swim-memory-recovery-1/model.pt --contacts ../Local/early-clock.csv --clock runs/contact-clock-early-1/model.pt
python -m autonomous.rotation_prior ../Local/motion-inputs20.json runs/swim-memory-recovery-1/model.pt --contacts ../Local/temporal-clock.csv --clock runs/contact-clock-temporal-1/model.pt
python -m autonomous.clock_report ../clock-windows.csv --windows ../Local ../recovery-clock.csv ../Local/early-clock.csv ../Local/temporal-clock.csv
foreach ($arm in 'clock_guided','clock_actor','clock_early') {
    foreach ($p in '1.1','6.8','22.1') {
        $dir = "../Local/clock25-$arm-$p"
        python -m autonomous.solid_trial $dir --seed 771083 --periods 1.1 6.8 22.1 --period-filter $p --shapes torus spiky cube octahedron cylinder --variant $arm
        if (Test-Path "$dir/shapes.csv") { python -m autonomous.interception $dir --arm $arm }
    }
}
foreach ($arm in 'glimpse','clock_early') {
    $dir = "../Local/new25-$arm"
    python -m autonomous.solid_trial $dir --seed 519804 --balanced --periods 1.1 --shapes cube --variant $arm
    if (Test-Path "$dir/shapes.csv") { python -m autonomous.interception $dir --arm $arm }
}
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/memory22-glimpse-1.1 ../Local/clock25-clock_guided-1.1 --clock-panels
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/new25-glimpse ../Local/new25-clock_early --clock-panels
foreach ($s in 291735,415683,503291,639153) {
    $dir = "../Local/clock25-extra-$s"
    python -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant clock_early
    if (Test-Path "$dir/shapes.csv") { python -m autonomous.interception $dir --arm clock_early }
}
python -m autonomous.clock_report ../clock-live.csv --pair ../Local/memory22-glimpse-1.1 ../Local/clock25-clock_guided-1.1 --pair ../Local/memory22-glimpse-6.8 ../Local/clock25-clock_guided-6.8 --pair ../Local/memory22-glimpse-22.1 ../Local/clock25-clock_guided-22.1 --pair ../Local/recovery24-memory_recovery-1.1 ../Local/clock25-clock_actor-1.1 --pair ../Local/recovery24-memory_recovery-6.8 ../Local/clock25-clock_actor-6.8 --pair ../Local/recovery24-memory_recovery-22.1 ../Local/clock25-clock_actor-22.1 --pair ../Local/memory22-glimpse-6.8 ../Local/clock25-clock_early-6.8 --pair ../Local/memory22-glimpse-22.1 ../Local/clock25-clock_early-22.1 --pair ../Local/new25-glimpse ../Local/new25-clock_early --pair ../Local/glimpse-fresh-291735 ../Local/clock25-extra-291735 --pair ../Local/compact21-glimpse-11 ../Local/clock25-extra-639153
```

### Steering with the full predicted phase

The 1.5 s clock normally turns toward the remaining phase error after
allowing for a speed change. When the tail is saturated the fish cannot
necessarily make that change. `clock_turn` uses the original predicted
phase for steering, preserving the speed request, trigger, caps and taper.
This tests the steering assumption with the existing learned clock and
Glimpse. No weights were retrained.

On five previously studied groups of four moving cubes at 1.1 s per
turn, the controller intervened on 19/20. Both it and Glimpse scored
9/20. It recovered 1154580105 and lost 610313406. Mean paired time
difference on the eight shared hits was zero, with individual differences
within one 60 Hz tick. On the 12 starts also valid for the original
early clock, the counts were 7 Glimpse, 8 early clock, 7 full phase.
All 20 new swims replayed exactly. See [paired results](clock-turn.csv).

### Finer sampling of rotating collisions

The original worker advances the target transform at 60 Hz even when
the physics solver substeps at 120 Hz. At 1.1 s per turn each update
moves the mark 5.45°. The first rejected cube in group 415683 logged
a face coordinate of −41.467 cm against a half extent of 42.5 cm.
The discrepancy exceeded the existing 1 cm limit. The original three
rejected groups remain unscored.

Build the isolated worker from the repository root with
`./build-school.ps1 -FineSpin`. It runs the whole Unreal tick at 120 Hz,
halving the angular step. The harness checks the logged rate and every
50 ms exposure interval. Tasks include the rate so the comparison rejects
mismatched simulations. This changes simulation dynamics and can change
the sensor frames. Compare both arms within the new run only. The geometry
checks and first contact rule are unchanged.

All 26 new swims passed geometry and exact replay. The early clock
scored 8/13 against Glimpse at 6/13. Both hit the four non-cube shapes
once each. The clock gained two cube hits, reaching 4/9 on cubes. Both
gains came with contact one 120 Hz tick sooner. Times on the six shared
hits agreed to the millisecond. This is a diagnostic sample selected
for earlier validation problems. It cannot establish a population
success rate or isolate the cause of the original rejections.
See [paired results at 120 Hz](clock-fine.csv).

Run from `python` with fresh output paths and the earlier Glimpse
recordings referenced below. Use the same project build for both arms.

```powershell
foreach($s in 639153,519804,291735,415683,503291){
 $dir="../Local/turn26-$s"
 python -u -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant clock_turn
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $s";continue};throw 'trial'}
}
python -m autonomous.clock_report ../clock-turn.csv --pair ../Local/glimpse-fresh-291735 ../Local/turn26-291735 --pair ../Local/glimpse-independent-cube ../Local/turn26-415683 --pair ../Local/entry-check-glimpse ../Local/turn26-503291 --pair ../Local/new25-glimpse ../Local/turn26-519804 --pair ../Local/compact21-glimpse-11 ../Local/turn26-639153
if($LASTEXITCODE){throw 'audit'}
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/glimpse-fresh-291735 ../Local/turn26-291735 --clock-panels ../Local/glimpse-independent-cube ../Local/turn26-415683 ../Local/entry-check-glimpse ../Local/turn26-503291 ../Local/new25-glimpse ../Local/turn26-519804 ../Local/compact21-glimpse-11 ../Local/turn26-639153
foreach($s in 415683,503291){foreach($arm in 'clock_early','glimpse'){
 $dir="../Local/fine26-$arm-$s"
 python -u -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $arm $s";continue};throw 'trial'}
}}
foreach($arm in 'glimpse','clock_early'){
 $dir="../Local/fine26-$arm-mixed"
 python -u -m autonomous.solid_trial $dir --seed 771083 --periods 1.1 6.8 22.1 --period-filter 1.1 --shapes torus spiky cube octahedron cylinder --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $arm";continue};throw 'trial'}
}
python -m autonomous.clock_report ../clock-fine.csv --pair ../Local/fine26-glimpse-415683 ../Local/fine26-clock_early-415683 --pair ../Local/fine26-glimpse-503291 ../Local/fine26-clock_early-503291 --pair ../Local/fine26-glimpse-mixed ../Local/fine26-clock_early-mixed
```

### Learning the effect of a motor request

Can the pilot actually change the arrival time? Train a small forward model
on four observations of pitch rate, yaw rate, forward acceleration and
estimated speed plus nine proposed pitch, yaw and speed commands. Predict
integrated rate and travel changes over 450 ms relative to coasting.
Exclude windows with forced overrides. Sensor estimates are the training
targets. Neither network receives Unreal positions or future images.

The GPU run used 259,759 overlapping windows from 1,082 training swims,
with 30,370 windows from 162 swims at held periods and disjoint starting
families. The feedforward network has hidden widths 96 and 64. The
alternative encodes the observations with a 48-unit GRU and uses only
the first request. Both trained for 2,400 updates with batches of 1,024.

| Held window mean absolute error | Pitch (mrad) | Yaw (mrad) | Travel (mm) |
| --- | ---: | ---: | ---: |
| Constant rates and speed | 26.3 | 21.1 | 29.3 |
| Instantly follow all recorded commands | 21.8 | 16.2 | 41.1 |
| Feedforward with all recorded commands | 0.95 | 0.58 | 1.77 |
| Feedforward holding the first command | 13.1 | 13.1 | 6.4 |
| Recurrent with the first command | 10.8 | 9.8 | 6.6 |

Only the final two learned forecasts can run before future commands are
known. In live control, `clock_motor` uses the feedforward network at the
early clock's trigger for visually identified fast cubes. It compares 63
tapered, bounded changes relative to holding Glimpse's current command.
A phase cost trades estimated heading and travel changes against command
size. The pilot continues to react. `clock_limited` additionally requires
predicted changes within 1.3/60 m and 0.015 rad. This limit was chosen
after inspecting failures and is a development experiment.

At 60 Hz and 1.1 s per turn, [motor forecasts](clock-motor.csv) scored
9/20, matching Glimpse, with three gains and three losses. The six shared
hits averaged 2.8 ms slower. One swim had 18 over-budget decisions during
concurrent work, including the forecast at 141 ms. On 19 interventions
the logged model overpredicted extra estimated travel every time. The GRU
also overpredicted every time when given the two actual initial requests
offline. Mean absolute errors on paired differences were 3.79 vs 3.52
mrad pitch, 4.48 vs 2.95 mrad yaw and 8.40 vs 8.87 mm travel respectively.
A more accurate turn prediction alone does not resolve the speed bias.

Two [bounded](clock-limit.csv) groups failed geometry (519804 and
503291). Across the 12 remaining starts all three controllers scored
6/12. The bounded controller preserved all six Glimpse hits and averaged
5.6 ms faster on those hits. The unrestricted controller traded two for
two. The guide's shaded intervals compare predicted forward changes with
path length differences from Unreal. CSV observations integrate the
fish's own speed estimates and angular rates instead.

The [120 Hz comparison](motor-fine.csv) repeats both rejected groups
under the finer simulation. Glimpse scored 4/8 and bounded made the
same hits. The unrestricted forecast gained two and lost one for 5/8.
These matched rechecks cannot establish a general accuracy gain. The
503291 reference uses the earlier FineSpin recording with the identical
worker hash. Repeat from `python` with the prior recordings and clean
output paths. Verify each new panel with
`python -m autonomous.interception PANEL --arm ARM`.

```powershell
$previousPath=$env:PYTHONPATH
$env:PYTHONPATH=(Resolve-Path ../Local/gpu-torch).Path
python -u -m autonomous.motor_response ../Local/swim-memory-1.pt runs/motor-response-1/model.pt
python -u -m autonomous.motor_response ../Local/swim-memory-1.pt runs/motor-feedback-1/model.pt --feedback
$env:PYTHONPATH=$previousPath
foreach($s in 639153,519804,291735,415683,503291){
 $dir="../Local/motor27-$s"
 python -u -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant clock_motor
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $s";continue};throw 'trial'}
}
foreach($s in 291735,519804,639153,415683,503291){
 $dir="../Local/limit27-$s"
 python -u -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant clock_limited
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $s";continue};throw 'trial'}
}
foreach($arm in 'glimpse','clock_motor','clock_limited'){
 $dir="../Local/fine27-$arm"
 python -u -m autonomous.solid_trial $dir --seed 519804 --balanced --periods 1.1 --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $arm";continue};throw 'trial'}
}
foreach($arm in 'clock_motor','clock_limited'){
 $dir="../Local/fine27b-$arm"
 python -u -m autonomous.solid_trial $dir --seed 503291 --balanced --periods 1.1 --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $arm";continue};throw 'trial'}
}
python -m autonomous.clock_report ../clock-motor.csv --pair ../Local/glimpse-fresh-291735 ../Local/motor27-291735 --pair ../Local/glimpse-independent-cube ../Local/motor27-415683 --pair ../Local/entry-check-glimpse ../Local/motor27-503291 --pair ../Local/new25-glimpse ../Local/motor27-519804 --pair ../Local/compact21-glimpse-11 ../Local/motor27-639153
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/glimpse-fresh-291735 ../Local/motor27-291735 --clock-panels ../Local/glimpse-independent-cube ../Local/motor27-415683 ../Local/entry-check-glimpse ../Local/motor27-503291 ../Local/new25-glimpse ../Local/motor27-519804 ../Local/compact21-glimpse-11 ../Local/motor27-639153
python -m autonomous.clock_report ../clock-limit.csv --pair ../Local/glimpse-fresh-291735 ../Local/limit27-291735 --pair ../Local/glimpse-independent-cube ../Local/limit27-415683 --pair ../Local/compact21-glimpse-11 ../Local/limit27-639153
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/glimpse-fresh-291735 ../Local/limit27-291735 --clock-panels ../Local/glimpse-independent-cube ../Local/limit27-415683 ../Local/compact21-glimpse-11 ../Local/limit27-639153
python -m autonomous.clock_report ../motor-fine.csv --pair ../Local/fine27-glimpse ../Local/fine27-clock_motor --pair ../Local/fine27-glimpse ../Local/fine27-clock_limited --pair ../Local/fine26-glimpse-503291 ../Local/fine27b-clock_motor --pair ../Local/fine26-glimpse-503291 ../Local/fine27b-clock_limited
python -m autonomous.motor_response runs/motor-feedback-1/model.pt --pair ../Local/glimpse-fresh-291735 ../Local/motor27-291735 --pair ../Local/glimpse-independent-cube ../Local/motor27-415683 --pair ../Local/entry-check-glimpse ../Local/motor27-503291 --pair ../Local/new25-glimpse ../Local/motor27-519804 --pair ../Local/compact21-glimpse-11 ../Local/motor27-639153
```

### First-contact risk and edge clearance

The motor experiments provide three matched choices at the same
decision on 19 eligible cube starts. Maintain Glimpse, apply full phase
steering or apply the motor forecast. The contact risk model scores
these actions using the observed motion, forecast mark, estimated
response and command deltas. Only the training labels see the final
angle, hit, remaining time and whether touch preceded the forecast by
more than 100 ms. Early touch is a proxy and does not prove a corner
collision. The existing geometry check still decides whether a trial
can be scored.

We trained linear and 32/16-unit nonlinear heads on GPU with four
initializations per fold, holding out each of five groups in turn.
Each fixed choice hit 8/19. The linear selector hit 6/19 and the
nonlinear one 8/19. The nonlinear model had worse probability predictions
by Brier score (hit 0.400 vs 0.282 and early 0.330 vs 0.266). We chose
it by hit count for a live test. Its extreme probabilities are unreliable.

On new balanced starts from seed 883267 the nonlinear model retained
Glimpse all eight times it chose an action. On the four 1.0 s starts,
contact time estimates exceeded the 1.85 s gate. The [recorded decisions](cube-risk.csv)
and full command comparisons confirm no intervention on any of the 12.
All starting families were absent from the risk, motor response and
contact clock training sets. These runs use FineSpin with 20 Hz control.

The next change followed inspection of those starts. The radial approach
had two failures within 1 mm of a cube edge. For visually recognized
cubes above 5.4 rad/s, `rim_entry` adds up to 6 cm of transverse aim to
the existing radial shift, perpendicular to the estimated paint track.
The shift is strongest for diagonal spins. Above 5.8 rad/s it also
advances the speed schedule by up to six degrees of rotation. This tests
the two changes together. The controller uses the existing learned speed
heads and the new steering rule independently of the risk model.

| Seconds per rotation | Glimpse | Risk | Radial | Edge clearance |
| --- | ---: | ---: | ---: | ---: |
| 1.1 | 1/4 | 1/4 | 2/4 | 4/4 |
| 1.0 | 0/4 | 0/4 | 2/4 | 3/4 |
| 0.9 | 0/4 | 0/4 | 2/4 | 2/4 |

On these [development starts](cube-clearance.csv) edge clearance gained
four and lost one against radial steering. The five shared hits averaged
8 ms faster. Two decisions in the 1.0 s clearance group and one in the
0.9 s Glimpse group exceeded 85 ms during concurrent work.

On [three additional historical groups](cube-clearance-check.csv) at
1.1 s, edge clearance scored 11/12 versus 5/12 for Glimpse. Seven
recoveries came with one regression (940067388) and the four shared
hits averaged 73 ms slower. All 60 new swims replayed exactly. These
checks use previously studied starts with the same 120 Hz simulator.
A larger independent speed and tilt sweep is needed before promotion.

Run from `python` with the preceding checkpoints, FineSpin worker,
archived panels and fresh output paths. The 60 Hz training panels and
120 Hz evaluations are separate.

```powershell
$previousPath=$env:PYTHONPATH
$env:PYTHONPATH=(Resolve-Path ../Local/gpu-torch).Path
python -u -m autonomous.contact_risk ../Local runs/motor-response-1/model.pt runs/contact-risk-1/model.pt --groups glimpse-fresh-291735 turn26-291735 motor27-291735 --groups glimpse-independent-cube turn26-415683 motor27-415683 --groups entry-check-glimpse turn26-503291 motor27-503291 --groups new25-glimpse turn26-519804 motor27-519804 --groups compact21-glimpse-11 turn26-639153 motor27-639153
$env:PYTHONPATH=$previousPath
foreach($arm in 'glimpse','clock_risk','radial_entry','rim_entry'){
foreach($p in '1.1','1.0','0.9'){
 $dir="../Local/risk28-$arm-$p"
 python -u -m autonomous.solid_trial $dir --seed 883267 --balanced --periods 1.1 1.0 0.9 --period-filter $p --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $p";continue};throw 'trial'}
}
}
foreach($s in 415683,503291,519804){
 $dir="../Local/edge28-$s"
 python -u -m autonomous.solid_trial $dir --seed $s --balanced --periods 1.1 --shapes cube --variant rim_entry --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $s";continue};throw 'trial'}
}
python -m autonomous.clock_report ../cube-risk.csv --pair ../Local/risk28-glimpse-1.1 ../Local/risk28-clock_risk-1.1 --pair ../Local/risk28-glimpse-1.0 ../Local/risk28-clock_risk-1.0 --pair ../Local/risk28-glimpse-0.9 ../Local/risk28-clock_risk-0.9
python -m autonomous.cube_approach ../cube-clearance.csv --hull --group ../Local/risk28-glimpse-1.1 ../Local/risk28-radial_entry-1.1 ../Local/risk28-clock_risk-1.1 ../Local/risk28-rim_entry-1.1 --group ../Local/risk28-glimpse-1.0 ../Local/risk28-radial_entry-1.0 ../Local/risk28-clock_risk-1.0 ../Local/risk28-rim_entry-1.0 --group ../Local/risk28-glimpse-0.9 ../Local/risk28-radial_entry-0.9 ../Local/risk28-clock_risk-0.9 ../Local/risk28-rim_entry-0.9
python -m autonomous.cube_approach ../cube-clearance-check.csv --hull --group ../Local/fine26-glimpse-415683 ../Local/edge28-415683 --group ../Local/fine26-glimpse-503291 ../Local/edge28-503291 --group ../Local/fine27-glimpse ../Local/edge28-519804
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/risk28-glimpse-1.1 ../Local/risk28-clock_risk-1.1 --clock-panels ../Local/risk28-glimpse-1.0 ../Local/risk28-clock_risk-1.0 ../Local/risk28-glimpse-0.9 ../Local/risk28-clock_risk-0.9
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/risk28-glimpse-1.1 ../Local/risk28-radial_entry-1.1 --radial-panels ../Local/risk28-glimpse-1.0 ../Local/risk28-radial_entry-1.0 ../Local/risk28-glimpse-0.9 ../Local/risk28-radial_entry-0.9
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/risk28-radial_entry-1.1 ../Local/risk28-rim_entry-1.1 --radial-panels ../Local/risk28-radial_entry-1.0 ../Local/risk28-rim_entry-1.0 ../Local/risk28-radial_entry-0.9 ../Local/risk28-rim_entry-0.9
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/fine26-glimpse-415683 ../Local/edge28-415683 --radial-panels ../Local/fine26-glimpse-503291 ../Local/edge28-503291 ../Local/fine27-glimpse ../Local/edge28-519804
```

### Independent fast-cube sweep and learned aim

Before the sweep we checked seed 748912 against 4,787 archived task
entries using the shape-offset family key. All 20 families were new.
Each period combines two directions of translation and both spin signs
with stratified phase and tilt. We kept 120 Hz simulation, 20 Hz stereo
exposures and the same 67.75 s deadline. These are new starts. Several
periods were used previously. The learned aim was developed during the
sweep, so its results are exploratory.

| Seconds per turn | Glimpse | Edge clearance | Learned aim |
| --- | ---: | ---: | ---: |
| 0.8 | 0/4 | 1/4 | 1/4 |
| 0.9 | 0/4 | 1/4 | 1/4 |
| 1.0 | 1/4 | 2/4 | 1/4 |
| 1.1 | 1/4 | 3/4 | 4/4 |
| 1.2 | 2/4 | 2/4 | 2/4 |
| Total | 4/20 | 9/20 | 9/20 |

The [frozen clearance comparison](cube-transfer.csv) gained five hits
and lost none. On the four shared hits it averaged 50 ms slower. Charging
each failure the episode limit gives 40.57 s versus Glimpse's 55.64 s.
Only five pairs differed in outcome. An exact two-sided sign test gives
p = 0.0625. This small sweep does not establish deployment reliability.

The new network learns the difference between commanded aim and first
contact projected along and across the moving mark. Inputs at the first
neural speed request include the predicted center trajectory, gyro,
velocity, requested offset, spin and tilt estimate. The two axes share
weights. Only the labels use the Unreal impact. Compare a linear model
and a 24/12-unit SiLU network with three initializations on GPU. Each
fold holds out one of the six earlier groups (24 swims total).

| Held group mean absolute error | Along | Across |
| --- | ---: | ---: |
| Aim alone | 6.49 cm | 4.08 cm |
| Linear | 5.62 cm | 4.57 cm |
| Nonlinear | 5.35 cm | 6.22 cm |

We chose the nonlinear prediction along the track only. The cross-track
prediction was worse than the geometric aim in both models. The new arm
nudges the existing aim toward a projected 17 cm offset with a 2.5 cm
deadband and a 5.5 cm cap. The 5.4 rad/s activation threshold excludes
the 1.2 s group. On all 16 triggered starts the reconstructed inputs
agreed with live observations to 1e-6. The [paired audit](cube-landing.csv)
compares forecasts to the unmodified hull contact on that same start.
Mean absolute error fell from 9.24 to 6.66 cm. Thirteen adjustments
gained one hit and lost one. Mean time across eight shared hits fell
8 ms. The period-stratified 95% paired bootstrap interval for hit-rate
change was −10 to +10 percentage points. All 60 new swims replayed
exactly. Keep Glimpse as the default.

Reproduce from `python` with the previous 24 clearance swims and clean
output paths. Run `python -m autonomous.interception PANEL --arm ARM`
on each panel to verify motor replay.

```powershell
foreach($p in '1.1','0.8','1.0','0.9','1.2'){
 foreach($arm in 'rim_entry','glimpse'){
 $dir="../Local/sweep29-$arm-$p"
 python -u -m autonomous.solid_trial $dir --seed 748912 --balanced --periods 1.1 0.8 1.0 0.9 1.2 --period-filter $p --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $p $arm";continue};throw 'trial'}
}}
$previousPath=$env:PYTHONPATH
$env:PYTHONPATH=(Resolve-Path ../Local/gpu-torch).Path
python -u -m autonomous.landing runs/landing-along-1/model.pt ../Local/edge28-415683 ../Local/edge28-503291 ../Local/edge28-519804 ../Local/risk28-rim_entry-1.1 ../Local/risk28-rim_entry-1.0 ../Local/risk28-rim_entry-0.9
$env:PYTHONPATH=$previousPath
foreach($p in '1.1','0.8','1.0','0.9','1.2'){
 foreach($arm in 'landing'){
 $dir="../Local/sweep29-$arm-$p"
 python -u -m autonomous.solid_trial $dir --seed 748912 --balanced --periods 1.1 0.8 1.0 0.9 1.2 --period-filter $p --shapes cube --variant $arm --fine-spin
 if($LASTEXITCODE){if(Test-Path "$dir/rejected-episodes.pt"){Write-Output "Rejected $p $arm";continue};throw 'trial'}
}}
python -m autonomous.cube_approach ../cube-transfer.csv --hull --group ../Local/sweep29-glimpse-1.1 ../Local/sweep29-rim_entry-1.1 --group ../Local/sweep29-glimpse-0.8 ../Local/sweep29-rim_entry-0.8 --group ../Local/sweep29-glimpse-1.0 ../Local/sweep29-rim_entry-1.0 --group ../Local/sweep29-glimpse-0.9 ../Local/sweep29-rim_entry-0.9 --group ../Local/sweep29-glimpse-1.2 ../Local/sweep29-rim_entry-1.2
python -m autonomous.landing_report runs/landing-along-1/model.pt ../cube-landing.csv --pair ../Local/sweep29-rim_entry-1.1 ../Local/sweep29-landing-1.1 --pair ../Local/sweep29-rim_entry-0.8 ../Local/sweep29-landing-0.8 --pair ../Local/sweep29-rim_entry-1.0 ../Local/sweep29-landing-1.0 --pair ../Local/sweep29-rim_entry-0.9 ../Local/sweep29-landing-0.9 --pair ../Local/sweep29-rim_entry-1.2 ../Local/sweep29-landing-1.2
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/sweep29-glimpse-1.1 ../Local/sweep29-rim_entry-1.1 --transfer-panels ../Local/sweep29-glimpse-0.8 ../Local/sweep29-rim_entry-0.8 ../Local/sweep29-glimpse-1.0 ../Local/sweep29-rim_entry-1.0 ../Local/sweep29-glimpse-0.9 ../Local/sweep29-rim_entry-0.9 ../Local/sweep29-glimpse-1.2 ../Local/sweep29-rim_entry-1.2
python -m autonomous.export_policy_guide ../guide/interception/data/policy ../Local/sweep29-rim_entry-1.1 ../Local/sweep29-landing-1.1 --transfer-panels ../Local/sweep29-rim_entry-0.8 ../Local/sweep29-landing-0.8 ../Local/sweep29-rim_entry-1.0 ../Local/sweep29-landing-1.0 ../Local/sweep29-rim_entry-0.9 ../Local/sweep29-landing-0.9 ../Local/sweep29-rim_entry-1.2 ../Local/sweep29-landing-1.2
```

### Earlier speed request and wider clearance

After inspecting the 20 transfer starts, we reused them for development.
The joint controller targets arrival 35 ms earlier through the speed model,
doubles the transverse clearance offset to at most 12 cm and enables the
sweep above 5 rad/s instead of 5.4. These changes were tested together.
Actual arrival depends on the motor response and first hull contact.

| Seconds per turn | Clearance | Joint |
| --- | --- | --- |
| 0.8 | 1/4 | 0/4 |
| 0.9 | 1/4 | 0/4 |
| 1.0 | 2/4 | 1/4 |
| 1.1 | 3/4 | 2/4 |
| 1.2 | 2/4 | 3/4 |

The change gained two hits and lost five. Misses with positive along-track
error rose from three to seven. All four new losses below 1.2 s were
46–50° early. The gain at 1.2 s needs separate testing of the lower
threshold alone. Glimpse remains the default. See [paired contacts](cube-joint.csv).
All 2,944 decisions replayed exactly on the 20 joint swims.

We also reconstructed tilt at the first neural speed request. Using 24
earlier clearance swims for calibration, we compared absolute tilt error
and wrong edge choices on the 20 transfer starts. The estimates use only
past visible normals. Simulator tilt supplies the training and scoring labels.

| Estimate | Mean error | Wrong side of 45° |
| --- | ---: | ---: |
| Original | 2.26° | 2 |
| Centered | 2.29° | 2 |
| Consecutive differences | 2.74° | 1 |
| Constant bias correction | 1.99° | 2 |
| Ridge residual | 2.02° | 2 |

These [offline estimates](cube-axis.csv) did not change the live policy.
To repeat from the Python directory, use the earlier clearance panels
and the transfer panels with the following command.

```sh
python -m autonomous.axis_study ../cube-axis.csv --train ../Local/risk28-rim_entry-0.9 ../Local/risk28-rim_entry-1.0 ../Local/risk28-rim_entry-1.1 ../Local/edge28-415683 ../Local/edge28-503291 ../Local/edge28-519804 --test ../Local/sweep29-rim_entry-1.1 ../Local/sweep29-rim_entry-0.8 ../Local/sweep29-rim_entry-1.0 ../Local/sweep29-rim_entry-0.9 ../Local/sweep29-rim_entry-1.2
```

### Predicting the passing corner

The corner controller uses the frozen landing network to estimate both
transverse coordinates at first contact. It projects those coordinates
onto the intersection of the painted plane and its adjacent side. Assuming
1.28 m/s forward travel, it subtracts the distance the fish would swim
between that intersection and the face turning forward. This estimates
the required gap at the planned crossing. Below 8.5 cm it requests up to
17 ms earlier arrival. Above 9.5 cm it delays up to 45 ms, scaled by the
rapid speed head's weight. The prediction stays fixed during the approach.

On the [same development starts](cube-corner.csv), timing changed the
score from 7/16 to 5/16 at periods 0.8–1.1 s. Two of the three original
early misses became late misses. A 17 ms advance rescued a late miss but
also caused a new early collision. At 1.2 s the lower steering threshold
alone changed the result from 2/4 to 3/4. The controller finished 8/20
with three gains, four losses and five shared hits averaging 13 ms slower.
All 2,962 decisions replayed exactly. The paired audit recomputes the 16
timing forecasts from the reference trajectories and checks commands
before the intervention. No training families were reused, but the
controller design used these results, so this is not a holdout estimate.

An independent straight-path calculation in `autonomous.corner_window`
clips a moving ray against all six cube planes and keeps only the first
reachable depth for each approach. At 45° tilt and 1.28 m/s forward speed,
the width of the interval of successful depths at face-on time is shown
below. The offset path lies 18 cm along paint travel and 12 cm across.

| Seconds per turn | Center path | Offset path |
| --- | ---: | ---: |
| 0.8 | 0 cm | 2.17 cm |
| 1.0 | 2.18 cm | 7.60 cm |
| 1.2 | 7.90 cm | 13.08 cm |

These values use a 0.1 ms time step and a point swimmer. Direct collision
sampling in 1 mm increments checked the result across 18 combinations of
speed, tilt and offset. Turning, lateral motion and the hull can change
the accessible interval. A future model should track the remaining depth
and transverse velocity through braking instead of keeping one prediction
for the final 1.3 s.

To audit recorded panels from the Python directory, run

```sh
python -m autonomous.landing_report runs/landing-along-1/model.pt ../Local/corner-audit.csv --arm corner --pair ../Local/sweep29-rim_entry-1.1 ../Local/sweep31-corner-1.1 --pair ../Local/sweep29-rim_entry-0.8 ../Local/sweep31-corner-0.8 --pair ../Local/sweep29-rim_entry-1.0 ../Local/sweep31-corner-1.0 --pair ../Local/sweep29-rim_entry-0.9 ../Local/sweep31-corner-0.9 --pair ../Local/sweep29-rim_entry-1.2 ../Local/sweep31-corner-1.2
```

### Turning back toward the spin plane

The point model suggests a wider interval when the swimmer approaches
obliquely. With a 0.8 s turn, 45° tilt, a 14 cm along-track offset and
total relative speed 1.28 m/s, the interval widened from about 2.2 cm
at 12 cm across to 4.1 cm at 14 cm across with 0.3 m/s inward motion.
The calculation reduced forward speed to keep total speed fixed.

The return path kept the clearance speed policy and froze its initial
edge choice. The aim moved up to 24 cm outward and then turned inward
from 750 ms to 270 ms before planned arrival. The actual trajectory rarely
followed the request. Over the last five camera exposures, absolute distance
of the fish center from the rotating paint plane fell in 4/16 swims against
10/16 for clearance. Mean absolute offset increased from 8.97 to 10.58 cm
on the new path, while clearance decreased from 5.68 to 4.55 cm. These are
simulator measurements for scoring, not camera inputs or hull touch points.

On the [16 matched starts](cube-return.csv) with 0.8–1.1 s periods,
the return path lost one hit and gained none. Its six shared hits averaged
5.6 ms faster. All 2,399 decisions replayed exactly. The 1.2 s starts
were below the 5.4 rad/s activation threshold. The next controller needs
feedback on actual relative velocity during the turn.

```sh
python -m autonomous.return_report ../Local/return-audit.csv --pair ../Local/sweep29-rim_entry-0.8 ../Local/sweep32-return_arc-0.8 --pair ../Local/sweep29-rim_entry-1.0 ../Local/sweep32-return_arc-1.0 --pair ../Local/sweep29-rim_entry-0.9 ../Local/sweep32-return_arc-0.9 --pair ../Local/sweep29-rim_entry-1.1 ../Local/sweep32-return_arc-1.1
```

### Continuous contact feedback

The flight controller updates both steering axes every 50 ms from 1.1 to
0.2 seconds before the planned crossing. It uses relative position and
velocity, target acceleration, lateral velocity, gyro, a short coasting
projection, time remaining, forward speed, estimated gap and an axis
indicator. The same network predicts each coordinate separately. The
controller aims for 17 cm along the paint path and 3.5–10.5 cm across,
with a 2 cm dead band and a 10 cm correction limit per coordinate. The
speed policy is unchanged. Simulator contact points supply labels only.

Training used the GPU and 432 observations from 24 earlier clearance
swims. Each validation fold excluded one complete four-swim panel.
The 24 and 12 unit hidden layers use SiLU. Both learned models average
three fits. Scores are absolute contact errors averaged over observations.

| Predictor | Along the paint path | Across the path |
| --- | ---: | ---: |
| Coast up to 400 ms | 11.92 cm | 8.62 cm |
| Linear residual | 5.62 cm | 3.86 cm |
| Neural residual | 4.82 cm | 3.77 cm |

On the [12 matched development swims](cube-flight.csv) at 0.9–1.1 s,
each controller hit 6/12. Feedback gained one hit at 1.1 s and lost one
at 1.0 s. Its five shared hits averaged 13 ms faster. The original 0.8 s
group failed surface validation. The first local contact had a maximum
absolute coordinate of 41.478 cm, outside the 42.5 ± 1 cm acceptance
range. No episode from that group was included. On [four separate
0.8 s starts](cube-flight-fresh.csv), the controllers hit the same two.
Those start families did not overlap 4,919 archived task entries. The
paired audit reconstructed the observations, predictions and steering
changes for all 288 accepted feedback updates. A more precise contact
prediction alone did not improve first-touch success.

The recorded checkpoint has SHA-256
`c8a0c1d335b89c91245f42614192bbc6da8764577b948ae1cc340231c6d6456d`.
To retrain from the Python directory, use the original clearance panels
and CUDA-enabled PyTorch. Use a fresh directory for the new weights.
Auditing archived swims requires the original checkpoint and worker logs.

```sh
python -u -m autonomous.flight runs/flight-retrained/model.pt ../Local/risk28-rim_entry-0.9 ../Local/risk28-rim_entry-1.0 ../Local/risk28-rim_entry-1.1 ../Local/edge28-415683 ../Local/edge28-503291 ../Local/edge28-519804
python -m autonomous.flight_report runs/flight-1/model.pt ../Local/flight-audit.csv --pair ../Local/sweep29-rim_entry-1.0 ../Local/sweep33-flight-1.0 --pair ../Local/sweep29-rim_entry-0.9 ../Local/sweep33-flight-0.9 --pair ../Local/sweep29-rim_entry-1.1 ../Local/sweep33-flight-1.1
python -m autonomous.flight_report runs/flight-1/model.pt ../Local/flight-fresh-audit.csv --pair ../Local/fresh33-rim_entry-0.8 ../Local/fresh33-flight-0.8
```

### Searching hull trajectories for painted first contact

The experimental hull planner takes over the motors when the clearance
controller first commits to a rapid cube crossing. It uses the motion
forecast, observed spin axis and phase, estimated range, and inertial and
motor history available on that exposure. The range estimate subtracts
4 cm for the optical bias seen during development. The planner has no
access to the task seed, prescribed tilt, collision pose or future frames.
Its physical assumptions are the neutral water configuration, a cube of
known size translating across the tank, and 120 Hz physics. The current
field varies with the fish's estimated position, even in neutral water.

The fish simulates 128 sequences with different brake release times,
pitch, yaw and lateral fin commands. It uses the predicted displacement of
the nose under six motor perturbations to generate candidates. Each path
gets five first-contact checks using the forecast, depth offsets of ±2.5 cm
and phase offsets of ±0.075 radians. The objective penalizes an unpainted
first touch, angular error and elapsed time. Hull contact uses the 15
separating axes of two boxes. The closest hull vertex approximates the
impact point. Once it selects a path, the fish executes the sequence
without replanning. Escape overrides retain priority. Glimpse remains
the default.

#### What the model reproduced

On [40 archived approaches](hull-audit.csv), replaying the measured
motor commands from the first speed request to the last camera exposure
gave a median position error of 1.33 mm over a median 1.35 seconds.
With measured target motion, the model classified all 40 hits and misses
correctly and the maximum timing error was one physics step. With a single
visual forecast it classified 27/40 correctly, including four unresolved
predictions counted as failures. Median absolute depth, transverse and
paint direction errors at touch were 1.10 cm, 2.47 cm and 3.27°.

In simulation the selected plans predicted 39/40 hits. Checking the
chosen motor sequences with the recorded target trajectory gave 32/40.
[Two extra rounds](hull-refine.csv) predicted 40/40 and gave 33/40
with the recorded trajectory. These estimates extrapolate target position
at its final observed velocity beyond the recording. Positive extra_s
means simulated touch occurred after the original contact. Only live
Unreal results below count toward policy evaluation.

#### Live results

On [16 development starts](cube-hull.csv), one round improved clearance
from 7/16 to 11/16, adding four hits and losing none. The seven shared
hits averaged 3.6 ms slower. A separate balanced schedule with seed 309684
had 20 start families absent from the 4,943 archived task entries checked.
Each speed crossed spin direction and translation axis and varied tilt and
initial phase. The three-round follow-up reused these 20 starts after
the single-round comparison.

| Seconds per turn | Clearance | One round | Three rounds |
| --- | ---: | ---: | ---: |
| 1.1 | 4/4 | 3/4 | 3/4 |
| 1.0 | 3/4 | 4/4 | 4/4 |
| 0.9 | 1/4 | 2/4 | 3/4 |
| 0.8 | 0/4 | 1/4 | 0/4 |
| 0.7 | 0/4 | 0/4 | 1/4 |
| Total | 8/20 | 10/20 | 11/20 |

[One round](cube-hull-fresh.csv) gained three hits and lost one against
clearance. A paired bootstrap stratified by period gave a 95% interval of
−5 to +25 percentage points for the change. [Three rounds](cube-hull-refine.csv)
gained four and lost one against clearance, with a 0 to +35 point interval.
The seven shared hits with clearance averaged 32 ms faster for one round
and 19 ms faster for three. Comparing three rounds directly with one,
four hits were gained and three lost. Four swims per speed cannot establish
a reliable advantage. In particular the fastest conditions remain unsolved.

The one-round live runs used NumPy and took a median 184 ms for the
commitment tick on the new starts. The optional compiled kernels
reproduced the selected controls in the recorded trials. On the same 40
archived inputs, median single-round search time dropped from 169 to
6.3 ms, excluding camera processing. Three rounds kept the best eight
candidates and perturbed their controls twice. The live compiled
commitment tick including perception took a median 37.4 ms and a maximum
65.7 ms. Timing depends on hardware and competing workloads.

#### Reproduction

Run `build-hull.cmd` in the repository root on Windows for the optional
CPU kernels. The planner uses the local library when present and otherwise
uses NumPy. From the Python directory, use `autonomous.solid_trial` with
`--balanced --fine-spin --shapes cube --seed 309684 --periods 1.1 1.0 0.9 0.8 0.7`.
Use a separate output directory for each `--period-filter` and each
`--variant` from `rim_entry`, `hull_plan` and `hull_refine`. To check
the original panels, run the following with their local logs and recordings.

```sh
python -m autonomous.hull_audit ../Local/physics-check.csv ../Local/risk28-rim_entry-0.9 ../Local/risk28-rim_entry-1.0 ../Local/risk28-rim_entry-1.1 ../Local/edge28-415683 ../Local/edge28-503291 ../Local/edge28-519804 ../Local/sweep29-rim_entry-1.1 ../Local/sweep29-rim_entry-0.8 ../Local/sweep29-rim_entry-1.0 ../Local/sweep29-rim_entry-0.9 --plans --native
python -m autonomous.hull_report ../Local/one-round-check.csv --pair ../Local/fresh34-rim_entry-1.1 ../Local/fresh34-hull_plan-1.1 --pair ../Local/fresh34-rim_entry-1.0 ../Local/fresh34-hull_plan-1.0 --pair ../Local/fresh34-rim_entry-0.9 ../Local/fresh34-hull_plan-0.9 --pair ../Local/fresh34-rim_entry-0.8 ../Local/fresh34-hull_plan-0.8 --pair ../Local/fresh34-rim_entry-0.7 ../Local/fresh34-hull_plan-0.7
python -m autonomous.hull_report ../Local/three-round-check.csv --pair ../Local/fresh34-rim_entry-1.1 ../Local/fresh34-hull_refine-1.1 --pair ../Local/fresh34-rim_entry-1.0 ../Local/fresh34-hull_refine-1.0 --pair ../Local/fresh34-rim_entry-0.9 ../Local/fresh34-hull_refine-0.9 --pair ../Local/fresh34-rim_entry-0.8 ../Local/fresh34-hull_refine-0.8 --pair ../Local/fresh34-rim_entry-0.7 ../Local/fresh34-hull_refine-0.7
```

### Fitting the outline before planning

The `hull_outline` variant uses the outer contrast edges in both eyes.
It fits shared depth, rotation axis, angle and rate over up to 4.2 seconds,
then fits transverse motion with a sinusoid. This assumes constant spin,
known cube size and fixed axial position. Missing or inconsistent fits
fall back to the three-round search. Accepted fits narrow the search
perturbations as well as changing the forecast. This is a geometric
estimator paired with a motor planner. No network weights changed.

On [40 recorded approaches](cube-outline-audit.csv) median absolute
depth error fell from 1.10 to 0.22 cm and paint direction error from
3.27° to 0.20°. Replaying recorded commands with a single visual forecast
classified 37/40 first contacts correctly, up from 27/40. Three forecasts
extended beyond the recording and count as failures.

On [20 repeated live starts](cube-stereo-fit.csv), the three-round
baseline hit 11/20 and the stereo variant hit 17/20. Seven misses became
hits and one hit became a miss. Across the ten shared hits the stereo
variant averaged 19 ms faster. Median commitment cost was 46 ms and
the maximum was 56 ms rounded up. All 2,983 commands replayed exactly.
These results apply to moving cubes and do not justify changing the
default across shapes.

On [eight additional starts](cube-stereo-new.csv) with seed 532716
and the same period list, the stereo planner hit 2/4 at 0.7 s and
4/4 at 0.8 s. All 1,179 commands replayed exactly. These swims have
no paired baseline. Across both sets, the four misses at 0.7 s were
all predicted outside the painted cap before commitment. Keeping
three rounds but increasing the path count from 128 to 512 put three
of those four nominal forecasts just inside the cap (24.4–24.9°).
This is a retrospective search on failures, with no live hit credit.

Run `python -m autonomous.solid_trial OUT --seed 309684 --balanced --periods 1.1 1.0 0.9 0.8 0.7 --period-filter 0.7 --shapes cube --variant hull_outline --fine-spin`
from the Python directory. Repeat with separate output paths for each
period and for `hull_refine`. Supply one `--pair BASE OUT` per period to
`python -m autonomous.hull_report NEW.csv`. For the recorded audit add
`--outline` to the three-round hull audit.

### Revising the motor path after commitment

On moving cubes the fastest face can travel several centimetres during
a single physics step. We tested steering the nose in the paint's
direction of travel. Projecting the velocity gradient into the null
space of the position Jacobian preserves the intended arrival position
to first order. Two more simulated passes correct for nonlinear motion.
The same 120 Hz first-overlap check ranks the resulting paths.

| Arm | 0.7 s | 0.8 s | Total | Median initial planning tick |
| --- | --- | --- | --- | --- |
| Stereo outline | 4/8 | 8/8 | 12/16 | |
| [Tangent, five rounds](cube-tangent.csv) | 3/8 | 7/8 | 10/16 | 64.7 ms |
| [Rolling search](cube-rolling.csv) | 6/8 | 8/8 | 14/16 | 57.3 ms |

These are development comparisons on the same 16 starts. The fixed
tangent search predicted 16 hits, but two swims in the second batch
touched a corner about 142 ms early. The rolling version tests two
additional sideways offsets, uses three initial rounds, then revises
the unsent commands once every 50 ms for up to 18 ticks. It preserves
the original optical estimate. This comparison changes several things
together and cannot isolate the contribution of any single change.

Three baseline misses turned into hits and one hit became a miss.
Mean time to contact on 11 shared hits fell by 14 ms. The paired
bootstrap interval for the hit-rate change spans −12.5 to +31.25
percentage points. The slowest control step from planning through
contact took 64.4 ms. Seed 626864890 hit the wrong corner and
694788975 missed the cap by 0.21°. All 32 new swims replayed exactly.

Repeat the stereo trials with seeds 309684 and 532716, using the
original five periods and filtering to 0.7 and 0.8. Compare each of
`hull_tangent` and `hull_rolling` against `hull_outline` with
`autonomous.hull_report`. The verifier reconstructs the commands from
each saved plan, checks the unchanged prefix and reruns the search.

### Learning to correct stereo edges

We trained a linear layer, a 32-unit network, and a 64/32-unit
network with tanh activations on an RTX 3070. Training used 1,160
stereo pairs from the 40 earlier clearance swims. Each network
predicts a subpixel correction in 32 directions per eye using only
the measured outline and its neighbours. The labels project known
cube corners through the measured camera poses. No worker labels
enter the deployed policy. The weights in `python/autonomous/edge36.npz`
include the training family IDs for the evaluation overlap check.

On [28 separate starts](cube-edge-models.csv), the larger network
reduced median edge error from 0.212 to 0.141 pixels, depth error
from 2.56 to 1.85 mm, sideways error from 8.17 to 5.05 mm and angular
error from 0.217° to 0.147°. The 99th percentile edge error remained
over 30 pixels. The baseline and larger network both classified 25/28
recorded first contacts correctly. The smaller models each got 24/28.

The [four new 0.7 s swims](cube-calibrated.csv) used seed 376179,
periods 0.7 and 0.6, balanced directions and fine spin. Both
`hull_rolling` and `hull_calibrated` hit the same two targets. Fit
accuracy alone has yet to establish a live advantage.

Run `python -m autonomous.edge_calibration NEW.npz PANELS...` on the
clearance panels used for the outline audit. Use `--evaluate` with a
new CSV path and the seven stereo outline panels to compare the
bundled models. The 40 training starts are excluded from evaluation.

### Crossing the fast tracker limit

At 0.6 s per turn, the cube rotates at 10.47 rad/s. The original tracker
discarded rates above 9.5 rad/s and none of the four rolling searches
started. Three 1,355-tick swims timed out. The fourth hit unpainted
material after 67.29 s. An initial attempt to raise the ceiling still
used the old rate gate because the controller had already switched
to its shared approach mode. It repeated the four outcomes and is
excluded as a duplicate.

The corrected `hull_fast` stores the tracker choice separately. It
tests periods down to 0.42 s, accepts rates below 14.5 rad/s and splits
visible arcs on shorter gaps when the paint jumps across the view.
The changes apply only after visual cube recognition. All four starts
produced fitted rates within 0.001 rad/s of the simulated speed.

The [fast tracker](cube-fast.csv) hit 2/4 with contacts at 7.28–7.50 s.
All 593 decisions replayed exactly. The first swim exceeded 85 ms twice,
including a 94 ms planning step and a 152 ms peak over the whole swim.
On seed 1063611842, even the measured target path gave a 27.7° estimate
at the correct time while Unreal reported 46.9°. The contact model
checks box overlap but estimates the location using a hull vertex.
Compare actual edge intersections before relying on this approximation
for near-corner contacts.

Using [two initial rounds](cube-fast2.csv) instead of three preserved
the same two hits. Median initial control time fell from 66 to 56 ms
and all four swims stayed under 65 ms per control step. These are
single runs on the desktop and cannot establish a worst-case latency.
For both comparisons, use `--seed 376179 --balanced --periods 0.7 0.6
--period-filter 0.6 --shapes cube --fine-spin` with the three variants
`hull_calibrated`, `hull_fast`, `hull_fast2` in order. Compare each
consecutive pair with `autonomous.hull_report`. The tracker change can
alter steering before commitment, so the equal-command prefix check
applies only to the second comparison.

### Letting a fast face return

The `hull_return` variant changes two things relative to `hull_fast2`.
First, when the boxes overlap without any swimmer vertex inside the
cube, clip both sets of twelve edges against the opposite box. Use
the midpoint of the longest overlapping segment as an estimate of
contact. This is still an approximation of the physics engine's choice.
Second, when fitted spin exceeds 9.5 rad/s and predicted center speed
along the spin tangent exceeds 0.12 m/s at arrival, look ahead up to
five turns. Take the first return with center speed below −0.10 m/s
along the tangent. If none qualifies, retain the original schedule.
The planner simulates braking and steering through the longer horizon
and still scores the first overlap, including intervening corners.

In the [48-swim contact audit](cube-edge-contact.csv), replaying measured
controls against the measured target path reduced mean absolute angle
error from 1.86° to 1.10°. Seed 1063611842 improved from 27.7° to 46.3°
against a measured 46.9°. The largest error was still 32.3° on seed
761834415, where the physics forecast touched 142 ms early. This audit
uses ground truth for diagnosis only. The live planner uses stereo and
body measurements.

| Moving cube at 0.6 s per turn | Original | Return window | Recovered | Lost |
| --- | --- | --- | --- | --- |
| [Development](cube-return-window.csv) | 2/4 | 4/4 | 2 | 0 |
| [New starts](cube-return-fresh.csv) | 4/12 | 8/12 | 4 | 0 |

Four new starts selected a later turn. Three converted misses to hits
and one still missed. One more miss became a hit without waiting.
The four shared successes averaged 2 ms faster. The new controller's
median initial planning step was 60.4 ms and no step from planning
to touch exceeded 79.8 ms on the 12 new starts. On the development
runs two longer searches exceeded 85 ms using Python clipping. The
new starts used compiled clipping. All 28 new recordings replayed
exactly using the compiled implementation. Four fresh misses remain
and these comparisons cannot isolate the effect of each change.

Rebuild with `build-hull.cmd`. Use the preceding fine-spin command
with `hull_fast2` then `hull_return` and schedule seed 376179 for
development. The three separate draws used 175062, 593414 and 818903.
Supply the paired directories to `autonomous.hull_report`. For the
edge audit run `python -m autonomous.hull_audit NEW.csv --edges PANELS...`
with the earlier 0.7 and 0.8 s rolling and tangent panels, the fresh
0.7 s rolling and calibrated panels, and both 0.6 s fast trackers.

The [six-window audit](cube-window-search.csv) reconstructs every
selected path and explores the other five arrivals from the same visual
history. Run `python -m autonomous.hull_windows NEW.csv PANELS...` on
the four return panels with native kernels built. The simulated score
uses a sinusoid fitted to the measured trajectory. The extrapolation
column shows how far beyond the final observation each score extends.
Only the selected path has a live angle. For seed 655236293, waiting
one turn predicts a 21.8° contact instead of 28.6°, but this extends
0.63 seconds beyond the recorded observations and needs a live test.

### Learning to propose a different turn

The `hull_windows` controller starts with the return-window plan. If its
initial cost is at least 0.8 and the fitted rate exceeds 9.5 rad/s, it
compares up to three paths. A learned model proposes a return from six
choices. Nearby turns fill any remaining slots. The fish adds one path
on each of the next two ticks and retains the best after six revisions.
Every simulation uses the commands already sent. The physical search
ranks paths and produces motor commands. The model only proposes timing.

Training replayed 40 earlier clearance approaches, using eight random
spin rates and axes per approach and six turn choices per draw. The
resulting 1,920 simulations used periods from 0.53 to 0.655 s. We held
out eight entire starting families for model selection. Inputs include
the estimated center, relative transverse velocity, acceleration,
phase, spin axis, body attitude and motor state. The loss penalizes
predicted misses, low clearance, forecast sensitivity and time.

On the [64 selection examples](cube-window-models.csv), the first
turn gave 42 predicted hits. A linear model scored 50, a 48/24-unit
network 49 and the same network with features relative to the average
across windows 45. The linear model had the lowest mean cost. Training
ran on CUDA and the exported CPU weights reproduced those scores.
These counts describe simulated choices before the live motor search.

| Paired live swims | Return window | Competing paths | Time difference on shared hits |
| --- | --- | --- | --- |
| [Development at 0.6 s](cube-window-policy.csv) | 8/12 | 9/12 | 1 ms slower |
| [Fresh at 0.6 s](cube-window-fresh.csv) | 5/8 | 5/8 | 450 ms faster |
| [Fresh at 0.5 s](cube-window-fresh.csv) | 0/8 | 0/8 | No shared hits |

Seed 655236293 switched to the following turn during the swim and hit
at 24.46°. The new comparisons preserved the same five successes and
eleven misses. The largest step from initial planning to contact on
the fresh starts was 92.2 ms, over the 85 ms budget. The faster mean
on five shared hits is too little evidence to promote the controller.
All 44 live recordings replayed exactly.

The [geometry experiment](cube-window-geometry.csv) pairs the same
120,000 sampled final poses and relative directions across speeds
and tilts. Of these, 59,048 place a hull vertex inside the paint.
At 45° tilt and 0.5 s per turn, zero samples reached a painted
endpoint without earlier contact at 1.35 m/s relative speed, 77 did
at 1.65 m/s and 2,367 did at 1.95 m/s. These are geometric counts
over the final 20 physics intervals at constant velocity and fixed
heading. The experiment ignores earlier collisions, discrete motor
limits and the path needed to reach that state. It cannot establish
the maximum achievable success rate.

To reproduce from the Python directory with native kernels built,
run `python -m autonomous.window_policy DATA.npz PANELS...` on the
same ten clearance panels as the outline audit. Run
`python -m autonomous.window_policy NEW.npz DATA.npz --train` to fit
new weights, or `python -m autonomous.window_policy NEW.csv DATA.npz --evaluate`
to evaluate the bundled weights. Run
`python -m autonomous.window_geometry NEW.csv` for the geometry table.
For development, repeat the previous three draws using `hull_windows`
on the same starts. For fresh runs use both `hull_return` and
`hull_windows` with schedule seeds 387432 and 704673, `--periods 0.6 0.5`,
each period filter separately and `--balanced --shapes cube --fine-spin`.
Pass each baseline and candidate pair to `autonomous.hull_report`.

### Choosing a reachable hull pose

At half a second per revolution, contact can shift to the previous
corner with a small change in depth or phase. We tried two changes.

1. Fit up to seven seconds of stereo outlines and refine the frequency
   around the best of 90 coarse guesses. Across [28 sensor histories](cube-history.csv)
   the mean center error from 1 to 5.5 seconds ahead dropped from
   13.54 to 8.99 mm against a sinusoid fitted to recorded positions.
   Simulated hits rose from 0/8 to 3/8 at 0.5 seconds per turn and fell
   from 16/20 to 14/20 at 0.6. The live history experiment therefore
   uses the longer fit only above 11.5 rad/s.
2. Use that estimate to work backward from a painted first contact.
   The pose solver samples 40,000 endpoints, screening the preceding
   20 physics steps at a relative speed of 1.7 m/s. For each of eight
   turns it tries 24 poses, adjusting nine motor parameters with damped
   least squares. The first seven iterations target position, heading
   and velocity. Fourteen more penalize early overlap on the three
   cube axes and distance from the paint. Full hull collision checks
   then rank the commands under 13 forecast variations including nominal.

| Half-second cubes | Development | New starts |
| --- | --- | --- |
| [Longer history, Unreal](cube-history-live.csv) | 2/8 | 0/8 |
| Pose solver, fitted motion | [4/8](cube-pose-study.csv) | [7/8](cube-pose-new.csv) |
| Pose solver, synchronous Unreal | [3/8](cube-pose-development.csv) | [6/8](cube-pose-live.csv) |

The two history panels used schedule seeds 387432 and 704673 for
development and 614583 and 927231 for evaluation. The original
window controller scored 0/8 on development and 1/4 on draw 927231.
Its 614583 panel failed the existing surface check (41.4702 cm
against a minimum of 41.5 cm). The [four longer-history swims](cube-history-unpaired.csv)
remain in the history total. Both new draws have valid matched
history and pose recordings. All eight pairs shared motor commands
until the decision. Replaying the pose search reproduced all eight
command sequences.

The simulated comparison extrapolates the target past the recorded
swim when necessary. Five predicted successes on new starts used over
two seconds of extrapolation. Unreal verified four of those five.
Seed 1008185142 missed at 25.90° against a 25.71° limit. Seed
1139727364 struck early at 47.92°. The six hits occurred between
7.39 and 9.39 seconds of simulated time. The simulator waited for
the calculation, which took a median 3.61 seconds on the planning tick.
This exceeds the 85 ms budget. Use the solver as a training reference
and keep Glimpse as the live default.

To reproduce, use the preceding balanced cube command with
`--period-filter 0.5` and variants `hull_history` and `hull_pose`.
Run `python -m autonomous.pose_report NEW.csv --pair HISTORY POSE`
for each pair, repeating the pair argument to combine draws.
Use `python -m autonomous.pose_study NEW.csv PANELS...` on the earlier
window recordings for development and new history recordings for evaluation.
Run `python -m autonomous.history_audit NEW.csv PANELS...` on the
28 earlier window recordings to compare stereo fits at both speeds.

### Learning which pose searches to run

We used the pose solver to label eight possible turns per approach.
Each of 40 independent clearance starts supplied three random axes and
phase offsets at 0.5 seconds per turn. A split by starting family kept
24 approaches for model selection and 96 for training on an RTX 3070.
The models estimate search cost, contact time and nine motor parameters
from the fish state and predicted motion at a candidate arrival.
The four-proposal model trains the closest prediction and applies a
smaller loss to the remaining proposals.

| Model | Direct hits | Four turns with 14 refinement steps | One full search | Early stopping |
| --- | --- | --- | --- | --- |
| Linear | 0 | 4 | 17 | 20 |
| Two dense layers of 64 units | 0 | 5 | 17 | 21 |
| Two layers of 96 units, four proposals | 0 | 4 | 14 | 21 |

Each column uses the [same 24 simulated approaches](cube-pose-models.csv).
The direct column checks one turn, selecting among proposals by simulated
cost. A contact time of zero marks no predicted contact. The full-search
columns rank turns and use the original physical solver for each checked
turn. They use nominal first contact under the input forecast. These are
model selection results, with no independent measurement of target motion.

Checking only the first turn scored 7/24 and always waiting seven turns
scored 19/24. The full eight-turn sweep scored 21/24. Stopping at cost
0.85 in chronological order also scored 21/24, averaging 5.00 searches.
Dense ranking matched that score with 3.92 searches. Chronological order
gave earlier simulated contact (2.98 vs 3.75 seconds after commitment).

In Unreal, `hull_ranked` uses the dense ordering. It stops on a predicted
hit costing at most 0.85. After checking all eight it keeps the cheapest
path if that path predicts a hit. Otherwise it tries up to four later
turns. On [eight new starts](cube-ranked-all.csv) it scored 4/8. Both
choices beyond seven turns struck an earlier corner. The fastest planning
step took 769 ms, still above the 85 ms budget.

The full solver failed the surface check for seed 971070776 (41.482 cm
against a minimum of 41.5 cm). The ranked miss remains in the total.
We reran the other three starts of that group for both controllers.
On the [seven valid pairs](cube-pose-ranked.csv), both controllers hit
the same four targets. Ranking reduced median planning time from 3.56
to 2.71 seconds. Mean swimming time on shared hits fell by 0.35 seconds.
The longest planning step took 6.93 seconds. These small samples give
no evidence of improved accuracy from ranking alone.

Use `python -m autonomous.pose_labels NEW_DIR PANELS... --exclude HELD_OUT...`
on the ten clearance panels, excluding the four history panels. Then run
`python -m autonomous.pose_student NEW_DIR NEW_WEIGHTS.npz` on CUDA.
`python -m autonomous.pose_validation NEW_DIR NEW.csv` evaluates the bundled
weights. For Unreal use schedule seeds 852703 and 309182 with the preceding
half-second command and variants `hull_pose` and `hull_ranked`. The matched
repeat for 852703 adds `--only-seeds 576026157 703434526 972915783`.
Pass the full solver first in each pair to `autonomous.pose_report`.

### Rechecking the approach before touch

The ranked controller commits to a motor sequence that can last several
seconds. A small forecast error can bring the preceding corner into the
hull. The feedback experiment continues collecting stereo outlines during
that sequence. It uses the predicted motor path to express each observation
in the original coordinate system. One second before predicted first
contact, it fits a new trajectory using only observations so far.

The fish compares staying on course with 255 perturbations of the remaining
commands. Each is tested at the nominal center and six offsets (±3 mm in
depth and ±6 mm along each transverse axis). The score combines the fraction
of misses and mean angular error capped at 60°, weighted by 0.007 per degree.
The recent fit gets 75% of the weight and the original gets 25%. A change
costs 0.04. If the new fit fails, the original sequence continues.

| Live half-second cubes | Ranked | With feedback | Recovered | Lost |
| --- | --- | --- | --- | --- |
| [Development](cube-update-live.csv) | 4/8 | 5/8 | 2 | 1 |
| [New starts with protection](cube-update-fresh.csv) | 5/8 | 6/8 | 1 | 0 |

The two development recoveries moved first contact from 46.15° and
48.76° to 24.40° and 24.63°. The loss moved 25.65° to 25.82° even
though the fresh estimate had favored keeping the original course.
For new starts we therefore required over 0.25° of angular improvement
if the fresh estimate predicted a hit. These groups test different
versions and cannot isolate the benefit of that rule.

On new starts, four swims changed course. Seed 526120296 hit at 24.19°
instead of missing at 27.50°. The five shared hits kept the same contact
times. Seed 1042356198 still hit a corner. Seed 682846212 missed despite
both forecasts predicting success. The feedback tick took 48.3–79.4 ms.
Initial planning took 0.75–6.99 seconds, exceeding the 85 ms budget.
The simulator waits for commands. These results do not establish
real-time control or performance on other shapes.

Use the same balanced half-second cube command with `hull_ranked`
as the baseline. For development run `hull_update` with seeds 852703
and 309182. For new starts run `hull_guarded` with 137092 and 668904.
Run `autonomous.pose_report` on each group with the ranked panels
first. All 16 pairs matched through the tick before the update and
replaying the updated controllers reproduced all issued commands.

### Planning first contact on five moving shapes

The mixed-shape trial selects `surface_polish` with both calibrations,
`surface_peak` with only the five-shape calibration, or `surface_turn`
without either when the Glimpse
checkpoints, calibrated stereo edges, multi-shape CPU kernel and
FineSpin worker are available. It uses 120 Hz physics and 20 Hz
commands. Run `build-hull.cmd` from the repository root to update an
older cube-only kernel. Without the new components the trial falls
back to Glimpse or the existing reader fallbacks. Use
`--variant glimpse --fine-spin` for a matched control.

Glimpse still provides the learned visual classification, motion and
speed estimates. This is a hybrid controller. No model was retrained
for this comparison. Only the scoring code knows the requested mesh,
initial phase, tilt and period. The controller uses the stereo vote,
observed paint phase, angular rate, inertial state and motor history.
For estimated rates between 4 and 9.5 radians per second it fits the
recent stereo silhouettes and predicts the center and paint at future
physics steps. The torus silhouette determines range but carries no
information about paint phase. The visible paint supplies that angle.
A failed fit leaves the original commands in place.

For each of 128 motor sequences the planner scores the first contact
under seven combinations of range, transverse and phase error.
It starts with two generations and revises the unsent commands up to
18 times. The torus uses the tube centerline. The spiky sphere uses
a spherical core and tapered samples of its 76 spikes. The cylinder
uses the end planes and curved side. The octahedron uses clipped edges.
These contact models are approximations. Only the worker scores hits.

The initial development runs used schedule 564320 at 1.2 and 0.8 s.
Range corrections were fixed at −17 mm for spikes, +14 mm for the
cylinder and +28 mm for the ring. The 32 solid and eight torus
development hits include calibration examples. The Glimpse cube
group at 0.8 s failed the independent surface check and was excluded.

On schedule 418621 the first five-shape planner (`surface_plan`)
hit 39/40. Two swims motivated changes. With ample distance left,
the revised planner drops a stale arrival more than two revolutions
beyond the earliest feasible window. It also prefers an octahedron
tip near the middle of the bow face. That avoids treating an almost
tangential brush as equivalent to a centered impact. The [1.3 s
comparison](surface-paired.csv) includes Glimpse, the original
planner and the revision. The [0.9 s retest](surface-retest.csv)
compares the two planners. The 0.9 s Glimpse panel failed the surface
check. No rejected panel contributes to the scores.

The revision reached 40/40 on these retests. The 61.94 s octahedron
swim took 7.94 s after the change. Glimpse took 36.61 s on that start.
The median paired change from Glimpse was −0.021 s on 18 shared hits.
The missed 0.9 s octahedron went from 72.87° to 0.014°. All 5,596
retest decisions met 85 ms. Lockstep results do not guarantee a
real-time deadline.

On [separate starts](surface-holdout.csv) with schedule 718031,
the revised controller hit 20/20 at 1.0 s and 19/20 at 1.5 s.
Median successful time was 7.125 s. The miss was the vertical
spiky sphere at −65° tilt, seed 309352297. Its 25.779° contact was
outside the 25.714° limit. The slowest per-swim 95th percentile
was 53.273 ms. One of 5,665 steps took 96.330 ms on a cylinder.
These starts were separate from the calibration and retest sets.
All three schedules used the same physics rate and paint tolerance.

Reproduce from `python` with fresh output directories. Each period
uses the horizontal and vertical paths with both spin signs. Within
a period the five shapes share the same four phase and tilt draws.
The ring spins about its fixed axis. The scores therefore represent
eight start families across two periods. These trials use normal
visibility and do not establish performance during prolonged blackouts
or on half-second turns.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($p in '1.0','1.5') {
    & $py -m autonomous.solid_trial "../Local/hold-$p" --seed 718031 --balanced --periods 1.0 1.5 --period-filter $p --shapes torus spiky cube octahedron cylinder --fine-spin --variant surface_sync
    & $py -m autonomous.interception "../Local/hold-$p" --arm surface_sync
}
& $py -m autonomous.surface_report ../Local/hold.csv ../Local/hold-1.0 ../Local/hold-1.5
```

### Range and phase errors on the spiky sphere

The `spike_margin` variant extends `surface_sync` only on a visual vote for the
spiky sphere. A leading spike can touch before the planned approach.
Keep all seven earlier checks and add four cases crossing ±9 mm of
range error with ±0.065 radians of phase error. The phase allowance
was selected in replay. On two development repeats the 1.5 s miss
went from 25.779° to 3.214° and a 0.9 s control hit stayed inside
at 5.858°. The repeats are excluded from the new comparison.

On [16 new matched starts](spike-margin.csv) at 1.5, 1.1, 0.8 and
1.4 s per turn, hits went from 15/16 to 16/16. Maximum angular
error fell from 25.73° to 5.20°. Median time increased by one
physics step (8.3 ms) over the 15 shared hits. Two of 2,317 control
steps exceeded 85 ms, peaking at 89.625 ms. The earlier planner
had no overruns in 2,313 steps. The small panel cannot establish a
perfect hit rate. Faster turns outside the planning window and
long visual occlusions were not part of this comparison.

Run from `python` with the same checkpoints and worker.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_sync','spike_margin') {
    & $py -m autonomous.solid_trial "../Local/spike-$arm" --seed 614925 --balanced --periods 1.5 1.1 0.8 1.4 --shapes spiky --variant $arm --fine-spin
}
& $py -m autonomous.surface_report ../Local/spike-margin.csv ../Local/spike-surface_sync ../Local/spike-spike_margin
```

### Faster approaches and loss of sight

The visible approach uses `surface_turn`. The 0.7 s target
rotates at 8.98 rad/s. The earlier ring fit stopped at 8 rad/s,
so a good initial sighting could still send the fish around the wrong
side. `surface_quick` widens the signed search to ±10 rad/s with
0.05 rad/s spacing and the same two local refinements. The planner
accepts estimated rates strictly between 4 and 9.5 rad/s. The wider
fit also changed early motor commands at lower rates. All [16 slower
torus reruns](surface-rings.csv) at 0.9, 1.0, 1.3 and 1.5 s still hit.
Two of 1,739 decisions exceeded 85 ms and the peak was 108.53 ms.

With seed 721982, `spike_margin` and `surface_quick` hit [4/16 and
14/16](surface-fast.csv) on matched 0.7 s starts. Both hit all four
octahedra. Rings and cylinders each rose from zero to four and cubes
from zero to two. The earlier spiky group failed the independent
mesh check and is excluded from both sides. The wider planner hit
3/4 spiky spheres for a standalone total of 17/20. On [a second
schedule](surface-fast-new.csv) with seed 394167 it hit 20/20.
Each set spans four phase and tilt families shared across five shapes.
The second set had one 85.25 ms step among 2,811 decisions.

`surface_turn` adds a cube retry above 8.5 rad/s. If the nominal
forecast misses and the mean cost is at least 1, it searches one
turn later on the next exposure, keeping the original IMU snapshot
and the command already sent. On [the first four cubes](surface-retry.csv)
this recovered one miss in 0.68 s of extra swim time. The other
miss improved to 26.01°, still outside the paint. The two earlier
hits were unchanged. Repeating the second four cubes kept all four
hits. These retries are comparisons on existing starts.

Two full-camera blackout checks scored 5/5 each. At [1.3 s](surface-blackout.csv)
the earlier surface_sync controller lost frames 30–69. At [0.7 s](surface-blackout-fast.csv)
surface_turn lost frames 45–84. The slower ring used Glimpse through
contact. All five faster swims entered the planner and one spiky sphere
step took 153.77 ms. Unreal waits for the controller. Each check uses
a single horizontal start family, with the target visible again before
contact. Neither established behavior during a blind final approach.

For each arm and schedule use the following command pattern from
`python`. Keep the matched seed and full period list when filtering.
The blackout arguments count exposures at 20 Hz. The scorer checks
both saved camera arrays and the visibility mask.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.solid_trial ../Local/fast-check --seed 394167 --balanced --periods 0.7 --shapes torus spiky cube octahedron cylinder --variant surface_turn --fine-spin
& $py -m autonomous.solid_trial ../Local/blind-check --seed 394167 --balanced --periods 0.7 --variant surface_turn --fine-spin --blackout 45 40 --only-seeds 393191928 649044472 904897016 1160749560 1416602104
& $py -m autonomous.surface_report ../Local/blind-check.csv ../Local/blind-check
```

### First contact after both eyes go dark

Each moving target completes a revolution in 0.7 seconds. At 3.90 seconds both cameras go black through first contact. The 20 cases cover four starting conditions shared by five shapes, both spin signs and both crossing axes. Calibration and model selection excluded these families. The earlier 2-second dropout test restored sight before contact.

| Controller | Torus | Spiky sphere | Cube | Octahedron | Cylinder | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stereo memory | 4 | 3 | 2 | 4 | 1 | 14/20 |
| Every frame | 4 | 3 | 3 | 4 | 3 | 17/20 |

Each shape has four trials. The every-frame model is `surface_dense`. The visible path is unchanged. Across the five shorter dropouts and four fully visible cube checks, all 1,328 commands matched `surface_turn`.

The previous controller's octahedron contact for seed 1450168797 failed the geometry check. The first batch was rejected. We reran the remaining 19 starts and excluded that seed from both learned variants for the [matched comparison](surface-blind-matched.csv). The previous controller hit 6/19, stereo memory hit 13/19 and every frame hit 16/19. All six previous hits were preserved. Their median time change was −4 ms.

[Matched first contacts and latency](surface-blind.csv) include signed range error at handoff in mm and absolute paint direction error at the last command in degrees for solids. These measurements use simulator labels after the swim. The torus uses a different rotation convention and has no direction score in that column.

The stereo network corrects silhouette measurements. Glimpse still supplies the approach and the hull planner chooses the motor sequence. The network has 14 inputs per support direction, two tanh layers with 64 and 32 units, and five outputs selected by the visual shape estimate. A linear model and a 32-unit network competed on the same selection set. With 3,636 training pairs from 24 families and 607 selection pairs from four others, the winning model reduced shape-averaged selection error from 0.172 to 0.103 pixels. Cube error rose from 0.140 to 0.143 pixels.

Both variants use the last stereo fit, advance the paint phase and transverse center motion, and subtract the fish's inertial displacement. A blind fit requires at least three seconds of observations and expires three seconds after the last usable image. The ring can start planning at 2.45 m during blackout. Stereo memory uses every third exposure. Every frame also applies a median depth correction measured from 120 training swims. This comparison changes both sampling and bias correction.

All three remaining misses shared a 42° tilt and 303.75° starting phase. The cube and spiky sphere missed by less than 0.2° beyond the paint boundary. The cylinder hit at 45.04° despite a paint direction error under 0.2° at the last command. Its estimated range was 13.5 mm too long. These four start families give limited evidence about other speeds, tilts or blackout lengths.

Median successful interception took 7.325 s with every frame. Median time change was zero on the 14 shared successes. In lockstep simulation, 15 of 2,797 decisions exceeded 85 ms and the peak was 161.8 ms. The simulator pauses for those decisions. This is not evidence of meeting a real-time deadline.

Run from the Python directory with the 120 Hz worker, native hull library and checkpoints available.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_fit','surface_dense') {
    & $py -m autonomous.solid_trial "../Local/dark-$arm" --seed 376521 --balanced --periods 0.7 --shapes torus spiky cube octahedron cylinder --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/dark.csv ../Local/dark-surface_fit ../Local/dark-surface_dense
& $py -m autonomous.interception ../Local/dark-surface_dense --arm surface_dense
$ids = (Import-Csv ../Local/dark.csv | Where-Object { $_.seed -ne '1450168797' }).seed
& $py -m autonomous.solid_trial ../Local/dark-surface_turn --seed 376521 --balanced --periods 0.7 --shapes torus spiky cube octahedron cylinder --variant surface_turn --blackout 78 1277 --fine-spin --only-seeds $ids
& $py -m autonomous.surface_report ../Local/matched.csv ../Local/dark-surface_turn ../Local/dark-surface_fit ../Local/dark-surface_dense --exclude-seed 1450168797
```

For GPU training, pass paths to the mixed 1.2/0.8, 1.3/0.9 and 1.0/1.5 second recordings (seeds 564320, 418621 and 718031) to `python -m autonomous.surface_calibration OUTPUT TRAIN_PANELS --validation SELECTION_PANELS`. The selection recordings use seed 721982 at 0.7 s. The module's `range_bias` function takes the training panel paths and checkpoint path and returns the fitted median offsets in meters.

### Crossing direction during camera loss

The two-axis controller `surface_axes` uses the previous visible approach. The extra checks require both eyes to be blank at the start of hull planning. Without the five-shape weights the trial falls back to `surface_turn`.

* `surface_clearance` tests a 16 mm nearer surface at three paint angles for spiky spheres and cylinders. It steers tangentially on spiky spheres and the immediate fast cube approach.
* `surface_patient` gives a high-risk cube approach five more 20 Hz steering updates before braking for another turn. The later plan must keep the six commands already sent.
* `surface_axes` also checks eight combined offsets on cubes and octahedra above 8.5 rad/s. Each changes range by ±12 mm and one transverse coordinate by ±12 mm. Keeping these axes independent covers errors outside the spin plane. The 12 mm value was selected using both 0.7 s development sets.

Both eyes went dark at 3.90 s until contact. Each 0.7 s set has four starts per shape, with both crossing directions and spin signs. We scored the first contact only.

| Live comparison | Result |
| --- | --- |
| [First 20 starts](surface-clearance.csv) | Every frame 17/20, extra clearance 19/20. Median time change zero across 17 shared hits. |
| [Second 20 starts](surface-clearance-new.csv) | Extra clearance 18/20. The cube and octahedron failures informed the next search. |
| [Five more updates](surface-patient.csv) | Cubes improved from 6/8 to 7/8 over the two sets. The 42° cube hit in 6.95 s instead of missing at 7.62 s. |
| [Separate transverse axes](surface-axes.csv) | Cubes and octahedra improved from 13/16 to 16/16. The other 24 development swims reproduced all 3,200 commands, for a combined 40/40 using reruns and replay. |
| [Other speeds](surface-clearance-mixed.csv) | 20/20 at 0.8, 0.9, 1.1 and 1.4 s. One start per shape at each period. All 2,759 commands matched on replay with the new default. |
| [Independent evaluation](surface-axes-hold.csv) | 18/20 at 0.7 s on seed 485179. Median successful time 7.367 s. |

The independent set missed an octahedron at 62° tilt with no hull plan and a cube at 46° tilt after a retry. The cube hit at 28.85° even though the final paint direction error was just 0.35°. These results cover four independent starts per shape at one blackout onset. They do not establish performance at all angles or at faster speeds. The worker pauses for decisions in lockstep simulation. On this set 12 of 2,800 commands exceeded 85 ms and the peak was 162.2 ms.

To reproduce in the Python directory, run the following with the same 120 Hz worker and native library. The two preliminary comparisons use seed 376521 or 683159. For each seed run all five shapes with `surface_clearance`, cube only with `surface_patient`, then cube and octahedron with `surface_axes`. The shared comparison uses `autonomous.surface_report` with the corresponding `--shapes` filter.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.solid_trial ../Local/axes-hold --seed 485179 --balanced --periods 0.7 --shapes torus spiky cube octahedron cylinder --variant surface_axes --blackout 78 1277 --fine-spin
& $py -m autonomous.surface_report ../Local/axes-hold.csv ../Local/axes-hold
& $py -m autonomous.solid_trial ../Local/axes-mixed --seed 629018 --periods 0.8 0.9 1.1 1.4 --shapes torus spiky cube octahedron cylinder --variant surface_clearance --blackout 78 1277 --fine-spin
& $py -m autonomous.interception ../Local/axes-mixed --arm surface_axes --recorded-arm surface_clearance
```

### Recovering angular speed from sparse sightings

The `surface_sparse` controller introduced two changes for total visual loss.

* If the ordinary face tracker reports at most 4 rad/s or has no estimate, try recovering a fast rotation from isolated sightings. At least three nearby pairs must agree on a fast direction and speed. The search scores phase consistency across the full history with a capped error per sample and a penalty for departing from the local speed estimate. At least 80% of sightings must agree within 0.20 radians and span at least 1.5 seconds. The stereo silhouette fit must still succeed. In a separate screening check on 77 archived slow swims, no fallback triggered at any of 5,141 sampled points. Those are correlated observations, not independent live trials.
* When the initial fast cube plan and its first revision both predict a high-risk miss, evaluate braking for another turn with the first motor command fixed. Switch early only for a predicted hit with lower cost. Otherwise retain the previous five-update refinement.

On the [20 reruns](surface-sparse.csv) at 0.7 s per turn, both eyes went dark at 3.90 s until contact. The 62° octahedron estimate recovered from 3.13 to 8.98 rad/s. First contact improved from 89.69° to 2.58°. On the 46° cube, committing to the later turn sooner moved first contact inside the paint at 23.75°. The controller hit 20/20 compared with 18/20 previously. Median time change on the 18 shared hits was zero. All 2,336 commands on the previous 16 fast cube and octahedron trials replayed unchanged. These are development results.

[Independent starts](surface-sparse-fresh.csv) used seed 218337 with the same blackout. All 20 first contacts were on paint, four per shape. The median successful time was 7.333 seconds. The largest angular error was 22.62° on a cylinder. There were 14 decisions over 85 ms out of 2,808, peaking at 180.5 ms.

The worker advances in lockstep. On the development rerun 17 of 2,805 control decisions exceeded 85 ms, with a peak of 173.1 ms. This is a simulation result. Four independent starting conditions per shape at a single speed do not establish reliability across all angles, faster spins or longer blackouts.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($seed in 485179,218337) {
    & $py -m autonomous.solid_trial "../Local/sparse-$seed" --seed $seed --balanced --periods 0.7 --shapes torus spiky cube octahedron cylinder --blackout 78 1277 --fine-spin --variant surface_sparse
    & $py -m autonomous.surface_report "../Local/sparse-$seed.csv" "../Local/sparse-$seed"
}
```

### Six tenths of a second per turn

Fast rotation (`surface_rapid`) uses the short-arc face tracker on all faceted targets. The torus estimator searches up to 12 rad/s in either direction. The hull planner accepts measured speeds above 4 and below 11.5 rad/s. The normal visible approach can also change because speed estimation starts before the blackout.

* [Initial comparison](surface-rapid.csv) with both cameras dark from 3.90 s through first contact. At 10.47 rad/s, the previous torus estimate saturated at 10 rad/s and the four solids had no speed estimate. The ring missed, and all four solids timed out at 67.75 s. The new controller hit 5/5 on those starts.
* [Twenty other starts](surface-rapid-wide.csv) with both crossing axes and spin signs. The new controller hit 17/20 with a median successful interception of 7.20 s. All three misses were cubes at −32°, −26° and −54° tilt. The final paint direction errors were under 0.8°. The largest control time was 190.7 ms and 18 of 2,878 decisions exceeded 85 ms. Timing is measured in lockstep simulation.
* [Slower reruns](surface-rapid-regression.csv) at periods of 0.7 to 1.4 s. Across the two short-sighting panels and the mixed-speed panel, 53/60 swims reproduced every command. Six rings and one octahedron changed. All 12 rings and that octahedron hit in live reruns, so six of the 13 reruns also have exact replay evidence.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_sparse','surface_rapid') {
    & $py -m autonomous.solid_trial "../Local/limit-$arm" --seed 418953 --periods 0.6 --shapes torus spiky cube octahedron cylinder --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/limit.csv ../Local/limit-surface_sparse ../Local/limit-surface_rapid
& $py -m autonomous.solid_trial ../Local/wide --seed 761403 --balanced --periods 0.6 --shapes torus spiky cube octahedron cylinder --variant surface_rapid --blackout 78 1277 --fine-spin
& $py -m autonomous.surface_report ../Local/wide.csv ../Local/wide
```

### Final steering on fast cubes

The `surface_finish` controller inherits Fast rotation. Only a cube with a fitted rate above 9.5 rad/s gets a second steering segment. The planner can change bank, pitch, yaw and lateral thrust about 0.55 seconds before predicted contact. After sending the first command, it compares a risky approach with braking for two more turns (five for costs above 1.5). Both candidates keep the command already sent. Planned delay describes the aim time. A corner can touch the hull earlier.

All rows below use 0.6 seconds per turn. The first hull contact must land within 25.71° of the paint center. Blackouts run from 3.90 seconds to the end.

| Cube starts | Fast rotation | Final steering |
| --- | ---: | ---: |
| [Development, 761403](surface-finish.csv) | 1/4 | 4/4 |
| [Fresh blackout, 723041 and 350162](surface-finish-fresh.csv) | 6/16 | 9/16 |
| [Continuous vision, 584903](surface-finish-visible.csv) | 0/4 | 2/4 |
| [Original check, 418953](surface-finish-first.csv) | 1/1 | 1/1 |

The fresh result includes four gains and one regression (1043600440). The five shared hits took a median 8.3 ms longer. All 16 final plans aimed at the current turn. The fresh runs used lockstep simulation and 14 of 2,320 decisions exceeded 85 ms, peaking at 106.7 ms. These results leave both accuracy and real-time latency open.

Reproduce the larger fresh set from the Python directory with the calibrated checkpoints and FineSpin worker installed.

```powershell
foreach ($arm in 'surface_rapid','surface_finish') {
  & $py -m autonomous.solid_trial ../Local/check-$arm --seed 350162 --balanced --periods 0.6 0.6 0.6 --shapes cube --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/check.csv ../Local/check-surface_rapid ../Local/check-surface_finish
```

### Reconsidering a direct crossing

The `surface_reconsider` controller runs the same final steering search for cubes above 9.5 rad/s. After five commands it keeps any existing delay and any direct plan with cost below 0.9. Otherwise it tries the next revolution. The new trajectory must preserve the five commanded motor vectors. Final steering starts 0.85 seconds before the new projected contact, with up to 25 revisions from the original planning tick. If still braking at command five, the nominal forecast gets six extra votes and the position margin is halved. The timing choice is a heuristic. The controller receives no simulator measurements.

| Paired cube starts at 0.6 s per turn | Final steering | Reconsider |
| --- | ---: | ---: |
| [Development, 350162](surface-reconsider-dev.csv) | 5/12 | 8/12 |
| [Fresh, 652491](surface-reconsider-fresh.csv) | 2/8 | 5/8 |

Both eyes went dark at 3.90 s through first contact. In the fresh panel five swims changed at command six. Three gained hits, two still missed and both previous hits kept their times. On development starts two shared hits took about 0.6 s longer. Across both panels 17 of 3,109 decisions exceeded 85 ms with a peak of 118.7 ms. The worker pauses while the controller thinks.

As a regression check, replay produced identical commands on 10 of 13 earlier swims. The other three ran live. Seed 808540443 still hit after waiting longer. Seeds 628628715 and 829047546 still missed with continuous vision, leaving that panel at 2/4. The original development quartet stayed at 4/4. These checks reuse starts and are separate from the fresh score.

Reproduce the fresh comparison from the Python directory. For development use seed 350162 with three copies of 0.6 in the period list. Repeated periods generate distinct combinations of tilt, phase, direction of spin and crossing.

```powershell
foreach ($arm in 'surface_finish','surface_reconsider') {
  & $py -m autonomous.solid_trial ../Local/retry-$arm --seed 652491 --balanced --periods 0.6 0.6 --shapes cube --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/retry.csv ../Local/retry-surface_finish ../Local/retry-surface_reconsider
```

### Choosing a turn and reading half-second rotations

At 20 Hz a 0.5 s revolution spans ten frames. The calibrated mixed-shape controller uses a ±14 rad/s grid on rings and allows hull planning below 13.5 rad/s. On a fast cube above 9.5 rad/s, `surface_windows` spends at most four more commands comparing alternative turns. Every new trajectory starts from the original inertial snapshot with the executed motor prefix locked. The search stops comparing when cost falls below 0.6. Delays refer to the planned turn. They can change as the search proceeds.

At 0.6 s per turn, [12 new cube starts](surface-windows-fresh.csv) gave the same eight hits in both arms with unchanged hit times. The new search exceeded 85 ms on 26 of 1,801 decisions compared with 8 of 1,790. On [20 earlier starts](surface-windows-replay.csv), 14 replayed exactly and six were rerun in Unreal. Two misses became hits, moving the combined result from 13 to 15. Both shared hits among the six changed swims took longer. These were development cases.

At 0.5 s per turn the [first five swims](surface-windows-half.csv) produced 4/5. The [balanced panel](surface-windows-wide.csv) produced 11/20. The octahedron timeout had seven strong observations spaced ten ticks apart. The updated reader allows one weaker adjacent reading after three sightings spaced 9 to 11 ticks apart with gaps differing by at most one tick. A second weak reading cannot follow the first. This supplies a local direction for the existing spin fit. On cylinders above 11.5 rad/s the planner aims one turn later with a separate steering segment about 0.85 s before expected contact.

[Matched octahedron and cylinder reruns](surface-pairs.csv) improved from 3/8 to 7/8. The timeout became a 7.075 s hit and three of the four missed cylinders hit. The remaining cylinder missed by a larger angle. On [19 independently drawn, validated starts](surface-pairs-hold.csv), the previous calibrated default `surface_pairs` hit 14. It scored 4/4 each on torus, spiky sphere and octahedron, 2/3 on cylinder and 0/4 on cube. Of 2,704 decisions, 16 exceeded 85 ms with a peak of 140.43 ms. The worker runs in lockstep, so this is not a real-time guarantee.

Two complete 20-start draws failed the existing geometry audit. Each contained a first contact too far inside a cylinder end cap. The cap is 42.5 cm from center with a 1 cm tolerance. Draw 842365 had a contact at 41.497642 cm on seed 1410456614. Draw 592358 had a contact at 40.935966 cm on seed 1277463624. Neither failed panel contributes scores. We reran the remaining 19 starts of the second draw from scratch. This leaves one unscored start, so the score cannot establish a full balanced hit rate.

The wider ring search changed commands on eight of twelve prior torus starts between 0.7 and 1.4 seconds per turn. All eight hit in live reruns. The other four replayed exactly.

#### Learning to select a turn

We reused the six-window simulation data generated by `autonomous.window_policy` from 40 prior approach families. Each of five folds held out eight complete families. The recurrent model sees the six possible future windows computed from a common sensor history. It has no access to future measurements. The probe adds the predicted first-touch angle after two generations of trajectory search for each window. Labels use the predicted angle after refinement. These are simulated choices under an earlier planner, separate from live first-touch results.

| Choice on 320 simulated approaches | Predicted hits | Median seconds from planning on hits |
| --- | ---: | ---: |
| Immediate | 199 | 1.33 |
| Lowest initial angle | 250 | 2.53 |
| Angle with a time penalty fitted on training families | 247 | 1.97 |
| Linear classifier | 222 | 2.20 |
| Two hidden layers | 209 | 1.96 |
| Bidirectional GRU | 221 | 1.38 |
| Three-model average | 222 | 1.99 |
| Linear with probe | 250 | 2.47 |
| Two hidden layers with probe | 246 | 1.94 |
| Bidirectional GRU with probe | 242 | 1.37 |
| Three-model average with probe | 250 | 1.99 |

Only 273 approaches contained any successful window. Successful subsets vary by model. With the probe, the ensemble traded 11 previous hits for 11 new ones compared with choosing the smallest angle. On the 239 shared hits it was faster on 66 and slower on 33. The median change was zero. The probe GRU was 0.575 s faster at the median on 229 shared hits with the angle rule, at a cost of eight fewer hits overall. None of the trained classifiers surpassed the best hit count of a simple angle comparison. The live controller still uses explicit trajectory scoring. [All out-of-fold predictions](turn-ranking.csv).

Reproduce from the Python directory with the calibrated checkpoints and FineSpin worker. Use CUDA-enabled PyTorch for the final training command and the simulation dataset generated in the earlier window experiment.

```powershell
& $py -m autonomous.solid_trial ../Local/half-wide --seed 261408 --balanced --periods 0.5 --shapes torus spiky cube octahedron cylinder --variant surface_windows --blackout 78 1277 --fine-spin
& $py -m autonomous.solid_trial ../Local/half-rerun --seed 261408 --balanced --periods 0.5 --shapes octahedron cylinder --variant surface_pairs --blackout 78 1277 --fine-spin
& $py -m autonomous.surface_report ../Local/half-rerun.csv ../Local/half-wide ../Local/half-rerun --shapes octahedron cylinder
& $py -m autonomous.solid_trial ../Local/half-new --seed 592358 --balanced --periods 0.5 --shapes torus spiky cube octahedron cylinder --variant surface_pairs --blackout 78 1277 --fine-spin --only-seeds 254053448 509905992 765758536 1021611080 683105269 938957813 1194810357 1450662901 1706515445 305952118 561804662 817657206 1073509750 1329362294 334098310 589950854 845803398 1101655942 1357508486
& $py -m autonomous.surface_report ../Local/half-new.csv ../Local/half-new
& $py -m autonomous.turn_ranking ../Local/window38.npz ../Local/new-turn-ranking.csv
```

### One turn earlier on half-second cubes

The previous calibrated default `surface_flank` combines the learned sensor correction with a trajectory search. Glimpse supplies the initial approach. When both cameras go dark, the fish can plan one revolution earlier using its fitted motion. The first contact must fall within 25.71° of the paint. The trials below blank both cameras from 3.90 s through contact.

| Matched starts | Previous | Earlier turn | Earlier turn with longer search and optional sideways approach |
| --- | ---: | ---: | ---: |
| [Development 592358](surface-early.csv) | 0/4 | 1/4 | 3/4 |
| [Development 261408](surface-early-wide.csv) | 1/4 | 3/4 | 3/4 |
| [Fresh 409137](surface-early-fresh.csv) | 0/7 | 1/7 | 2/7 |

The previous controller was `surface_pairs` except on 261408, where `surface_windows` used the same cube logic. We excluded seed 781724559 from all three scores after the previous controller's first contact fell inside the cube at |X| = 41.270253 cm, outside the 1 cm tolerance on a 42.5 cm half extent. The fresh result covers seven of eight planned starts.

The early search requires a cube rotating above 11.5 rad/s, an estimated gap between 2.5 and 3.6 m and 2.5 to 3.85 s to the planned crossing. The largest absolute component of the fitted sweep axis must be at least 0.84. After subtracting one period, the fish needs over 2 and at most 3.4 s left, with an estimated mean forward speed between 1 and 1.2 m/s. Otherwise the usual close approach remains available.

The earlier-turn variant allows 25 revisions. The default allows 38 and, for mostly vertical sweeps, samples a 13–26 cm sideways offset and steers back across the center during the final 1.4 s. These changes were tested together. The fish hit 7/8 when the earlier turn was selected and 1/7 otherwise. Near-diagonal sweeps remain difficult. Across the default runs, 12 of 2,185 decisions took over 85 ms, peaking at 123.861 ms in lockstep.

The report measures fish speed, speed relative to the moving center and radial closing speed over 0.1 s ending at the last exposure before contact. These simulator measurements are for analysis only. On the 68° replay, closing speed fell from 1.407 to 1.396 m/s while the fish converted a miss into a 25.19° hit.

Reproduce the first development comparison from `python` with the simulator worker available.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_pairs','surface_early','surface_flank') {
    & $py -m autonomous.solid_trial ../Local/early-$arm --seed 592358 --balanced --periods 0.5 --shapes cube --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/early.csv ../Local/early-surface_pairs ../Local/early-surface_early ../Local/early-surface_flank
```

### Earlier crossings across a wider range of cube tilts

We tested moving cubes rotating once every 0.6 s. Each block of four starts crosses spin direction with the axis of translation. Phase quadrants and tilt bands are shuffled. The controller gets stereo and body sensors, with both images blank from tick 78 (3.90 s) to contact. The worker uses 120 Hz physics and 20 Hz decisions.

| Matched starts | Previous | Wider angles | Wider angles with a translation prior |
| --- | ---: | ---: | ---: |
| [Development 917613](surface-stride.csv) | 8/12 | 11/12 | 11/12 |
| [Fresh 653891](surface-stride-fresh.csv) | 6/12 | 9/12 | 9/12 |
| [Fresh 286149](surface-stride-hold.csv) | 10/16 | 12/16 | 14/16 |

The first comparison uses the recorded `surface_windows` baseline. The later `surface_flank` uses the same cube logic at this speed and supplied the other two baselines. The wider approach, `surface_stride`, allows all tilts when the fitted spin exceeds 10 and is at most 11.5 rad/s. It raises the required mean speed ceiling from 1.20 to 1.25 m/s in that interval. Faster cubes retain the previous angle and speed restrictions. This is a change to the trajectory search in the hybrid controller.

For `surface_cadence`, we measured the periods of center movement in 24 stereo calibration families from draws 564320, 418621 and 718031. The four modes rounded to 5.2, 6.0, 6.8 and 7.6 seconds. The fish fits the center from stereo first. If the estimated translation frequency lies within 0.02 rad/s of a mode, it refits the offset and sine and cosine coefficients at that frequency. A fit that raises the root mean square error by over 10% keeps the continuous estimate. The comparison caps individual errors at 8 mm. The continuous fit also stands outside those neighborhoods. Use `autonomous.cadence_study.training_periods` on the six calibration panels to recover the modes. A different distribution of center movement needs separate evaluation.

[Paired center predictions](surface-motion.csv) use identical observations through the first dark exposure. We replayed the original wider approach and scored both fits at its final pre-contact exposure. Simulator positions enter only after replay. Mean transverse error fell from 7.22 to 3.37 mm, and maximum error fell from 39.59 to 6.76 mm. The motion prior was evaluated after inspecting errors on these panels. Its results are exploratory.

The combined controller hit 34/40 versus 24/40. For absolute tilts between 33° and 57° inclusive the score rose from 4/16 to 11/16. All 22 common hits were earlier, with a median saving of 0.608 s. The two lost hits matter. On seed 537932629 the previous controller hit at 24.95° and both earlier approaches missed. The other lost hit was seed 760048850, from 25.30° to 28.65°. Separately, on seed 582744098 adding the prior turned a 24.90° hit into a 25.80° miss. Of 5,344 decisions, 40 exceeded 85 ms, peaking at 147.98 ms in lockstep.

The [separate test on 12 new starts](surface-stride-test.csv) used seed 376245 with three copies of 0.6. The combined controller scored 9/12 versus 8/12 and saved a median 0.625 s on the eight shared hits. The residual check reproduced all 1,588 commands. Across all 52 swims the combined controller hit 43 versus 32, including 14/21 versus 6/21 on the near-diagonal subset. All 30 shared hits came earlier, by a median of 0.613 s. Of 6,932 decisions, 53 exceeded 85 ms and the peak was 160.09 ms. These results include development cases.

We added the residual check after a synthetic 6.1 s center period was mistaken for 6.0 s. With 65 cm amplitude and 32 starting phases the unrestricted prior produced a mean 42.3 mm prediction error at 2.65 s. The check retained the continuous fit for every synthetic 6.05 and 6.1 s case. All 40 original stereo fits remained identical. The adjacent-speed replay checks matched 15 half-second swims and four 0.7 s swims exactly.

Reproduce the 12 fresh comparisons from `python`. For the other fresh set use seed 286149 with four copies of 0.6. For the development set use seed 917613 and replace `surface_flank` with `surface_windows`.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_flank','surface_stride','surface_cadence') {
    & $py -m autonomous.solid_trial ../Local/wider-$arm --seed 653891 --balanced --periods 0.6 0.6 0.6 --shapes cube --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/wider.csv ../Local/wider-surface_flank ../Local/wider-surface_stride ../Local/wider-surface_cadence
& $py -m autonomous.cadence_study ../Local/center.csv ../Local/wider-surface_stride
```

### Timing a diagonal crossing and recovering from a predicted miss

The previous default `surface_diagonal` changes fast cube approaches during stereo blackout. For a fitted spin above 11.5 rad/s and a sweep axis with both absolute components below 0.84, the fish estimates the dominant direction of center movement. It uses the guarded translation fit and compares crossing times one turn earlier through six turns later. A strong sideways sweep can favor the earlier approach. When the sweep follows the direction of travel, the fish can aim one turn later. Otherwise it selects the strongest opposing velocity from the current through the sixth later turn.

The fish targets a paint phase near 1.43 rad when the center moves with the sweep and −0.04 rad otherwise. The search samples nose positions on the moving face, biases the approach velocity against translation and refines steering over 35 revisions. All positions and rates at decision time come from the sensor history.

| Half-second moving cubes | Previous | Diagonal timing |
| --- | ---: | ---: |
| [Seven changed starts](surface-half-recovery.csv) | 1/7 | 5/7 |
| All 15 previous starts including eight exact replays | 8/15 | 12/15 |
| [New draw 217549](surface-half-fresh.csv) | 2/12 | 3/12 |

The three previous draws used `surface_flank`, which matches `surface_cadence` at this speed. The seven selected starts changed at tick 78. All 1,069 commands on the other eight matched. On seed 845803398 the fish hit at 6.675 s. On 915392838 it waited six more turns and hit at 10.20 s. The one shared development hit took 25 ms longer. Both shared hits on the fresh draw kept their original timing. On the fresh draw only three starts used diagonal timing. One cube never received a hull plan. There were 10 decisions over 85 ms out of 1,725 on the new draw, peaking at 113.38 ms.

#### Can a neural network predict failure before contact?

We used the four 0.6 s draws from the preceding study. Each fold held out a whole draw, with 52 distinct families across the four folds. Each input contains the initial plan and first four revisions through 4.10 s. The 17 values per step include forecast cost, angle, time, ten motor parameters, absolute sweep components, depth and fit residual. None use future simulator measurements. The target is an eventual miss. We trained on CUDA for 60 full-batch updates per fold, standardizing from training data alone. We averaged the five output logits before computing the probability. The bidirectional GRU sees only these five already available plans.

| Risk score | Pooled held-out ROC AUC | Misses in seven highest risks |
| --- | ---: | ---: |
| Fifth planner cost | 0.930 | 6 |
| Linear | 0.724 | 4 |
| 48 and 24 hidden units | 0.674 | 4 |
| Bidirectional GRU with 24 units per direction | 0.651 | 3 |
| Mean of three probabilities | 0.708 | 4 |

The [held-out predictions](crossing-risk.csv) contain only nine misses. This small comparison supports retaining the existing risk score. It does not resolve the value of a recurrent controller with more training data.

#### Comparing corrective commands

When the fifth cost reached 1.5, we locked the first five commands and restarted at 4.15 s. The [seven selected starts](surface-risk-recovery.csv) went from 1/7 to 2/7 with a shorter final steering segment (`surface_restart`) and 3/7 when aiming against translation (`surface_cross`). The other 45 swims replayed exactly. On [16 new starts](surface-risk-fresh.csv) switching unconditionally to the second route dropped the score from 15/16 to 14/16. The default keeps the previous 0.6 s approach.

The [two-route experiment](surface-contest.csv) kept both searches alive for twelve further decisions on the ten triggered starts from those 68 swims. The alternate route took control when its predicted cost beat the original by over 0.04. Both searches received each executed command before refining again. At the end the lower-cost route continued alone. This recovered three misses and kept all three shared hits, improving from 3/10 to 6/10. The shared hits took a median 8 ms longer. Decisions over 85 ms rose from 9/1,358 to 20/1,362 and the worst swim's 95th percentile increased from 43.17 ms to 94.43 ms. These cases informed development of the rule. Use `surface_duel` for further validation.

From `python`, rerun the fresh half-second comparison with the FineSpin worker and calibrated weights. For the 0.6 s comparison use seed 584172 with four copies of 0.6 and `surface_cross` as the second controller.

```powershell
$py = '..\.venv\Scripts\python.exe'
foreach ($arm in 'surface_cadence','surface_diagonal') {
    & $py -m autonomous.solid_trial ../Local/slant-$arm --seed 217549 --balanced --periods 0.5 0.5 0.5 --shapes cube --variant $arm --blackout 78 1277 --fine-spin
}
& $py -m autonomous.surface_report ../Local/slant.csv ../Local/slant-surface_cadence ../Local/slant-surface_diagonal
```

For risk prediction run `python -m autonomous.crossing_risk OUTPUT.csv PANELS --device cuda` with the original `surface_cadence` recordings in draw order 286149, 376245, 653891 and 917613. The saved CSV gives the exact family seeds. For selected comparisons use `--only-seeds` on both the trial and report commands.

### Choosing a route after stereo blackout

`surface_peak` extends `surface_diagonal` for moving cubes above 11.5 rad/s. It can start during synchronization, uses the guarded translation fit across tilts, and retries a failed fit from a nearer starting depth when the initial estimate exceeds 4 m. The same residual checks apply. The planner receives only sensor history and its own commands.

For each of the next twelve feasible crossings, estimate the signed lateral velocity of the cube at a chosen paint phase. Prefer higher speed with a small penalty for waiting. At the selected crossing, compare 0.55 s and 1.85 s of final steering with the original approach when available. The two new searches each sample 96 candidate paths per generation. Every route incorporates the same executed motor command at every comparison. After 19 commands the winning route continues refining alone. The comparison reduces the time penalty from 0.08 to 0.005 per second to prioritize first contact on paint. This is a planning change using the existing learned perception, with no new network weights.

| Moving cube at two turns per second | Diagonal timing | Route comparison |
| --- | ---: | ---: |
| [Development draw 217549](surface-peak.csv) | 3/12 | 6/12 |
| [Fresh draw 709231, validated pairs](surface-peak-fresh.csv) | 3/10 | 6/10 |

Both cameras went dark at 3.90 s. The worker ran at 120 Hz with 20 Hz control. Only first touch within 25.71° counts. The fresh draw originally had 12 pairs. Unreal logged first contacts 1.050 cm and 1.013 cm inside the surface for seeds 1065588195 and 1004747185 on the new arm. The existing 1 cm check rejected the panel. We reran both arms on the other ten seeds. Both exclusions were misses for the reference. All three previous hits were retained with median time change zero. The three extra hits took 1.02 to 3.18 s longer than the corresponding misses. Median successful time rose from 6.96 to 8.18 s. There were 11 decisions above 85 ms out of 1,656 with a peak of 193.46 ms. This small draw supports the new calibrated default but leaves four misses. Two were forecast as hits and two as misses.

The three shared development hits had a median time change of zero. The median over successful swims moved from 6.77 to 7.21 s. The new controller exceeded 85 ms on 12 of 1,954 decisions with a peak of 169.70 ms. The full development replay matched every motor command. Slower cube replays reproduced 2,144 commands from 16 swims at 0.6 s per turn and 580 commands from four swims at 0.7 s per turn.

Three development misses were already predicted by the final plan. Three others had predicted angles just inside the paint. On 526829847 and 838055378 the final forecasts were 25.29° and 25.63° but measured contacts were 30.59° and 30.58°. Both had about 5 mm of range error and only 0.03° of paint direction error. Check the sensitivity of first contact to range and physics substep timing before attributing those failures to rotation tracking.

Run from `python` with the calibrated weights and the FineSpin worker.

```powershell
$py = '..\.venv\Scripts\python.exe'
$valid = 723583513,588808369,1073184966,1183358550,1012038465,536617700,783160435,1158832416,545819715,1044143978
foreach ($seed in 217549,709231) {
    $subset = if ($seed -eq 709231) { @('--only-seeds') + $valid }
    foreach ($arm in 'surface_diagonal','surface_peak') {
        & $py -m autonomous.solid_trial "../Local/route-$seed-$arm" --seed $seed --balanced --periods 0.5 0.5 0.5 --shapes cube --variant $arm --blackout 78 1277 --fine-spin @subset
    }
    & $py -m autonomous.surface_report "../Local/route-$seed.csv" "../Local/route-$seed-surface_diagonal" "../Local/route-$seed-surface_peak"
}
```

### Range correction and final steering checkpoint

At this checkpoint the default was `surface_peak`. On two development misses, increasing the predicted depth by 4 mm moved first contact about 5° away from the paint center in a replay of the recorded commands. The experiments below test whether a more accurate range estimate can prevent such misses.

The calibration corpus contains 326 moving cube recordings with at least 60 usable stereo observations before the 3.90 s blackout. The offline fitting procedure initializes the silhouette solver from labels. In a live swim only estimated pose, stereo outlines and inertial history are available. Every recorded target began near 7 m. We dropped the absolute depth and forward distance features because they let the model infer that fixed start. The remaining 100 values summarize viewing direction, residuals, estimated rotation and stereo corrections. Generalization to different initial distances is unverified.

On 205 training and 48 validation recordings from slower spins, mean absolute range error was 3.44 mm with the fixed calibration, 1.69 mm with ridge regression (penalty 10), 1.97 mm with an ensemble of four 32-unit networks and 2.12 mm with four 128-unit networks. Each neural model used one hidden SiLU layer and 250 AdamW steps on CUDA. We refit the ridge model on all 253 slower examples and capped corrections at 8 mm. On the 73 reserved half-second recordings, mean absolute error fell from 3.72 to 1.54 mm. These are offline calibration results. We inspected this split while removing the fixed-start shortcut.

Use [the model inputs](range-inputs.npz) and [recording splits](range-splits.csv) to reproduce the comparison from the Python directory. The saved arrays reproduce every fitted weight exactly on the test machine. Use a new output path each time.

```powershell
python -m autonomous.range_model ../Local/range-refit.npz --dataset ../range-inputs.npz --compare cuda
```

`surface_range` applies the correction before route selection. On the first live panel, error fell from 3.47 to 1.43 mm but hits fell from [6/12 to 4/12](surface-range.csv). On the other panel hits fell from [6/10 to 5/10](surface-range-paired.csv). These figures use the corrected factory. An earlier run that failed to load the model was discarded.

`surface_polish` keeps the original route and adjusts only the remaining steering commands. It evaluates 96 variants over 24 generations against the corrected target, eight combined ±4 mm position offsets and two phase offsets of ±0.012 radians. The tail command stays fixed. The correction runs only for fast cube fits at tick 78 with at least 60 stereo observations.

On [draw 217549](surface-polish.csv), first-touch hits improved from 6/11 to 8/11. The original run failed the 1 cm surface check on seed 1149292737, with contact 1.151 cm inside the cube. We reran the other 11 and compared only those matching starts. On [draw 709231](surface-polish-paired.csv), hits improved from 6/10 to 8/10. All 12 shared hits were retained with a median time change of zero on each panel. Motor commands matched through the start of refinement and tail demands matched for all overlapping commands on all 21 pairs. The new approach exceeded 85 ms on 21 of 3,427 decisions with a maximum of 154.84 ms.

Both controllers use the half-second schedule, 120 Hz physics, 20 Hz control and blackout from tick 78. The two draws reuse the previous route comparison starts. The ten-start draw excludes the same two invalid contacts as before. These are development comparisons. Before changing the default, run new matched draws, check for lost hits, compare timing on shared hits, and verify the controller budget and command replay.

### Independent comparison of final steering

At this checkpoint the calibrated mixed-shape controller selected `surface_polish` with stereo and range weights installed. With only the stereo calibration it keeps `surface_peak`. The range correction requires a fast cube fit above 11.5 rad/s, dense stereo history with at least 60 usable observations, and a plan at tick 78. Its benefit at other blackout times is unknown. The neural visual controller, route choice and tail commands stay the same.

| Half-second cube draw | Route comparison | Final steering |
| --- | ---: | ---: |
| [217549, development](surface-polish.csv) | 6/11 | 8/11 |
| [709231, development](surface-polish-paired.csv) | 6/10 | 8/10 |
| [387153, fresh](surface-polish-new.csv) | 8/11 | 11/11 |

Each draw began with 12 starts. The fresh draw varied the initial phase, tilt, sign of spin and horizontal or vertical motion. Both eyes were blank from 3.90 s until the end. The worker rejected the first panels on seed 1103096358 because the recorded first touch was 1.21 cm inside the cube for the previous controller and 1.15 cm for the new one. The tolerance stayed at 1 cm. Both arms were rerun on the remaining 11 identical starts. The fresh result is 11 confirmed hits out of 12 scheduled, with one unscored. Across the three draws there were 27 hits, five misses and four invalid starts. The development draws influenced the design and should be reported separately from the fresh draw.

The revised controller kept every previous hit, with zero median paired change in time for the eight fresh shared hits. Median time over successful swims increased from 7.35 to 7.83 seconds when including the three recovered targets. We verified the matched commands before refinement and overlapping thrust commands on all 32 pairs with `steering_study.check_pair`.

The simulation waits for each decision. On the fresh reruns the new controller exceeded 85 ms on 263 of 1,841 decisions (14.3%) versus 199 of 1,838 (10.8%). The worst decision took 373 ms. Other CPU work overlapped parts of these runs, so they do not isolate the cost of the new search. The calibrated default is for lockstep trials. Timing under a hard deadline remains unverified.

Exact replays reproduced all 3,427 commands on the two development panels. Replaying slower cube recordings with the new controller also reproduced the original 2,144 commands across 16 starts at 0.6 seconds per turn and 580 commands across four starts at 0.7 seconds per turn. These are regression checks on existing recordings.

#### Alternative steering models

The [offline steering study](steering-study.csv) starts all seven searches with the same motor sequence, sensor-derived track and inertial state. For scoring only, a sinusoid fitted to measured target positions supplies the post-blackout center. Each search runs 24 generations of 96 candidates. The standard search targets 24.8° and each alternative targets 24.1°, so these comparisons include both the model and its scoring rule. The physical threshold stays at 180/7 degrees.

| Search | Change to the standard steering model | Simulated hits |
| --- | --- | ---: |
| polish | Two steering vectors and ±4 mm spatial offsets | 17/21 |
| tight | Reduce offsets to ±2.5 mm | 14/21 |
| tail | Optimize thrust as well as steering | 16/21 |
| curve | Add a third steering vector during the transition | 16/21 |
| turn | Start 1.10 s before contact when feasible | 16/21 |
| robust | Use ±5 mm and equal weights for all scenarios | 13/21 |
| fine | Smaller steering changes with faster decay | 15/21 |

The standard model had 16 actual hits. A forecast close to the limit can change by several degrees if contact slips by one physics step. These model comparisons do not establish a live improvement for any of the six alternatives.

From the Python directory, use new output directories for the paired rerun. The study command uses the two original development recordings and checks the full motor history before comparing steering models.

```powershell
$py = '..\.venv\Scripts\python.exe'
$valid = 729509624,717872640,1191346959,1196438462,1207283432,740748200,688579855,1178507069,667554308,1065713906,798302155
foreach ($arm in 'surface_peak','surface_polish') {
    & $py -m autonomous.solid_trial "../Local/final-$arm" --seed 387153 --balanced --periods 0.5 0.5 0.5 --shapes cube --variant $arm --blackout 78 1277 --fine-spin --only-seeds @valid
}
& $py -m autonomous.surface_report ../Local/final.csv ../Local/final-surface_peak ../Local/final-surface_polish
& $py -m autonomous.steering_study ../Local/steering.csv ../Local/clean56-217549-surface_polish ../Local/polish56-709231-surface_polish
```

### Reusing the approach during final steering

The steering search compares 96 possible endings to the same swim. Each has the
same motor commands up to the first steering change. The native simulator now
runs that shared part once and saves the pose, velocity, angular velocity,
motor state, displacement and flow origin. It checks for contact throughout
the shared part under every perturbed target forecast. If any forecast touches
early, the search runs the complete trajectories so a later touch cannot
replace the first. Older kernels also run complete trajectories.

On [21 development swims](steering-cache.csv), all 282 steering updates had
identical motor sequences and forecast records. Summing the mean time per
swim over two runs in alternating order gave 8.644 s with the previous kernel
and 4.419 s with checkpoints, a 48.9% reduction in steering computation.
This measures the final search alone. It does not measure the swim time or
the cost of vision and initial planning. The CSV counts resume calls across
both runs and reports the 95th percentile across individual updates.

From the Python directory, after rebuilding the hull kernel, run

```powershell
& $py -m autonomous.steering_study ../Local/cache.csv ../Local/clean56-217549-surface_polish ../Local/polish56-709231-surface_polish --cache
```

This disables checkpoints for the comparison run. To compare against a saved
pre-change build as in the table, append `--previous-kernel ../Local/pre58_hull.dll`.

### Eight exposures per turn

At this checkpoint the calibrated default was `surface_burst`. It extends the cube tracker
and planning ceiling to 17 rad/s. Starting at 13.5 rad/s the tracker requires
at least three passes spanning 0.65 s, consistent motion between adjacent
exposures and a small fit residual. A regular series of single sightings
cannot establish direction. The controller receives neither the true spin
nor the target label.

At 0.4 s per turn the paint moves 45° between exposures. Both eyes went dark
at 3.9 s and stayed dark. All four [previous approaches](surface-burst.csv)
timed out at 67.75 s. The revised controller reached the same cubes at
6.45–7.55 s and hit the paint twice. It hit once on [four new starts](surface-burst-new.csv).
The resulting 3/8 is insufficient for reliable interception. The first touch
angles ranged from 25.30° to 30.74° against a 25.71° limit. The forecast
paint direction at the last measured exposure was within 0.92° in all eight
cases. The planner already predicted all five misses. Trying the opposite
translation peak with short and long steering on the original two misses
still predicted contacts outside the paint.

The new tracker reproduced all commands on the earlier 11 successful
half-second swims and [seven more recordings](surface-burst-regression.csv)
at 0.5 and 0.6 s per turn, 2,793 decisions in total. These are replays,
not additional independent hits. The 0.5 s panel was rerun without seed
855413461 after its local contact radius measured 41.38 cm against the
42.5 ± 1 cm geometry check. Unreal waits for decisions. Across the eight
fastest swims 133 of 1,263 decisions exceeded 85 ms.

```powershell
$schedule = @('--balanced','--periods','0.4','0.5','0.6','--shapes','cube','--blackout','78','1277','--fine-spin')
foreach ($arm in 'surface_polish','surface_burst') {
  & $py -m autonomous.solid_trial "../Local/fast-$arm" @schedule --seed 671498 --period-filter 0.4 --variant $arm
}
& $py -m autonomous.solid_trial ../Local/fast-new @schedule --seed 831903 --period-filter 0.4 --variant surface_burst
& $py -m autonomous.surface_report ../Local/fast.csv ../Local/fast-surface_polish ../Local/fast-surface_burst
& $py -m autonomous.surface_report ../Local/fast-new.csv ../Local/fast-new
& $py -m autonomous.solid_trial ../Local/half @schedule --seed 671498 --period-filter 0.5 --variant surface_polish --only-seeds 1175633445 761872810 956313682
& $py -m autonomous.solid_trial ../Local/six @schedule --seed 671498 --period-filter 0.6 --variant surface_polish
foreach ($panel in '../Local/half','../Local/six','../Local/valid57-387153-surface_polish') {
  & $py -m autonomous.interception $panel --arm surface_burst --recorded-arm surface_polish --shapes cube
}
```

### Turning across a fast cube

At 0.4 seconds per turn, a cube can strike the side of the fish before
its nose reaches the paint. We compared three ways to revise the approach
on the [eight earlier recordings](clearance-study.csv). The study replays
every motor command to recover each final plan and scores alternatives
against an independent fit to the recorded target motion. The measured
track is used only for scoring.

* A damped least squares solver adjusts four groups of steering commands.
  It tries ten nearby impact times, pulling the leading hull vertex toward
  the paint while penalizing overlap in the preceding 23 physics steps.
  The full hull simulation then ranks the proposals under eight position
  shifts of ±3 mm. Tail thrust stays fixed.
* The early comparison allows changes from command 42 of the planned route.
  It can revise already executed actions, so it only measures sensitivity.
  The late version preserves every issued command. The guarded version
  also checks ±0.015 rad of phase error and penalizes the worst outcome.
* All three scored 3/8 on the recorded motion. On start 679940658 the early
  adjustment forecast 23.93° but scored 42.37°. A small timing change let
  an earlier corner interrupt the approach. None of these adjustments ships
  in the controller.

We then [screened 36 routes per predicted miss](crossing-grid.csv) at peak
translation. The choices included three steering durations, timing offsets
of −20, 0 and +20 ms, two directions and two ways to apply the range
correction. The screen uses 25 revisions and no final steering search.
Its forecasts are not Unreal outcomes.

The diagonal candidate (`surface_slant`) uses a 1.85 s final turn. When
the estimated cube spin reaches 13.5 rad/s and the spin tangent is more
than 60° from the dominant line of travel, it combines steering against
translation with steering along the transverse component of paint motion.
The candidate applies the range correction during both route search and
steering, once per forecast. A zero projection keeps the original planner.
This compares a complete approach against the previous controller. It
does not isolate the contribution of the direction change.

At this checkpoint the calibrated default was `surface_slant`. We prioritized first
contact on paint over a faster miss. On [14 matched Unreal starts](surface-slant.csv)
at 0.4 s per turn, both controllers had stereo through 3.85 s and no
further images from 3.90 s. The five changed swims had identical pre-blackout
images and commands. The other nine command sequences matched throughout.

| Starts | Earlier tracker | Diagonal controller | Changed swims |
| --- | ---: | ---: | ---: |
| Eight development starts | 3/8 | 5/8 | 3 |
| Four new balanced starts | 0/4 | 0/4 | 0 |
| Two new transverse starts selected by geometry | 0/2 | 0/2 | 2 |

The −67° crossing gained a hit at 8.925 s, 2.333 s after the earlier miss.
The +22° crossing gained a hit at 9.233 s, 0.017 s sooner. All three shared
hits kept their original times. The two new transverse starts still missed
at 28.20° and 28.75° and took 1.55 and 3.625 s longer. These results do
not establish a gain on unseen starts. The new controller also reproduced
all 2,793 commands on 18 earlier successful 0.5 and 0.6 s swims.

Unreal used lockstep. Decisions over 85 ms rose from 216/2,077 to 375/2,228
under concurrent test workloads. The worst new decision took 517 ms. This
comparison is not an isolated latency benchmark.

To reproduce the comparison, run these commands from the Python directory
with a rebuilt hull kernel and the calibration weights installed.

```powershell
$pairs = @()
foreach ($seed in 671498,831903,526091,302814) {
  $selection = @()
  if ($seed -eq 302814) { $selection = @('--only-seeds','661763673','1082637598') }
  foreach ($arm in 'surface_burst','surface_slant') {
    $panel = "../Local/cube-$seed-$arm"
    & $py -m autonomous.solid_trial $panel --seed $seed --balanced --periods 0.4 --shapes cube --blackout 78 1277 --fine-spin --variant $arm @selection
    if ($LASTEXITCODE) { throw "Invalid panel $panel" }
    $pairs += $panel
  }
}
& $py -m autonomous.surface_report ../Local/slant.csv @pairs
& $py -m autonomous.clearance_study ../Local/clearance.csv $pairs[0] $pairs[2]
& $py -m autonomous.clearance_study ../Local/routes.csv $pairs[0] $pairs[2] --screen
```

### Choosing an entry before the first command

At 0.4 s per turn a low predicted contact angle can conceal an earlier
corner strike. To test whether the limiting factor was ranking or route
generation, we ran [12 complete alternatives per start](entry-grid.csv)
on the 14 cube starts from the diagonal study. This is an offline analysis.
The 12 routes do not include every existing route. For example, the fish
hit start 1025370232 in Unreal, yet none of these alternatives scored a hit.

Each route used the corrected range, the velocity peak of the fitted
translation, 38 allowed revisions and the usual final steering refinement
when eligible. The grid combines 0.55 or 1.85 seconds of steering, a timing
offset of −20, 0 or +20 ms, and straight or diagonal aim. The option index
is zero based in that order, with direction changing fastest. We scored
first contact using a sinusoid fitted to recorded positions and the measured
spin. That fit is reserved for scoring. It can differ from an Unreal rerun.

| Offline selection | Starts with a hit out of 14 |
| --- | ---: |
| Smallest predicted angle | 5 |
| Lowest planner cost | 7 |
| Logistic regression | 7 |
| Neural network with 16 tanh units | 7 |
| Any successful route in the grid | 7 |

The learned rankers predict the probability of a first touch on paint
using angle, cost, predicted time, steering duration, timing offset and
direction choice. Each [held-out prediction](entry-ranking.csv) excludes
all 12 alternatives for that start from training. The network agreed with
the cost rule on 13 starts and also missed the remaining one. CPU and
RTX 3070 training selected identical options. Neither ranker is deployed.
They require all 12 completed routes, which would delay the first command.

The online selector (`surface_entry`) leaves the transverse diagonal
approach unchanged. For other calibrated cube approaches at or above
13.5 rad/s, it tests one alternative in parallel with the first plan.
It uses a short diagonal window within 30° of the translation line and
a longer straight window otherwise. Above a 0.7071 absolute projection
it aims 20 ms earlier. The alternative must predict a touch inside 45°
and improve cost plus 0.08 times estimated seconds by more than 0.04.
For two long windows the calibrated alternative may instead trail by
less than 0.04. These thresholds were selected on development data.
The winner continues from the first command. No commands from the other
route are spliced into it.

The previous calibrated trial default was `surface_entry`. On [16 paired Unreal
starts](surface-entry.csv) at 0.4 seconds per turn, the selector changed
five approaches. The camera inputs and motor commands matched before
blackout at 3.90 s in those pairs. The other eleven command sequences
matched throughout. All seven shared hits were preserved with zero median
time change.

| Draws | Previous default | Entry selector |
| --- | ---: | ---: |
| Three balanced development draws | 5/12 | 8/12 |
| Fresh balanced draw 954031 | 2/4 | 2/4 |

The 37° and 18° recoveries took 0.775 and 0.283 seconds less than the
previous misses. The −35° recovery took 0.008 seconds longer. On the fresh
draw one missed angle worsened from 27.89° to 30.95°. The result shows an
improvement on known starts. It does not establish an improvement on new
starts. Lockstep decisions over 85 ms were 219/2,497 with the new selector
and 429/2,519 previously. The workloads differed between runs, so these
counts cannot establish a speedup.

Two additional transverse starts from the ranking study were checked by
exact replay and remained misses. They are outside the 16 live pairs.
The new controller also reproduced every command on the earlier 18
successful swims at 0.5 and 0.6 s per turn.

From the Python directory, use the four baseline panels in the preceding
example to regenerate the offline data. Omit `--panels` to train and score
directly from the published grid.

```powershell
& $py -m autonomous.entry_study ../Local/grid.csv ../Local/ranking.csv --panels $pairs[0] $pairs[2] $pairs[4] $pairs[6]
& $py -m autonomous.entry_study ../entry-grid.csv ../Local/check-ranking.csv
$matched = @()
foreach ($seed in 526091,831903,671498,954031) {
  foreach ($arm in 'surface_slant','surface_entry') {
    $panel = "../Local/choice-$seed-$arm"
    & $py -m autonomous.solid_trial $panel --seed $seed --balanced --periods 0.4 --shapes cube --blackout 78 1277 --fine-spin --variant $arm
    if ($LASTEXITCODE) { throw "Invalid panel $panel" }
    $matched += $panel
  }
}
& $py -m autonomous.surface_report ../Local/choice.csv @matched
```

### Recovering a missed crossing with inverse dynamics

The calibrated solid-trial default, `surface_inverse`, retains the entry
selector. When a vertically moving cube spins at least 13.5 rad/s, it
also evaluates a late crossing if the absolute projection of the spin
tangent onto the translation direction exceeds 0.7071. The crossing must
be at least five seconds away. The planner uses the fitted outline and
the fish's motion at blackout. No simulator poses enter its decisions.

The [solver](python/autonomous/inverse_entry.py) buffers the first 15
plans using the same frozen observation. It sends the original commands
in order. If the 15th plan predicts an error above 30°, it fits a brake duration
and four sets of four fin demands. All six candidate approaches preserve
the first 14 commands. The first 15 optimization steps match an arrival
point and velocity. The next 35 penalize paint error and contact with a
corner during the preceding 23 physics steps. The planner then checks
first contact over the whole trajectory, including the earlier commands,
at the estimated position and eight offsets of ±3 mm per axis.

A switch at 4.60 s requires an estimated angle below 25.3° and mean loss
below 1. The remaining steering search checks additional displacements
along individual axes and phase errors. A final correction of at most
0.01 per fin aims for 12 mm of predicted overlap on the contact step.
It must preserve the first contact step and predict an angle below 25°.
This is a planning margin. Unreal still determines first touch and the
same surface and paint checks apply to both controllers.

During development, three earlier attempts on start 632482987 produced
a contact outside the allowed surface band. All three panels were
rejected. The comparison uses a full rerun after the steering correction.
The four starts in draw 954031 were held out for the entry study and
are now part of the development set.

The initial rule tried to replace every forecast outside the 25.71°
paint limit when the geometry and loss checks passed. On draw 103322
that changed two approaches. One still hit and the other missed at
25.84° instead of hitting at 25.23°. Both original plans had forecast
angles under 30° at the decision point. That draw informed the new
cutoff. With it, replay matched all 740 baseline commands over the four
starts, and a fresh live rerun confirmed all three hits. The comparison
includes only the guarded rerun for this draw.

Before fitting motor commands, we tested [186 more approach plans](inverse-alternatives.csv)
on eight difficult starts, including two additional stress cases.
The 90 `turns` plans aimed one turn earlier or later, varying final
steering duration and direction. The 96 `bisect` plans sampled contact
points across both face axes and varied landing time by up to 25 ms.
Each family predicted one hit. Neither produced a hit when the same
motor plans were simulated against the recorded target path. The best
errors were 26.39° and 26.13° respectively. These are model replays,
separate from the Unreal trials.

On the first four balanced draws at 0.4 s per turn, hits rose from
10/16 to 13/16. The three recovered starts are listed below. Time is
measured from reset to first contact in simulation. The previous times
are times to a miss.

| Tilt | Previous error | New error | Previous time | New time |
| ---: | ---: | ---: | ---: | ---: |
| −73° | 30.65° | 25.21° | 6.63 s | 9.93 s |
| 49° | 30.63° | 25.51° | 7.55 s | 10.49 s |
| 67° | 28.31° | 24.75° | 9.64 s | 9.71 s |

The controller also reproduced the earlier 18 successful swims at
0.5 and 0.6 s per turn in sensor replay (2,793 matching commands).

The full [paired results](surface-inverse.csv) include five development
draws, one untouched draw (103323) and a separate diagnostic draw
(103329). The latter was selected for motion along the spin tangent.
The earlier controller produced an invalid first contact on 977765275
(41.31 cm, outside 41.5–43.5 cm). The experimental controller also
produced an invalid contact on 986932745 (41.26 cm). Both panels were
rejected. That additional failure on horizontal motion prompted a
restriction to vertical motion inferred from the fitted track. We reran
both controllers on the three starts with valid baseline geometry.
This draw is no longer independent evidence of generalization.

| Matched Unreal starts | Entry choice | Inverse approach |
| --- | ---: | ---: |
| Five development draws | 13/20 | 16/20 |
| Untouched draw 103323 | 1/4 | 1/4 |
| Diagnostic rerun 103329 | 0/3 | 0/3 |
| All valid pairs | 14/27 | 17/27 |

All 14 previous hits kept the same interception time. The three new hits
increased median time across successful swims from 8.429 to 8.925 s.
On those three starts the camera frames before blackout and first 92
commands matched. All other pairs matched for the entire swim. No
gain has yet been demonstrated on independent starts.

Unreal waited for decisions. The recorded inverse runs exceeded 85 ms
on 708 of 4,575 decisions, with a peak of 722 ms. Entry choice exceeded
85 ms on 567 of 4,448 decisions. Workloads varied and the panels were
collected during development. Replay checks command equality only.

Run this comparison from the Python directory with the calibrated
weights, native hull library and 120 Hz worker installed.

```powershell
$panels = @()
foreach ($seed in 526091,831903,671498,954031,103322,103323,103329) {
  $selection = @()
  if ($seed -eq 103329) { $selection = @('--only-seeds',986932745,1181313740,962460391) }
  foreach ($arm in 'surface_entry','surface_inverse') {
    $panel = "../Local/inverse-$seed-$arm"
    & $py -m autonomous.solid_trial $panel --seed $seed --balanced --periods 0.4 --shapes cube --blackout 78 1277 --fine-spin --variant $arm @selection
    if ($LASTEXITCODE) { throw "Invalid panel $panel" }
    $panels += $panel
  }
}
& $py -m autonomous.surface_report ../Local/inverse.csv @panels
```

### Reproducing the face experiments

For the ring reader use the surface crop cache from [the surface training steps](python/autonomous/EXPERIMENTS.md). The training command refuses to overwrite an existing checkpoint. These commands run from the python directory after the facet installation below.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.polar_reader ../Local/new-surface-crops.pt runs/polar-1/reader.pt
& $py -m autonomous.solid_trial ../Local/ring-match --torus-only --variant polar --seed 178347 --periods 1.3 1.9 2.7 3.8 5.6 7.2 9 11 14 17 21 25.4
& $py -m autonomous.solid_trial ../Local/ring-fresh --torus-only --variant polar --seed 881337 --periods 1.4 1.7 2.5 3.1 4.2 6.1 8.2 10.1 13.2 16.4 20.4 24.3
& $py -m autonomous.interception ../Local/ring-fresh --arm polar
foreach ($arm in 'trim','anchored') {
    & $py -m autonomous.solid_trial ../Local/balanced-$arm --balanced --seed 517498 --periods 1.5 2.5 --shapes cube cylinder --variant $arm
    & $py -m autonomous.interception ../Local/balanced-$arm --arm $arm
}
& $py -m autonomous.facet_report ../Local/new-balanced.csv ../Local/balanced-trim ../Local/balanced-anchored --contacts-only
& $py -m autonomous.solid_trial ../Local/slow-face --seed 852391 --periods 1.3 1.6 2.0 2.8 3.7 6.3 12.2 25.5 --period-filter 25.5 --shapes octahedron --variant sustained
& $py -m autonomous.solid_trial ../Local/guided-mixed --seed 716257 --periods 1.7 2.6 8.5 22.7 --shapes torus spiky cube octahedron cylinder --variant guided
foreach ($arm in 'continuous','trim') {
    & $py -m autonomous.solid_trial ../Local/cylinder-$arm --seed 471635 --periods 1.6 2.2 2.3 1.9 2.6 2.5 3.1 2.9 --shapes cylinder --variant $arm
}
& $py -m autonomous.solid_trial ../Local/slow-check --variant continuous --seed 657234 --periods 2.2 5.1 9.6 20.7 --period-filter 20.7 --shapes octahedron cube
foreach ($arm in 'terminal','repeat_arc') {
    & $py -m autonomous.solid_trial ../Local/finish-$arm --variant $arm --seed 390517 --periods 2.4 5.7 10.3 --shapes spiky cube octahedron cylinder
}
foreach ($arm in 'selective','spikes') {
    & $py -m autonomous.solid_trial ../Local/five-$arm --variant $arm --seed 657234 --periods 2.2 5.1 9.6 20.7 --shapes torus spiky cube octahedron cylinder
    & $py -m autonomous.interception ../Local/five-$arm --arm $arm
}
```

Use the existing calibrated Colony models and Unreal worker. Run from python. Local recordings and trained checkpoints are excluded from Git. Use fresh output directories and filenames. The shape trial loads runs/facets-2/reader.pt when installed and otherwise uses the earlier ring and cap controller. Supplying an explicit reader with `--facets` selects cubes, octahedrons and cylinders unless you specify `--shapes`. To install the second reader for the mixed commands, place the output of the second fit at runs/facets-2/reader.pt.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.solid_trial ../Local/base-new --baseline --seed 897521
& $py -m autonomous.solid_trial ../Local/dev-new --baseline --seed 622817 --periods 6
& $py -m autonomous.train_facets ../Local/base-new ../Local/base-new.pt
& $py -m autonomous.train_facets ../Local/dev-new ../Local/dev-new.pt
& $py -m autonomous.fit_facets ../Local/base-new.pt ../Local/dev-new.pt ../Local/first-new.pt
foreach ($arm in 'facets','stereo','fused') {
    & $py -m autonomous.solid_trial ../Local/$arm-new --seed 475129 --facets ../Local/first-new.pt --variant $arm
    & $py -m autonomous.interception ../Local/$arm-new --arm $arm --facets ../Local/first-new.pt
}
& $py -m autonomous.facet_report ../Local/compare-new.csv ../Local/facets-new ../Local/stereo-new ../Local/fused-new
& $py -m autonomous.train_facets ../Local/facets-new ../Local/add-one.pt
& $py -m autonomous.train_facets ../Local/stereo-new ../Local/add-two.pt
& $py -m autonomous.fit_facets ../Local/base-new.pt ../Local/dev-new.pt ../Local/second-new.pt --extra ../Local/add-one.pt ../Local/add-two.pt --balance --steps 6000
& $py -m autonomous.solid_trial ../Local/fresh-new --seed 187453 --facets ../Local/second-new.pt --variant corner --periods 2.3 1.8 5.3 9.6 14.8 23.8
& $py -m autonomous.interception ../Local/fresh-new --arm corner --facets ../Local/second-new.pt
& $py -m autonomous.solid_trial ../Local/followup-new --seed 437893 --facets ../Local/second-new.pt --variant corner --periods 1.5 2.6 4.8 18.7
& $py -m autonomous.solid_trial ../Local/mixed-new-shapes --seed 213655 --variant corner --periods 2.1 3.6 8.7 21.2
& $py -m autonomous.solid_trial ../Local/mixed-new-spikes --seed 681302 --variant spikes --periods 1.9 4.4 11.7 24.3
& $py -m autonomous.interception ../Local/mixed-new-spikes --arm spikes
& $py -m autonomous.solid_trial ../Local/repeated-new --seed 681302 --variant confirm --periods 1.9 4.4 11.7 24.3 --period-filter 4.4 11.7 --shapes spiky cube octahedron cylinder
& $py -m autonomous.solid_trial ../Local/confirm-new --seed 390517 --variant confirm --periods 2.4 5.7 10.3 --shapes spiky cube octahedron cylinder
& $py -m autonomous.solid_trial ../Local/control-new --seed 390517 --variant spikes --periods 2.4 5.7 10.3 --shapes spiky cube octahedron cylinder
& $py -m autonomous.facet_report ../Local/confirm-results.csv ../Local/control-new ../Local/confirm-new
```

## How the score works

A swim ends on the first physical contact or at the deadline. The [time scorer](python/autonomous/intercept_time.py) measures from the first exposure to the physics substep of contact in simulated seconds. It reports hits by elapsed time, average successful time and mean time with each failure charged the full deadline. Lower is better on the last measure. A fast off-mark contact never earns time credit. Common-hit speedups compare only swims where both controllers hit and are reported alongside lost hits.

All arms share the same deadline within a panel. Compare time scores only within the same panel and budget. The original 335 decisions (16.75 seconds) remain unchanged. The [extended panel](Local/slow-long-1.json) uses a common 1,355 decisions (67.75 seconds), enough for two turns at the worker's maximum 25.5 s period plus the original approach allowance. The fish receives remaining time, never the true period, direction, path or tilt.

## Live comparisons

- [Fresh 10.5–12 s periods](Local/slow-confirm-1/times.json), 32 fixed and moving trials. Adaptive scored 18 hits and 14.232 s mean with failures charged at deadline. Windows scored 21 and 13.544 s. Shallow counter-rotation scored 18 and 14.280 s. On the subset of six moving, activated shared hits, the shallow approach saved 0.50 s. See [slow results](SLOW_ROTATION_RESULTS.md) for the moving breakdown and timeouts.
- [Stress at 13–15 s](Local/slow-stress-1/times.json), eight moving trials. Adaptive 4 hits and 14.242 s, windows 5 and 13.283 s, shallow 5 and 13.906 s. These are small paired screens.
- [Extended budget](Local/long-probe-1/times.csv), one moving case each at 12, 13, 14, 15, 18, 20, 23 and 25.5 seconds per turn. Adaptive 5/8 and 33.721 s, windows 5/8 and 33.527 s. A successful adaptive touch took 18.08 s. On the 23 s case neither controller acquired paint before first touch. A single case at each period cannot characterize reliability.
- [Motion and pacing ablation](Local/slow-models-1/times.json), eight slow development families. Adaptive 6 hits and 12.946 s, harmonic center tracking with windows 6 and 13.871 s, rendezvous pacing 6 and 13.410 s, their combination 5 and 13.983 s. These cases overlap earlier development runs and do not count as new confirmation.

## Model structures

The [frequency bank](python/autonomous/intercept_models.py) fits a shared crossing period to both transverse coordinates, with regularization for inertial drift. It blends from the learned forecast after an initial history and falls back when residuals are large. The [same-frame comparison](Local/slow-control-1/motion_models.csv) reports 3 s forecast error of 6.4 cm for the learned model and 1.9 cm for the bank on recent observations. One-second error with an outline gap above one second went from 21.7 to 3.5 cm over just 17 overlapping frames. The live results above show the limits of forecasting alone.

The [signed plane fit](python/autonomous/arc_bank.py) estimates an axis from the measured normals, then robustly regresses phase across glimpses and whole turns. On [eight fast development swims](Local/outer-fast-2/planes.csv), final mean direction error fell from 10.15° to 2.22°. In [slow development](Local/slow-control-1/planes.csv), mean error over estimates aged at least four seconds went from 5.45° to 6.73° with different coverage.

The [joint planner](python/autonomous/arrival_planner.py) evaluates a set of candidate arrival times using estimated nose offset, angular alignment, motor lag and remaining thrust authority. [Transverse steering](python/autonomous/mark_pursuit.py) tests small lead offsets toward the predicted patch. [Synchronized arrival](python/autonomous/sync_drive.py) selects a revolution, updates its date from the fitted arc and corrects requested speed with measured progress. A separate holding controller cancels residual forward drift when waiting.

## Scope of synthetic tests

The [CPU proxy](python/autonomous/approach_proxy.py) supplies noisy optical measurements and simplified hull dynamics to the same high-level controllers. It omits rendered eyes, the World encoder, the student speed proposal and the low-level motor controller. It uses a point nose and ends a large overshoot as a simulated failure. It is intended for development ranking. Its scores cannot be pooled with Unreal first touches.

The [first](Local/slow-proxy-1.csv), [second](Local/slow-proxy-sync-1.csv) and [third](Local/slow-proxy-anchor-1.csv) sets of controllers use the same 72 synthetic cases. Each period has eight cases with different phase, tilt and lateral motion. A late revision to cancel residual speed compensation during a hold improved the score from 60 to 67. Adding transverse steering on top of that produced the same hit count. These are development cases.

| Controller | Hits / 72 | Mean seconds with failures charged at 67.75 s |
|---|---:|---:|
| adaptive | 44 | 32.590 |
| windows | 48 | 29.244 |
| harmonic | 47 | 30.198 |
| joint | 58 | 22.709 |
| edge | 52 | 26.126 |
| buffer | 57 | 22.122 |
| plane | 45 | 31.923 |
| precision | 61 | 20.204 |
| sync | 60 | 21.168 |
| sprint | 58 | 21.768 |
| anchor | 67 | 15.695 |
| vector | 67 | 15.693 |

## Waiting for a measurable arc

On a [second synthetic screen](Local/slow-proxy-fresh-1.csv) with randomized phase, anchor hit 132/144 and precision hit 124/144. Both used a 65.75 s deadline. Charging misses the full deadline gave mean costs of 16.75 s and 19.44 s respectively. Some approaches began with only a glimpse of the departing mark.

The [commit controller](python/autonomous/hold_control.py) holds near the sphere while the rotation estimate remains uncertain and time permits another observation. It points toward the estimated center during the hold. The axial variant adds a bounded speed correction during fast turns when forward swimming speed exceeds measured closing speed. Both are opt-in experiments. The CPU screen omits the full visual and motor stack.

## Steering through the last three seconds

[Bearing](python/autonomous/lead_control.py) points toward the forecast center at the planned time of contact, subtracting the predicted lateral drift of the swimmer. Hybrid blends that command equally with learned steering. Both fade the correction in the last 350 ms. The [phase guard](python/autonomous/phase_guard.py) also defers the approach if a short glimpse leaves more than 0.25 radians of predicted phase uncertainty and the remaining budget allows another turn.

On 64 synthetic slow approaches at 11.5, 14.5, 18.5 and 24.5 seconds per turn, axial hit 55. Bearing and hybrid each hit 64. Their mean costs with misses charged the deadline were 24.26, 17.49 and 17.48 seconds respectively.

| CPU screen, seed 394192 | 1.32–9.8 s | 12.2–25.5 s | Slow mean cost, s |
|---|---:|---:|---:|
| Axial | 137/144 | 84/96 | 25.64 |
| Bearing | 144/144 | 95/96 | 19.69 |
| Hybrid | 144/144 | 95/96 | 19.25 |
| Guard, 1.8 m | untested | 96/96 | 19.24 |
| Coast, 1.1 m | untested | 95/96 | 19.44 |

These are development comparisons. The [steering results](Local/slow-proxy-lead-full-1.csv) informed the [guard comparison](Local/slow-proxy-guard-1.csv). A partial axial screen was resumed at period index 6 with the original seed, period list and deadline. Combine [part one](Local/slow-proxy-holdout-1.csv) with [part two](Local/slow-proxy-holdout-tail-1.csv). The earlier seed 778243 comparison resumed at index 8. Only whole period blocks were reused.

## Randomized CPU follow-up

Guard hit [335 of 336](Local/slow-proxy-guard-fresh-1.csv) on seed 921471, with one horizontal timeout at 20.2 s per turn. The screen spanned 1.21–27.2 s per turn. On 24 identical fast cases, Linux and Windows agreed on all outcomes and differed by less than 4 ns in simulated contact time.

The next screens ran on mini using the same saved weights and single-threaded CPU workers. All methods in a column saw identical starting phases, periods, tilts, directions, paths and deadlines. Times count failures at the deadline. The 512-case screen used 16 periods from 1.2 to 25.5 s, seed 315729 and a 67.75 s deadline. The 576-case screen used 12 periods from 7.25 to 27 s, seed 413791 and a 70.75 s deadline.

| Controller | 512 cases, hits and mean cost | 576 slow cases, hits and mean cost |
|---|---:|---:|
| Anchor | [464, 17.256 s](Local/rotation_v2/panel-anchor.csv) | — |
| Guard | [511, 12.603 s](Local/rotation_v2/panel-guard.csv) | [571, 17.079 s](Local/rotation_v2/slow-guard.csv) |
| Reserve | [511, 12.575 s](Local/rotation_v2/panel-reserve.csv) | [571, 17.080 s](Local/rotation_v2/slow-reserve.csv) |
| Repeat | [511, 13.303 s](Local/rotation_v2/panel-repeat.csv) | — |
| Finish | — | [573, 16.842 s](Local/rotation_v2/slow-finish.csv) |
| Stride | — | [574, 16.725 s](Local/rotation_v2/slow-stride.csv) |
| Centered | — | [570, 17.130 s](Local/rotation_v2/slow-centered.csv) |

Reserve keeps room for the final approach after a skipped revolution. Repeat seeks another arc at intermediate speeds. Finish and stride set minimum speed requests of 0.65 and 0.88 m/s just before a slow contact. Centered adds a phase condition to finish. Each minimum speed variant fixed the original diagonal miss in the 25.5 s development block but lost a different horizontal case. The large synthetic scores warrant testing in Unreal. They do not establish performance with real image extraction or fin actuation.

## Unreal diagnostics

The [first full mixed run](Local/mixed-axial-1/times.csv) scored 13/24 adaptive, 21/24 anchor and 19/24 axial. Mean time with failures charged 67.75 s was 36.63, 19.95 and 24.82 seconds. The trial rejected the source lock after shared pursuit and paint files changed. Treat these recordings as diagnostic only. The interrupted slow-sync-1 run is excluded.

The [second mixed run](Local/mixed-lead-1/times.csv) scored 13/24 adaptive, 22/24 bearing and 21/24 hybrid. Mean costs were 36.73, 18.92 and 21.12 seconds. Both steering variants missed at 5 and 6 seconds per turn. This run also failed the source lock. Command replay separately matched every recorded decision on both diagnostic panels. Subsequent trials used separate copies of the Python controller package in Local to isolate them from concurrent edits.

## Reproducing the experiments

Use the project virtual environment in `python`. Reuse locked manifests with their recorded hashes and fresh output directories. The shared budget is part of the schedule, scoring and replay. A new `--endurance` schedule uses eight periods. A new `--mixed --n 24` schedule covers 24 periods, one of each movement path per four-speed block with `--paths rotating`.

```powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.approach_proxy ../Local/proxy-new.csv --arms adaptive windows harmonic joint edge buffer plane precision
& $py -m autonomous.approach_proxy ../Local/sync-new.csv --arms sync sprint anchor vector
& $py -m autonomous.approach_proxy ../Local/fresh-new.csv --randomize --seed 778243 --n 16 --arms anchor precision --periods 1.25 1.7 2.4 4.3 7.5 11.5 14.5 18.5 24.5
& $py -m autonomous.approach_proxy ../Local/commit-new.csv --randomize --seed 778243 --n 16 --arms commit axial --periods 1.25 1.7 2.4 4.3 7.5 11.5 14.5 18.5 24.5
& $py -m autonomous.approach_proxy ../Local/holdout-new.csv --randomize --seed 394192 --n 24 --arms axial --periods 1.32 1.59 1.92 3.8 6.1 9.8 12.2 15.6 19.9 25.5
& $py -m autonomous.approach_proxy ../Local/lead-new.csv --randomize --seed 394192 --n 24 --arms bearing hybrid --periods 1.32 1.59 1.92 3.8 6.1 9.8 12.2 15.6 19.9 25.5
& $py -m autonomous.approach_proxy ../Local/guard-new.csv --randomize --seed 394192 --n 24 --arms guard coast --periods 1.32 1.59 1.92 3.8 6.1 9.8 12.2 15.6 19.9 25.5 --start-index 6
$long = '../Local/slow-long-1.json'
$mixed = '../Local/mixed-1.json'
& $py -m autonomous.outer_trial $long 5662a5abfb685cfd02a4c72682573803cc8e2966c812eefc9903aefc96ca02a6 ../Local/long-new --panel endurance --paths balanced --arms adaptive windows
& $py -m autonomous.outer_trial $mixed ef7c74052ac16f654488f8ddfd2560c2b8a08d0faf29a671c5b79f263eea6781 ../Local/mixed-new --panel mixed --paths rotating --arms adaptive anchor
& $py -m autonomous.outer_report ../Local/long-new $long --check --jobs 2
& $py -m autonomous.outer_report ../Local/mixed-new $mixed --check --jobs 2
& $py -m autonomous.intercept_time ../Local/long-new ../Local/mixed-new
```

The [registry](python/autonomous/intercept_registry.py) reconstructs matching motion and timing components on each swim. The [paired scorer](python/autonomous/outer_report.py) verifies saved task order and playback, and the time scorer writes `times.csv` and `times.json` including tilt, direction and path breakdowns. Keep checkpoints unchanged while comparing methods.
