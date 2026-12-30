# Learning unfamiliar rotation speeds

The [generalization plan](ROTATION_GENERALIZATION_PLAN.md) covers the next experiments on unseen speeds and moving targets.

**Keep the original controller as the default.** The saved forecast adapter improved alignment prediction. Adding a separate retrained speed head produced painted first touches on two of three unfamiliar fixed spheres. The sample is too small for a release decision.

## What changed

The private [worker](Source/Colony/SpinTarget.h) accepts an optional initial period, final period and change time in tenths of a second. It integrates turns continuously and keeps translation independent. Rendering and first contact use the same actor orientation. The offline scorer checks the recorded normals and centers against the requested path. The policy sees only the original observations.

The [experiment](python/autonomous/spin_trial.py) loads the stabilized direct clock from intercept-clock-2. The [online correction](python/autonomous/adaptation.py) compares predictions made 10, 20 and 40 ticks earlier with the current measured paint alignment. A bounded shift and stretch must reduce error consistently across a visible arc. Corrections fade during gaps and reset between targets.

The [saved adapter](python/autonomous/train_adapter.py) fits residual timing weights and a blending coefficient from recorded swims. A short optical arc supplies a second forecast by fitting angular speed across possible center crossings. It needs six observations and falls back to the direct curve when evidence expires. Fitting uses delayed visible measurements with equal weight per swim. No weights change during a live swim. To retain new experience, retrain from the accumulated training blocks into a fresh file. The saved file identifies its parent clock, training families and validation scores.

## Evidence

The [baseline](Local/spin-train-01/spin.json) covered 28 swims. Each period had two fixed and two moving trials. The frozen fish hit 4/8 familiar, 0/12 unfamiliar and 3/8 changing marks. The [adapter](Local/spin-adapter-02.json) trained on 22 of these swims. On the other six, visible alignment mean absolute error fell from 0.529 to 0.223. An earlier warp-only experiment scored 0.537. These six swims informed development.

A separate process loaded the adapter for [seven fresh fixed spheres](Local/spin-dev-01/spin.json). Each controller saw each case once. The table reports full-cycle one-second alignment error for the unfamiliar cases and control latency across all seven swims. Lower is better for both measures.

| Controller | 2, 4, 10 s | 6→4, 4→6 s | 3, 6 s | Alignment error | p95 ms |
|---|---:|---:|---:|---:|---:|
| Frozen | 0/3 | 1/2 | 2/2 | 0.621 | 20.7 |
| Online | 0/3 | 1/2 | 2/2 | 0.640 | 22.7 |
| Saved | 0/3 | 1/2 | 1/2 | 0.412 | 26.2 |
| Both | 0/3 | 1/2 | 1/2 | 0.438 | 21.2 |

All 5,518 decisions matched exact sensor replay. The saved adapter reduced mean unfamiliar contact error from 100.6° to 67.3°. A hit requires 25.71° or less at first physical contact within 16.75 seconds. The saved fish lost the familiar three-second case. These small paired samples cannot establish transfer or reliable retention. A constant paired bootstrap interval is uninformative.

In a [25-second observation from rest](Local/spin-watch-03/observation.json), 114 of 500 frames supplied usable paint. On the first two ten-second turns the saved adapter scored 0.351 and 0.352 one-second alignment error against 0.422 and 0.436 frozen. The fish made no approach during this check.

## Separate speed experiment

The [speed trainer](python/autonomous/spin_drive.py) copies only the final drive network. It samples synthetic approaches at 2, 3, 4, 6 and 10 seconds per revolution, adds phase and rate noise to the alignment curve and rehearses the original requests. Simulated speed error fell from 0.154 to 0.099 m/s. The [new file](Local/spin-drive-01.json) contains the saved forecast adapter and this drive. Neither of the two transfer periods appears in this training set.

On the [same seven fixed targets](Local/spin-drive-dev-01/spin.json) the new drive hit 5/7 compared with 3/7 frozen. It hit the two-second mark at 8.14° and the ten-second mark at 15.02°. It missed the four-second mark at 61.21° and missed the change from six to four seconds. Both familiar marks were hits. Control p95 was 24.7 ms. One decision exceeded 50 ms. All 1,181 decisions replayed exactly. This follow-up reused development cases after inspecting earlier results.

## Moving targets and transfer

Both controllers scored 0/3 on [fresh moving spheres](Local/spin-moving-dev-01/spin.json) with two-, four- and ten-second periods. The closest adapted contact was 28.78° from the two-second mark. All 1,125 decisions replayed exactly.

The [held-out comparison](Local/spin-transfer-01/spin.json) used the same frozen checkpoints on one fixed and one moving sphere at each reserved period. Both controllers scored 0/4. The adapted fish reduced contact error in all four pairs. Its closest contact, 26.42° on the moving 8.5-second sphere, still missed. Both moving cases used vertical translation. The sample provides no evidence of a higher hit rate at unseen speeds. Do not use these recordings to update the model.

## Reproduce or extend

Use PowerShell from the repository root. The existing local model files and Unreal installation are required. Run one school worker at a time. Use fresh output names. The original recordings, checkpoints and reports are under ignored Local directories.

~~~powershell
.\build-school.ps1
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$train = '../Local/spin-new-train'
$dev = '../Local/spin-new-dev'
$adapter = '../Local/spin-new-adapter.json'
& $py -m unittest test_spin_adaptation test_autonomous_pursuit test_paint_timing test_autonomous test_rotation_panel test_propulsion
& $py -m autonomous.spin_trial $train --split train --first 192938 --repeats 2 --groups familiar unfamiliar change
& $py -m autonomous.spin_report $train
& $py -m autonomous.train_adapter $adapter $train
& $py -m autonomous.spin_compare $train $adapter
& $py -m autonomous.spin_trial $dev --split dev --first 192939 --repeats 1 --lessons fixed --groups unfamiliar change familiar --arms frozen online saved both --adapter $adapter
& $py -m autonomous.spin_report $dev --replay --adapter $adapter
& $py -m autonomous.spin_observe ../Local/spin-new-watch $adapter --first 192942
$drive = '../Local/spin-new-drive.json'
& $py -m autonomous.spin_drive $adapter $drive
& $py -m autonomous.spin_trial ../Local/spin-new-drive-dev --split dev --repeat-panel $dev --arms saved --adapter $drive
& $py -m autonomous.spin_report ../Local/spin-new-drive-dev --replay --adapter $drive
& $py -m autonomous.spin_trial ../Local/spin-new-moving --first 192980 --split dev --arms frozen saved --groups unfamiliar --lessons moving --repeats 1 --adapter $drive
& $py -m autonomous.spin_report ../Local/spin-new-moving --replay --adapter $drive
& $py -m autonomous.spin_trial ../Local/spin-new-transfer --first 192990 --split final --arms frozen saved --groups transfer --repeats 1 --adapter $drive
& $py -m autonomous.spin_report ../Local/spin-new-transfer --replay --adapter $drive
Pop-Location
~~~

Fresh panels exclude used families. The sampler now stratifies tilt and rotates the starting water, spin direction and axis. Use `--repeat-panel ../Local/spin-dev-01` in place of `--first` to repeat the exact development tasks. Omitting the adapter and selecting `--arms frozen` restores the original pursuit fish. Ordinary launches are unaffected.

For a larger pilot omit the lesson, group and repeat filters. This schedules eight cases per period and lesson, including interpolation. Each arm saves raw stereo frames. Allow up to 45 MB per swim. Reserve `--split final --groups transfer` for the held-out 2.5 and 8.5 second periods. Do not use final data for training. Once all periods in a group have eight development pairs, the report estimates the required repeats using a conservative upper bound on disagreement. Freeze that design before release evaluation. The moving pilot failed the hit criterion, so the larger release study remains unrun.

The [report](python/autonomous/spin_report.py) counts timeouts as misses, resamples whole paired families, and separates fixed and moving results. Recovery requires four consecutive one-second forecasts within 0.2 alignment units. It reports time from the switch and from the first usable sighting, with unrecovered cases counted separately. Initial forecast error covers the first ten decisions. The release criteria are in the [plan](ROTATION_ADAPTATION_PLAN.md).
