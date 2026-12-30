# First-contact timing with adaptive propulsion

## What changed

The [decision network](python/arrival.py) has 2,340 parameters. It starts with the eight-input physical contact head from `physical-1`. A second head learns a contact correction and a bounded timing correction of up to 450 ms. A third head estimates the value of arriving in a requested time window. Only these three heads received gradient updates. The existing design of [adaptive propulsion](PROPULSION_RESULTS.md), course control, steering, gap memory, target prediction and vision stayed in place.

The [planner](python/arrival_planner.py) compares 13 schedules with three aiming times apiece. Choices include immediate thrust, economy speed, braking, reversing and unpowered glide before launch. Predictions start from the measured motor state and pending commands. The planner follows the first estimated crossing of the hull and target surfaces. Its hull approximation depends on orientation. A torus has a hole and a tube. The scorer uses Unreal contact events, so a promising prediction alone cannot earn a hit.

- **Moving targets** use a curved motion fit when the track supports one, otherwise the short learned trajectory. The decision layer compares up to four seconds of motion during the final approach. The existing long-range planner still handles the approach outside that region.
- **Pulsating targets** use two complete visible silhouettes and the stereo range to estimate radius. A harmonic fit estimates the period and phase. Both the target surface and the preferred time of contact move during a forecast. There is one minimum and two medium-size opportunities per cycle.
- **Rotating targets** use binocular estimates of the visible patch normal and angular velocity. The planner predicts the direction of the mark at first contact. The revised controller uses a history of complete silhouettes to estimate the fixed radius. It reserves approach time before waiting for another angle.

The controller gets the requested task and time budget. Its distance, speed, shape and motion estimates come from simulated sensors, its own control history and existing calibration. It never reads the scoring logs. Both timing tasks discount projected forward progress if the fish requested launches and the downstream planner sent less thrust. This correction applies to future powered travel after the estimated motor lag. The final choice still goes through the existing clearance, stopping-distance, map and recovery checks.

## Training

[The training script](python/train_arrival.py) used 56 earlier adaptive swims from the open, reef and rotation studies. The split held out six target seeds including the fast loops, fast decelerations and the second rotation block. Twelve seeds were used for fitting. Open and reef versions of a seed stayed together. There were 27,376 training examples and 11,856 validation examples. Adjacent examples share observations. They are not independent swims.

Each sampled prefix supplied an observed odometry path and 15 simulated variations of advance and turn. The original path used the first physical touch logged by Unreal. Modified paths used approximate hull intersections against recorded geometry. The window head trained on synthetic time windows centered around predicted entry with widths sampled from 40 to 280 ms. It did not train directly on a large corpus of exact patch or pulse hits. The camera and timing estimates during a live approach can differ from those in the saved traces.

The validation objective combines contact cross-entropy, twice the timing Huber loss and window cross-entropy. Of 32 epochs, epoch 18 gave the lowest combined loss. The initial contact head had already been trained. The two new heads started untrained.

| Validation metric | Initial | Selected |
| --- | ---: | ---: |
| Contact cross-entropy | 0.5167 | 0.2042 |
| Timing Huber loss | 0.1419 | 0.1177 |
| Window cross-entropy | 0.6664 | 0.5415 |
| Combined objective | 1.4669 | 0.9810 |

These losses measure the supervised task. They do not measure closed-loop interception success. The checkpoint and split metadata are local in `python/runs/arrival-1/latest.pt` and `latest.json`. The optional `--resume` argument starts a fresh optimizer from a compatible decision checkpoint. The loader checks parent model hashes and the trial runner excludes both the training and validation seed lists.

## Evaluation protocol

For each seed the two fish received the same target trajectory, reef, water and actuator settings. Order alternated between pairs. The current controller is D for moving and pulse tests and M for rotating tests. Both M and the candidate T have the stereo mark tracker. All three have the same adaptive tail and capability estimator. Each fish starts with fresh tracking and calibration state.

The [offline scorer](python/propulsion_report.py) checks the complete worker trace, including target geometry, motion, impact order, water profiles and rotation axis. The first touch must land within 25.71 degrees of the mark center on the rotating sphere. The minimum and medium tasks require radii of 20 and 31.25 cm respectively at the first physical touch. The 0.001 cm tolerance covers logging roundoff. A later correct touch never replaces a wrong first touch. Timeouts remain failures. Phase error is absolute time to the closest requested size, derived from measured impact radius on the audited 2.4 s cycle. Errors conditional on touch exclude timeouts.

The open and reef blocks share eight moving cases and two pulse cases. The first four moving cases share an orbit with different speed profiles. Two cases change the water and actuator settings mid-swim. Moving tests cover spheres and toruses. A fresh additional open pulse pair at each requested size gives six pulse comparisons in total. The longer rotation study uses eight fresh pairs across two axes, both directions and three- and six-second periods. These small panels share conditions and cannot establish generalization.

## Closed-loop results

**Keep the current adaptive controller.** Training reduced the supervised loss, but the new decision layer met the actual objective in 6 of 30 paired cases against 8 for the current fish. The candidate gained one case and lost three. The lab comparison remains opt-in.

| Objective | Current | Candidate | Current control p95 | Candidate control p95 |
| --- | ---: | ---: | ---: | ---: |
| Moving, open | 3/8 | 2/8 | 67.26 ms | 74.26 ms |
| Moving, reef | 4/8 | 3/8 | 60.54 ms | 67.45 ms |
| Rotating mark at 16.75 s | 1/8 | 1/8 | 67.81 ms | 77.84 ms |
| Pulsating, exact first touch | 0/6 | 0/6 | 60.07 ms | 64.99 ms |
| All objectives | 8/30 | 6/30 | 65.23 ms | 73.86 ms |

- The current fish reached 18 targets of any kind, the candidate 11. Each had zero recorded obstacle impacts through first touch or timeout. The current fish collided with an obstacle in one reef swim after contact. Control p95 uses 5,774 current and 6,533 candidate decisions up to first touch or timeout. The 80 ms budget was exceeded on 0.40% and 2.04% respectively. p95 is a pooled statistic. Some individual swims exceeded the budget at p95.
- Sensor replay reproduced the adaptive propulsion estimates on every recorded step. Median absolute relative error in estimated full speed after the first ten ticks ranged from 0.16% to 2.67% across the final panels and arms. Replay checks the estimated state independently of the decision network.
- Each controller saw identical task seeds and the same audited motion within each pair. The runs are illustrative. The reef pulse pair was repeated while developing the fallback. Scoring retains the last paired run for those cases, including failures. The 30 pairs exclude superseded runs.

### Moving targets

| Motion and shape | Current | Candidate |
| --- | ---: | ---: |
| Looping sphere | 2/2 | 2/2 |
| Fast looping sphere | 1/2 | 0/2 |
| Fast accelerating sphere | 1/2 | 0/2 |
| Fast decelerating sphere | 2/2 | 1/2 |
| Looping torus | 1/2 | 1/2 |
| Fast accelerating torus | 0/2 | 0/2 |
| Zigzag sphere | 0/2 | 0/2 |
| Rectangular torus | 0/2 | 1/2 |

The gained case was the rectangular torus on the reef. The losses were the fast deceleration in open water and the fast loop and acceleration on the reef. Predicted travel frequently assumed a sustained launch while the downstream controller switched to economy or braking. The estimated aim could move substantially between updates. The next moving-target experiment should compare the incumbent trajectory directly against the alternatives using realized replanned travel, and retain the incumbent when the advantage is uncertain.

### Extra time on rotating targets

The first pilot at 10.75 s had no patch hits in eight comparisons. The current fish touched the sphere six times, the candidate once. The follow-up added a waiting limit, compensated for earlier launch shortfalls, used a more stable visual radius and gave both fish 335 steps. These were fresh seeds. The comparison below scores the **same extended swims** at two times. It isolates how many first hits occurred late. It cannot say how a controller given a shorter deadline would have planned.

| Cutoff | Current sphere contacts | Current mark hits | Candidate sphere contacts | Candidate mark hits |
| --- | ---: | ---: | ---: | ---: |
| 215 ticks, 10.75 s | 6/8 | 1/8 | 1/8 | 0/8 |
| 335 ticks, 16.75 s | 6/8 | 1/8 | 3/8 | 1/8 |

The current fish hit the mark at 9.05 s, 14.7 degrees from its center. The candidate hit the same mark at 12.00 s, 22.1 degrees from the center. Another candidate contact at 10.80 s was 104.2 degrees away. Five candidate timeouts remained. The replay selector opens the late hit, seed 895245580, and labels the extension on screen.

### Pulsating targets

| Environment and requested size | Current first radius | Candidate first radius | Current phase error | Candidate phase error |
| --- | ---: | ---: | ---: | ---: |
| Open 1, minimum | 41.45 cm | 35.10 cm | 1,033 ms | 733 ms |
| Open 1, medium | 42.46 cm | Timeout | 567 ms | — |
| Open 2, minimum | Timeout | Timeout | — | — |
| Open 2, medium | 38.85 cm | Timeout | 283 ms | — |
| Reef, minimum | 24.80 cm | 21.51 cm | 367 ms | 200 ms |
| Reef, medium | 29.78 cm | 22.96 cm | 50 ms | 317 ms |

Average phase error among actual touches fell from 460 to 417 ms, but the candidate only touched 3/6 against 5/6. Both missed every exact window. The candidate got closer to minimum size on both matched contacts and moved further from medium size on the one matched medium contact.

The first open pulse pilot used the wrong sign when shifting a phase from the end of the step to interpolated entry. Those two results were discarded and rerun. The first corrected open block then had four candidate timeouts. The original reef block had zero decisions from the new layer before first touch because the outline fit did not establish a reliable period. The final pass reserves approach time and falls back to a recent, sufficiently periodic stereo box estimate. It activated on 49 and 54 reef decisions, including 21 and 54 using the fallback respectively. All six final pulse pairs used this revision.

## Texture and detector sampling

The Unreal source is 1024 × 1024 per eye. The GPU produces a nonuniform 256 × 256 monochrome observation. The current RimNet center and radius detector receives a 128 × 128 average-pooled rectified image. The distinct silhouette stage searches the rectified 256 × 256 image along 48 rays and fits an outer circle. An outermost strong edge can belong to background coral.

### Where the boundary estimate failed

In the initial open and reef pulse blocks, the candidate had 208 and 98 pre-contact frames respectively between one and four meters. It had an accepted stereo observation on 183 and 94. Of those, 183 and 93 were flagged fully in frame. The separate outline stage succeeded on 167/183 in open water and 9/93 in coral. Restricting to one unambiguous candidate per eye, both centers within 40 pixels of the optical center, and estimated diameters from 32 to under 64 pixels, it succeeded on 75/88 and 1/17 respectively. These are correlated frames and the fish followed different paths. This observation motivates a background experiment without proving the cause.

[Optical replay](python/outline_replay.py) reused the same final candidate frames, camera calibration and search boxes. It reproduced every recorded 256-grid outcome before comparing alternate grids. Each grid was sampled directly from the saved warped eyes. The 512 grid can recover some of the dense center sampling but cannot create new information. Counts below show accepted fits and, in parentheses, estimates within 3 cm of the actual radius. The 3 cm threshold is only a diagnostic.

| Field sampled for the outline | Open, 343 frames | Reef, 124 frames |
| --- | ---: | ---: |
| 128 × 128 | 299 (209) | 26 (10) |
| 256 × 256 | 304 (209) | 28 (5) |
| 512 × 512 | 301 (204) | 44 (9) |

### Detector-only comparison

[The sampling experiment](python/detector_sampling.py) tested the original weights at two input sizes, then fine-tuned separate copies on the same 2,174 eye images from 18 prior reef seeds with the same 300 updates of 16 samples. Of these images, 1,772 had positive labels. Texture selection required a local intensity gradient above 6 on at least 8% of the sampled background pixels. For positives it excluded the center and a band around the labeled object. Training used the existing center, radius, confidence and shape losses. This was not a segmentation experiment. No controller weights were updated in this second experiment.

The test used pre-contact recorded frames from both arms in the six final pulse pairs. It excluded the detector training seeds, very close objects, strongly obscured objects and clipped projections. A localization requires the highest scoring candidate in each eye to reach 0.18 confidence and be within eight pixels of the calibrated label. Small denotes a mean projected diameter below 32 pixels on the rectified 256 grid. The radius column also requires both apparent radii to be within three pixels. This measures single-frame detector performance. Tracking, false alarms on target-free scenes and subsequent navigation need separate tests.

| Background | Weights / input | Stereo localized | Small localized | Also accurate radius | Detector p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Open | Current / 128 | 531/1470 | 173/971 | 88/1470 | 6.66 ms |
| Open | Current / 256 | 1095/1470 | 898/971 | 527/1470 | 17.01 ms |
| Open | Textured / 128 | 596/1470 | 196/971 | 57/1470 | 6.64 ms |
| Open | Textured / 256 | 490/1470 | 305/971 | 30/1470 | 17.24 ms |
| Reef | Current / 128 | 225/260 | 129/131 | 139/260 | 6.48 ms |
| Reef | Current / 256 | 183/260 | 129/131 | 139/260 | 15.73 ms |
| Reef | Textured / 128 | 239/260 | 129/131 | 149/260 | 6.70 ms |
| Reef | Textured / 256 | 194/260 | 129/131 | 146/260 | 16.78 ms |

Detector times are single CPU thread, batch one stereo pair, after warmup. They include preparation and peak decoding and exclude rectification, rendering and control. Detector timing cannot simply be added to the controller p95 because work overlaps. The new detector variants remain offline. The current 256 detector improved small open-water localization, and the 128 textured detector localized more reef frames. A useful next comparison would keep full sampling during distant acquisition and use a local boundary model trained on textured backgrounds during approach. Validate against an always-128 control, an always-256 control and a mixed-background training set before switching the live controller.

## Reproduction

Run from the Unreal workspace in PowerShell with the previously built SchoolV2 worker and the local recordings and checkpoints described in [PROPULSION_RESULTS.md](PROPULSION_RESULTS.md) and [STEREO_INTERCEPTION.md](STEREO_INTERCEPTION.md). Experiment output directories and training destinations must be new. Use a fresh suffix and update the corresponding paths throughout to preserve these recordings. The first two commands that run swims also produce pulse traces. The aggregate takes the dedicated pulse panels in their place. The earlier development runs described above are not included.

```powershell
.venv\Scripts\python.exe -u python/train_arrival.py python/runs/arrival-1/latest.pt python/runs/physical-1/latest.pt Local/propulsion-live-1 Local/propulsion-coral-1 Local/propulsion-rotating-2

$py = '.venv\Scripts\python.exe'
$source = 'python/runs/school-1798485901454086700/latest.pt'
$shared = @(
    '--network','python/runs/joint-1/latest.pt',
    '--physical','--contact-network','python/runs/physical-1/latest.pt',
    '--dynamics','python/runs/motor-dynamics-1/latest.pt',
    '--memory','python/runs/gap-memory-1/latest.pt','--gap-only',
    '--timing','python/runs/lead-1/latest.pt','--parallel-drives','--control-priority',
    '--strategic','python/runs/strategic-1/latest.pt',
    '--retarget','python/runs/reach-1/latest.pt','--course','python/runs/course-2/latest.pt',
    '--propulsion','python/runs/surge-1/latest.pt','--arrival','python/runs/arrival-1/latest.pt'
)
& $py -u python/open_water.py $source Local/arrival-open-1 @shared --first 8404531 --repeats 1
& $py -u python/open_water.py $source Local/arrival-coral-1 @shared --first 8404531 --repeats 1 --coral
& $py -u python/open_water.py $source Local/arrival-spin-2 @shared --first 6102463 --repeats 2 --rotating --rotation-seconds 16.75
& $py -u python/open_water.py $source Local/arrival-pulse-2 @shared --first 8404531 --repeats 2 --pulse-only
& $py -u python/open_water.py $source Local/arrival-reef-pulse-2 @shared --first 8404531 --repeats 1 --coral --pulse-only

.venv\Scripts\python.exe python/arrival_report.py Local/arrival-comparison.json Local/arrival-open-1 Local/arrival-coral-1 Local/arrival-spin-2 --replace-pulses Local/arrival-pulse-2 Local/arrival-reef-pulse-2
foreach ($run in 'open-1','coral-1','spin-2','pulse-2','reef-pulse-2') {
    & $py python/audit_propulsion.py "Local/arrival-$run" $source python/runs/surge-1/latest.pt
}
.venv\Scripts\python.exe python/outline_replay.py Local/arrival-pulse-2 Local/arrival-reef-pulse-2
& $py -u python/detector_sampling.py fit python/runs/rim-sampling-1 $source python/runs/fovea-eval-1798465234451025000 python/runs/fovea-eval-1798469508457709500
.venv\Scripts\python.exe -u python/detector_sampling.py test python/runs/rim-sampling-1 python/runs/school-1798485901454086700/latest.pt Local/arrival-pulse-2 Local/arrival-reef-pulse-2

.\watch-propulsion.cmd Local\arrival-spin-2 --replay
.\watch-propulsion.cmd Local\arrival-reef-pulse-2 --replay
$env:COLONY_EYE_TEST = 'Local/optics2'
$env:OMP_NUM_THREADS = '1'
$env:COLONY_FAST = $null
& $py -m unittest discover -s python -p 'test_*.py'
```

The scorer writes `Local/arrival-comparison.json` and per-panel `report.json` files. The replay audits write `audit.json` and `outline_replay.json`. Detector checkpoints and the frame metrics are in `python/runs/rim-sampling-1`. The generated files remain local and outside version control. All 348 tests passed. The replay viewer was checked with the 335-frame rotation and 215-frame pulse files.
