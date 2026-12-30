# First contact at unseen rotation speeds

The [larger validation on 32 new families](ROTATION_VALIDATION_32.md) found a clear improvement inside the training range and no demonstrated gain beyond it.

**The combined controller hit 13 of 16 held-out marks. The previous adapter hit 5 of 16.** This is a pilot with four independent scenario families. Keep the normal launch and original checkpoints unchanged. The combined fish is available through the opt-in [trial runner](python/autonomous/general_trial.py).

[Explore the 16 approaches](Local/general-final-1/review.html) · [Scored swims](Local/general-final-1/general.json) · [First-contact diagnostics](Local/general-final-1/contact.csv) · [Model weights](Local/general-1/motion.json)

## Held-out swims

Each period used one new seed, repeated with the same water, tilt, spin direction and initial pose on four paths. The moving center oscillated with 75 cm amplitude and a 5.2-second cycle. Each case started with empty memory. A hit required the first physical touch to fall within 25.71° of the painted center by 16.75 seconds. No emergency overrides occurred.

| Period | Previous hits | Combined hits | Fixed | Horizontal | Vertical | Diagonal |
|---|---:|---:|---:|---:|---:|---:|
| 3.4 s | 2/4 | 4/4 | 14.60° | 7.58° | 14.19° | 21.63° |
| 7.8 s | 1/4 | 3/4 | 13.67° | 22.32° | Timeout | 16.66° |
| 1.7 s | 0/4 | 2/4 | 13.66° | 8.98° | 41.79° | Timeout |
| 10.5 s | 2/4 | 4/4 | 2.44° | 1.01° | 7.55° | 4.83° |

Angles are combined-controller errors. The previous fish used [spin-drive-01](Local/spin-drive-01.json). Fixed hits rose from 1/4 to 4/4. Moving hits rose from 4/12 to 9/12, with timeouts falling from three to two. The previous fish hit the 7.8-second vertical mark that the combined fish failed to reach. Combined control latency was 33.8 ms at the 95th percentile, with a worst tick of 67.7 ms.

The two interior periods fall in withheld bands. The fast and slow endpoints lie outside the new 2–10 second speed-training range. The original direct timing trainer sampled 3 seconds, 6 seconds and 4.7–7.3 seconds. The previous speed trainer used 2, 3, 4, 6 and 10 seconds. We can verify exclusions for the new training stage. We cannot establish the entire exposure history of every inherited vision and motor checkpoint.

## Why the controller changed

[Earlier moving misses](Local/spin-moving-dev-01/contact.csv) had 1.37–4.36 cm center error one second before contact. At four seconds per revolution, the fish touched about 0.49 seconds late. At ten seconds it touched about 2.15 seconds early. These are local estimates holding the impact normal fixed. They do not guarantee that the fish could reach that location at another time.

[Signed rotation memory](python/autonomous/general_control.py) preserves the direction of the measured paint normal, fits a local angular rate and propagates sine and cosine through hidden intervals. Observation residuals and elapsed time reduce confidence. It falls back to the earlier forecast after eight seconds. This is a recursive geometric estimator. The optional retained model learns an additional rate calibration.

The [motion-aware speed head](python/autonomous/train_general.py) uses relative center forecasts out to three seconds, lateral velocity, angular velocity, closing speed, confidence and track validity. It learns from simulated first surface crossings with delayed propulsion, approximate lateral response and drag. The training model approximates the hull at the nose and samples every 50 ms. Unreal supplies the live collision results. Speed changes are bounded to 0.55 m/s near contact, with the previous drive retained at long range or without a track. Steering, fallback acquisition and motor weights remain frozen.

## Component comparison

The [development panel](Local/general-dev-1/general.json) sampled 4.4 and 8.9 seconds across fixed, horizontal and vertical paths. Two independent families are enough to check the implementation and insufficient to estimate population performance.

| Controller | Fixed | Moving |
|---|---:|---:|
| Previous adapter | 0/2 | 0/4 |
| Broader speed training alone | 0/2 | 0/4 |
| Signed rotation memory alone | 2/2 | 3/4 |
| Motion-aware speed alone | 0/2 | 0/4 |
| Signed memory and motion-aware speed | 2/2 | 4/4 |

The broader sampler mixes uniform period and angular frequency with familiar examples. It excludes complete reserved bins after rounding. The motion head also uses this sampler. Its simulated request error fell from 0.283 to 0.108 m/s. The speed-only results show why that metric alone cannot justify promotion.

On [identical camera measurements](Local/general-dev-1/memory.json), mean one-second alignment error after gaps of at least three seconds fell from 0.346 to 0.086 with signed memory. The [retained rate experiment](Local/general-1/retained.json) fitted a factor of 1.01 using 22 training swims and 92 usable synthetic arcs. On six internal validation swims its visible-only error worsened slightly, from 0.0372 to 0.0377. After restart the factor reduced long-gap error on development recordings to 0.067. It remains a separate experiment. No held-out swims trained any weights.

## Familiar periods and changes

The [fixed-target regression panel](Local/general-reg-1/review.html) used fresh families. The combined controller hit 3/5 constant periods and both mid-swim changes. It missed the two-second mark at 54.58° and the four-second mark at 29.38°. The previous adapter hit 2/5 constant periods and 1/2 changes. Original pursuit hit 3/5 and 1/2, including a two-second hit lost by the combined fish. All three hit the familiar three- and six-second marks. This small panel cannot rule out a regression.

The [diagnostic tool](python/autonomous/intercept_diagnostics.py) writes one contact row per swim and a three-second timeline. The previous fixed and moving development logs are rescored in place. For the first new development run, the diagnostic trace contained NumPy scalars. The original recording is preserved in raw-swims.pt. The converted recording uses native floats and retains the original hash in report.json. New runs write native floats directly.

## Reproduction

The isolated worker compiled successfully and 73 tests passed. The three panels contain 83 live swims. Replay matched all 15,279 decisions, including the original inputs, motion forecasts, timing curves and executed commands. These checks verify reproducibility. The release study with eight or more independent families per condition remains outstanding.

Use PowerShell at the repository root with the local checkpoints and Unreal installation. The following commands use the recorded manifests and weights. Use fresh output directories and a single school worker. Selecting only the baseline arm restores the previous adapter. Ordinary launches are unaffected.

~~~powershell
.\build-school.ps1
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$models = '../Local/general-1'
& $py -m unittest test_rotation_generalization test_spin_adaptation test_autonomous_pursuit test_paint_timing test_autonomous test_rotation_panel test_propulsion
& $py -m autonomous.intercept_diagnostics ../Local/spin-drive-dev-01 ../Local/spin-moving-dev-01
& $py -m autonomous.general_trial ../Local/g-dev1.json a85b2155a97be61f2fa45357a4a4725124457952c06cb80f3aeb4d081fbca599 $models ../Local/new-dev
& $py -m autonomous.general_report ../Local/new-dev $models --check
& $py -m autonomous.rotation_replay ../Local/new-dev $models
& $py -m autonomous.general_trial ../Local/g-final1.json 63edd2389b924892969dc83f4551df76497793caf38d14b2967838ed428b79f3 $models ../Local/new-final --arms baseline combined
& $py -m autonomous.general_report ../Local/new-final $models --check
& $py -m autonomous.general_trial ../Local/g-reg1.json 8d39899030fbbb6875091fa4b0900c6b4cb0faf0b2ad0aa85021de7de2b2872c $models ../Local/new-reg --arms baseline combined original
& $py -m autonomous.general_report ../Local/new-reg $models --check
& $py -m autonomous.approach_view ../Local/new-dev ../Local/new-final ../Local/new-reg
Pop-Location
~~~

To retrain, run these from the python directory. All outputs under Local are workspace artifacts excluded from Git.

~~~powershell
$py = '..\.venv\Scripts\python.exe'
& $py -m autonomous.train_general ../Local/new-models
& $py -m autonomous.retain_rotation ../Local/new-models/retained.json ../Local/spin-train-01
& $py -m autonomous.rotation_split ../Local/new-manifest.json --first 189301 --split dev --repeats 8
~~~

The [manifest generator](python/autonomous/rotation_split.py) prints the digest required by general_trial. A full eight-family development schedule is much larger than this pilot. Allow up to 45 MB of raw eyes per swim. The [scorer](python/autonomous/general_report.py) resamples matched families, reports timeouts and counts incomplete or degenerate comparisons as release blockers. After an adequately sized pilot, freeze the recommended repeat counts before collecting a new release panel. Treat the current four families as consumed. The [release criteria](ROTATION_GENERALIZATION_PLAN.md) remain unverified.
