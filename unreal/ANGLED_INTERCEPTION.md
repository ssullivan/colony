# Intercepting a rotating painted mark

## Stationary targets with an angled spin axis

[Replay the four matched tests](Local/rotation-tilt-test-1/replay/index.html) or [inspect all 12 training swims](Local/rotation-tilt-train-1/replay/index.html). The default is **B**, the combined memory and contact planner. **L** adds a learned correction to the predicted arrival time. The sphere stays stationary during this stage. A positive tilt rotates the spin axis from world Z toward Y. A negative tilt goes the other way. The fish has no access to these angles or the scripted speeds.

The default obtained 12 physical contacts and 4 marked hits on the training panel. Each swim contributed one example at final commitment, including the misses. The examples span signed tilts from −68° to +71°, both spin directions and three- and six-second periods. The target is actual first-touch time minus predicted touch time. The [trained timing head](python/train_tilted_contact.py) is a robust regularized linear model with five coefficients. It uses estimated powered travel time, angular speed, absolute Y fraction of the estimated spin axis, visually estimated radius and an intercept. Its output is bounded between −0.40 and +0.65 seconds. This adjusts the mark forecast at candidate arrival before selecting a launch. Vision, propulsion and world-model weights were frozen. Simulator positions, true axes, target type, phase and impact points do not enter the controller.

Leaving out one whole swim at a time reduced mean absolute timing error from 421 to 372 ms. The live test then used four different seeds, alternating the order of B and L. The +20° magnitude also appeared in training. Each test pair used identical motion and water.

| Axis tilt | Period | B first-touch error | L first-touch error | B → L result |
|---:|---:|---:|---:|---|
| +20° | 6 s | 5.88° | 14.51° | hit → hit |
| −37° | 3 s | 23.21° | 24.68° | hit → hit |
| +55° | 3 s | 55.75° | 11.17° | miss → hit |
| −70° | 6 s | 37.72° | 13.11° | miss → hit |

The learned correction scored **4/4**, compared with **2/4**. It decreased accuracy on the two cases that were already hits. On the four matched cases, mean absolute arrival error fell from 288 to 150 ms and median angular error from 30.47° to 13.81°. Controller p95 was 82.92 ms for B and 79.25 ms for L. Training collection p95 was 89.16 ms. This small pilot keeps L opt-in.

## Simultaneous rotation and translation

[Watch the moving trials](Local/rotation-translate-1/replay/index.html). Each of two blocks pairs the horizontal and vertical translation trials for each shape. I chose ±65 cm excursions with a 6.4 s cycle and a separate 6 s mark rotation. The starting center and both phases are matched across the four conditions within each block. The sphere turns about an inclined axis. The torus turns about the axis through its central hole, so the painted sector travels around the tube. Its front-facing orientation preserves the visible opening. Every trial has a 16.75 s limit.

A hit requires the **first physical contact on paint**. For the sphere, the impact radius vector must be within 25.71° of the center of the painted cap. For the torus, both visible mesh sections collide, and the matching azimuthal sector covers 16 of 112 segments, or ±25.71° about its centerline. Unreal scores the actual point around the tube. Passing through the hole, approaching the correct point or touching paint on a later attempt earns nothing. [Offline scoring](python/propulsion_report.py) independently verifies the mark, center trajectory and scored surface point.

The [moving controller](python/moving_contact.py) uses L and the same eye-only logic in every condition. Stereo observations vote on sphere versus ring. The controller estimates center motion by fitting candidate sinusoidal trajectories to the lateral and vertical coordinates. Binocular contrast estimates the ring sector. It checks the earliest predicted contact along delayed, braked, gliding and powered paths as the object moves. A ring approach aims at the predicted tube position. This transfers the stationary timing correction to a harder setting. There was no further training on the moving test cases.

| Target | Oscillation | Physical touches | First touch on paint | Error in block 1 | Error in block 2 |
|---|---|---:|---:|---:|---:|
| Sphere | Horizontal | 2/2 | 0/2 | 96.64° | 40.17° |
| Sphere | Vertical | 2/2 | 0/2 | 33.67° | 90.46° |
| Torus | Horizontal | 2/2 | 1/2 | 57.55° | 11.47° |
| Torus | Vertical | 2/2 | 1/2 | 41.37° | 13.12° |

All eight trials reached the surface. **Two of eight first contacts landed on paint**. Both hits were in the second block. The median angular error was 40.77°. There was no paired control in this transfer test. Two trials per condition cannot establish a shape or direction advantage.

Across 1,084 overlapping one-second forecasts before contact, the mean position-change error was 16.51 cm. Assuming the center stayed still would have given 40.54 cm. The scorer compares changes in position, so this measure excludes any fixed position error. The planner selected an arrival window in seven swims. Mean absolute arrival error on those seven was 379 ms. The first horizontal sphere reached the launch time limit.

In [the first vertical torus swim](Local/rotation-translate-1/replay/1012783236.html), the planner committed at 2.85 s for 5.50 s and touched at 5.50 s. The launch forecast of mark orientation was 21.76° off at contact. The launch aim measured around the actual center was about 38.49° off and first contact was 41.37° off. That aim estimate uses the center at the last exposure before impact, within one 50 ms tick. In [the second vertical torus swim](Local/rotation-translate-1/replay/1314091952.html), the initial orientation forecast was 176.24° off, yet first contact landed 13.12° from the center of the paint. A hit alone cannot establish that the launch prediction was accurate. The controller keeps steering after launch.

Moving control **missed the 85 ms budget**. Across 1,268 decisions through first touch, p95 was 101.38 ms and 194 decisions exceeded 85 ms. Component p95 values were 80.94 ms for perception, 19.45 ms for planning and 2.80 ms for actuation. These percentiles do not add. The moving experiment remains separate from the default.

## Follow-up comparison

The [moving-mark interception plan](MOVING_MARK_PLAN.md) separates errors in the predicted first contact from errors in steering toward the paint. The [four-way comparison](MOVING_MARK_RESULTS.md) used all eight development cases. Fresh scenarios are reserved for validation.

## Reproduction

The saved model is [arrival.json](python/runs/tilted-contact-1/arrival.json). The previous [default study](ROTATION_RESULTS.md) describes its parent controller. Use fresh output directories for repeats. These paths identify the local run. The model contains the training seeds and parent signatures. Training refuses to replace an existing file. Data, generated HTML and model weights remain local.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build-school.ps1
.\rotate.cmd Local\rotation-tilt-train-1 --first 184207 --repeats 3 --rotation-panel oblique
.venv\Scripts\python.exe python/train_tilted_contact.py Local/rotation-tilt-train-1 python/runs/tilted-contact-1/arrival.json
.\rotate.cmd Local\rotation-tilt-test-1 --first 184319 --repeats 1 --rotation-panel oblique --rotation-timing python/runs/tilted-contact-1/arrival.json
.\rotate.cmd Local\rotation-translate-1 --first 184427 --repeats 2 --rotation-panel oscillating --rotation-timing python/runs/tilted-contact-1/arrival.json
foreach ($run in 'rotation-tilt-train-1','rotation-tilt-test-1','rotation-translate-1') {
    .venv\Scripts\python.exe python/rotation_report.py "Local/$run"
    .venv\Scripts\python.exe python/audit_propulsion.py "Local/$run" python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
    .venv\Scripts\python.exe python/rotation_view.py "Local/$run" "Local/$run/replay"
}
~~~
