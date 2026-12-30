# Temporal sphere recognition on swimming footage

## Experiment

Run temporal-1 continues from paired-detector-1/C-451.pt. Only a new heatmap head trains. The mixed-camera convolutional encoder, reef classifier, gaze, world model, navigation and adaptive motor controller are frozen. The experiment uses warped stereo frames from free-swimming Unreal rollouts. No control decisions were made by the candidate.

* Apply the same encoder independently to 256, 128 and 64 pixel views of each eye. Align stride-four feature centers on a shared 32 by 32 retinal grid and average the two feature maps at each scale. This is binocular feature pooling without explicit disparity correction.
* Compress the three scales into ten channels per time point. Mix current and 1, 3 and 6 tick old features with retinal x/y, calibrated rectilinear x/y, square radius and the tangential and radial warp slopes. History covers 300 ms of simulated time at 20 Hz. Repeat the first image until enough history is available and reset on every swim.
* Use only G8 camera pairs for inference. Offline target bearings, measured gaze and blockage labels supervise the heatmap or score it. Range and seed define reporting slices. The training objective uses dense focal terms, a 2.5 degree positive region with a nearest-cell fallback, a 5 degree negative boundary and random horizontal reflection.
* Train for 600 AdamW updates with 16 windows per update and seed 451. Select every 100 updates by validation F1 at 8 degrees subject to at most 5% calls on blank validation frames. This limit applies to validation only.
* Use swims 0 through 11 for training, 12 through 14 for calibration, 15 through 20 for the primary test. Report the previous six challenge recordings separately. Seeds are disjoint. All recordings follow the same moving-sphere scenario family. Frames within each swim are correlated.

## Scoring

Use the standard score_reacquire definition of a live tracker sighting, observed before tick 40 and confirmed thereafter. Each method receives the same sequence. Exclude extrapolated bearings. Recall counts accepted centers within 8 degrees of the camera-relative target direction, also reported at 4 degrees. Require the center inside the four-pixel margin and at most 256 of 512 coral probe rays blocked. These radial probes approximate occlusion and do not measure exact pixel area. Partial means 1 to 256 blocked, quarter means 128 to 256, heavy means 257 to 511 and is scored separately. Small means 46 cm diameter, compared with the usual 85 cm. Tiny means estimated angular diameter at most 5 degrees from physical diameter and recorded fish range.

Blank frames have all 512 rays blocked or the center outside the scoring margin. The latter may contain part of the target. Precision counts correct accepted centers among calls on visible and blank frames. Repeat replaces history with the current frame using the same trained weights and confidence threshold. It probes dependence on motion history without independently training a single-frame model.

## Reproduce from the repository root on D

Use the existing SchoolV2 worker and the saved checkpoints. Replace CAPTURE below with the directory printed at startup. The recorded directory for this run was python/runs/fovea-eval-1798461333164176100. Use a fresh output directory to avoid overwriting checkpoints.

```powershell
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/school-1798433936357327900/latest.pt --learned-only --swim-crossing --challenges --first 81120000 --count 21 --slot 8
.venv\Scripts\python.exe -u python/train_temporal.py CAPTURE python/runs/temporal-repro --history python/runs/fovea-eval-1798434410544879000
.venv\Scripts\python.exe python/audit_temporal.py CAPTURE python/runs/temporal-repro
```

Use --evaluate to replay an existing output directory. Local best.pt contains the head, frozen encoder, calibration, lags, seed split, selected update and threshold. The JSON files contain pooled counts and individual swim results. NPZ files contain predictions and offline scoring arrays. TemporalRecognizer.detect accepts a stereo uint8 pair and returns a calibrated pixel or None plus confidence. Call reset between swims.

## Results

The selected step 600 checkpoint scored 0.876 validation F1 at confidence 0.626. Training used 2,097 frames and validation used 591. On 977 primary test frames the streaming audit reproduced all accepted locations and abstentions. Single-thread CPU recognition took 16.62 ms median and 22.23 ms p95 after ten warmup frames. Total control latency remains untested.

The candidate improved recall on five of six new swims and all six older recordings. The current tracker had zero correct sightings on two new swims, so the pooled gain depends heavily on those failures. Repeating the current frame lost 19 of 75 partial-occlusion hits in aggregate on the new swims and seven of 83 on the older ones. Real history also increased blank calls relative to repetition. The experiment does not isolate individual scale and position contributions. Only two new swims used the smaller sphere. Measure closed-loop performance and latency before enabling steering.


### Test swims

| Measure | Current tracker | Temporal | Repeated frame |
|---|---:|---:|---:|
| All visible | 274/522 (52.5%) | 482/522 (92.3%) | 437/522 (83.7%) |
| 46 cm | 43/176 (24.4%) | 166/176 (94.3%) | 144/176 (81.8%) |
| At most 5 degrees | 0/30 (0.0%) | 24/30 (80.0%) | 9/30 (30.0%) |
| Partial | 38/75 (50.7%) | 65/75 (86.7%) | 46/75 (61.3%) |
| Quarter to half | 10/32 (31.2%) | 28/32 (87.5%) | 15/32 (46.9%) |
| Small and partial | 0/16 (0.0%) | 10/16 (62.5%) | 2/16 (12.5%) |
| Heavy | 8/34 (23.5%) | 23/34 (67.6%) | 9/34 (26.5%) |
| Blank calls | 20/421 (4.8%) | 2/421 (0.5%) | 0/421 (0.0%) |
| Fully blocked calls | 5/50 (10.0%) | 1/50 (2.0%) | 0/50 (0.0%) |
| Precision | 274/321 (85.4%) | 482/492 (98.0%) | 437/461 (94.8%) |
| Within 4 degrees | 267/522 (51.1%) | 450/522 (86.2%) | 403/522 (77.2%) |

Correct visible frames by reef, current tracker then temporal head

- 82254795 had 0 and 77 of 83
- 82330448 had 74 and 87 of 93
- 82406101 had 63 and 72 of 78
- 82481754 had 43 and 89 of 93
- 82557407 had 0 and 64 of 72
- 82633060 had 94 and 93 of 103

### Historical swims

| Measure | Current tracker | Temporal | Repeated frame |
|---|---:|---:|---:|
| All visible | 287/470 (61.1%) | 399/470 (84.9%) | 362/470 (77.0%) |
| 46 cm | 52/176 (29.5%) | 133/176 (75.6%) | 119/176 (67.6%) |
| At most 5 degrees | 0/32 (0.0%) | 14/32 (43.8%) | 8/32 (25.0%) |
| Partial | 34/83 (41.0%) | 59/83 (71.1%) | 52/83 (62.7%) |
| Quarter to half | 10/29 (34.5%) | 16/29 (55.2%) | 16/29 (55.2%) |
| Small and partial | 0/15 (0.0%) | 9/15 (60.0%) | 8/15 (53.3%) |
| Heavy | 2/60 (3.3%) | 23/60 (38.3%) | 12/60 (20.0%) |
| Blank calls | 28/600 (4.7%) | 21/600 (3.5%) | 17/600 (2.8%) |
| Fully blocked calls | 2/102 (2.0%) | 0/102 (0.0%) | 0/102 (0.0%) |
| Precision | 287/362 (79.3%) | 399/429 (93.0%) | 362/392 (92.3%) |
| Within 4 degrees | 270/470 (57.4%) | 379/470 (80.6%) | 338/470 (71.9%) |

Correct visible frames by reef, current tracker then temporal head

- 73050000 had 0 and 58 of 88
- 73125653 had 70 and 75 of 77
- 73201306 had 12 and 21 of 37
- 73276959 had 52 and 75 of 88
- 73352612 had 74 and 90 of 94
- 73428265 had 79 and 80 of 86
