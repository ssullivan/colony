# Paired regular and warped recognition

This is an offline recognition experiment on D. No policy, swimming, gaze, stereo, motor adaptation or world-model parameters are optimized. The sphere model is a new single-frame detector, separate from the existing tracker. The second stage continues the current identity-v4 reef classifier. Original weights remain in place and no new model is promoted to the default fish.

## Paired image capture

* Use isolated slot 9 in batch mode. `-PairedRecognition` renders the same deterministic pose and scene twice per camera with the sphere visible and then absent. A tapered, branching foreground occluder and natural reef geometry can block part of the target. 128 equal-area visibility rays from the left eye are offline labels. Neither camera receives a mask, range or target coordinates as input.
* The original camera renders 256². The other camera renders 1024² with 4× central magnification, a square-preserving radial warp with scale 0.25 and exponent 3, then emits 256². Both use the same left-eye calibration and blue-green G8 contract. Cameras run in separate Unreal passes with identical commands. All 1,536 blocked-ray counts matched. Reject poses with more than 75% occlusion in either view.
* There are 32 training, 6 validation and 10 test reef seeds. After screening, 804 / 146 / 250 poses remain. Each has its own background-only exposure for each camera. The test set has 116 small spheres (nominal regular-image radius 3.2–6 pixels), 113 peripheral centers (81–103 pixels from center along the dominant axis), 142 partial occlusions (25–75% blocked), 90 fully clear and 31 simultaneously small, peripheral and partly blocked. Categories overlap. Size here measures angular extent, independent of the physical diameter.
* At deployment the detector consumes only the sensor image. Each exposure is pooled to 128² and the detector produces a 32² score map. The highest-scoring point is mapped through the camera calibration. A success needs both a score above the validation threshold and an angular error at most 4°. The per-camera threshold is the upper 95th percentile of target-absent validation maxima. This can give more or fewer than 5% false alarms on unseen reefs. Even the single-camera models receive this calibration on the other camera. Training gradients use only their designated inputs.

## Detector arms

All arms start from scratch for each of three seeds (337, 451 and 682) with 360 AdamW steps, 32 images per batch, matched scenes, horizontal reflections, brightness/contrast jitter and identical learning rate schedules. Each update uses eight unique scenes with and without the target. A and B repeat their one camera under independent intensity perturbations. C gets regular and warped examples through one shared model with independent detection losses. D and E use separate first convolution and normalization branches followed by shared features and a shared detector. This adds 216 trainable parameters. D and E align corresponding local features across the view pair with symmetric contrastive loss. E also perturbs the normalized lens sampling grid with an independently sampled radial coefficient from −0.11 to 0.17 and numerically inverts that distortion for training labels. A single view suffices at inference.

The initial hardest-negative pilot collapsed to nearly constant scores. Those pilots are segregated under initial-hard-negatives and excluded from the comparison. All reported arms use the same corrected dense focal objective with explicit loss on the counterfactual background at the target location. The pilot's poor test behavior informed this correction, so these results are exploratory. Model and seed selection for the corrected comparison use average validation recall across the two cameras.

## Reef classifier

The `-PairSpecimens` worker renders branching coral, plate coral, sea fans, boulders and rock arches. All classes share the same randomized camera positions, occluder placements, backgrounds, distances and exposures within each group. The offline crop uses a 145 cm window projected around a supplied center. The warped crop uses its bounding square in raw retinal coordinates. Both crops are resized to 64². This evaluates recognition given a proposal. It does not estimate the performance of the live proposal generator.

The 19 geometry seeds use identifiers 10–19 for training, 26–28 for validation and 34–39 for testing with eight combinations of range, eccentricity and branch placement each. Far views are at 359–427 cm, near views at 199–246 cm. Peripheral offsets are 73–82 regular pixels. Partial here denotes the presence of the foreground fork, not a measured percentage of each irregular mesh. Neutral specimen materials and varied exposures are used. This does not repeat the entire appearance experiment. Vent chimneys and kelp train rejection. Tubes, tires and broken trunks are unseen test families.

Exclude whole matched groups if two kinds differ by more than five gray levels at fewer than 20 pixels on either camera. This removes 52 potentially ambiguous crops per camera, leaving 539 / 161 / 360. Test has 45 examples per class including 135 unfamiliar examples. All classifier arms are compared on exactly the same raw crop pairs. The current model had previously been used with calibrated angular crops, so its raw warped score measures transfer to the new input convention.

Mixed and paired continuations start from the same identity-v4 weights. Each gets 12 epochs with the same augmentation and supervision for the five known classes and rejection on unfamiliar crops. The paired continuation has a separate first block and aligns instance embeddings across cameras. The validation criterion balances top-1 accuracy, correct accepted predictions and unfamiliar-object false acceptance. Thresholds use the validation 10th percentile of known confidence with the existing 0.80 operational floor. Each seed retains its validation-selected epoch. The standalone paired.pt contains regular and warped state dictionaries. ReefObserver selects the second dictionary for native retinal crops when provided this package. Original packages keep the old crop path.

## Reproduction

Use fresh capture and classifier output directories for new experiments. The detector runner resumes complete per-seed checkpoints. If the dataset changes, use a fresh output directory. The worker projects share slot 9 and must finish capturing sequentially. The powershell examples assume the project .venv, Unreal and the original identity checkpoint are installed.

```powershell
.\build.cmd
.\build-school.ps1
$py = '.venv\Scripts\python.exe'
& $py python/paired_capture.py python/runs/paired-1
& $py python/paired_detector.py python/runs/paired-1 python/runs/paired-detector-1 --steps 360 --threads 4
& $py python/paired_report.py python/runs/paired-detector-1
& $py python/paired_inference.py python/runs/fovea-eval-1798434410544879000 python/runs/paired-detector-1
& $py python/paired_specimens.py python/runs/paired-reef-1
& $py python/paired_classifier.py python/runs/paired-reef-1 python/runs/paired-classifier-1
& $py python/paired_report.py python/runs/paired-classifier-1 --classifier
& $py python/paired_visuals.py python/runs/paired-1 Local/paired-eyes.png
& $py python/paired_visuals.py python/runs/paired-reef-1 Local/paired-reef.png --reef
$env:OMP_NUM_THREADS=1
$env:COLONY_EYE_TEST='Local/optics2'
& $py -m unittest discover -s python -p 'test_*.py'
```

The optional recorded-swim evaluation uses prior raw camera sequences from [the native study](NATIVE_RETINA.md). Its offline bearing is measured between the eyes while the detector sees the left eye, so close-range alignment has a parallax error. It only scores visible frames with at least half the disk unblocked. It cannot measure closed-loop navigation success. The optional GPU tests use the original chart captures described in [the optical study](RETINA.md).

## Measured results

Each detector row averages three initializations. Scores are percentages. Overall, small, outer, partial and combined require both confidence and a bearing within 4 degrees. Combined is the 31-frame intersection. Location only ignores confidence. The last column is the false alarm rate on blank views. SD is the population standard deviation of overall recall across seeds in percentage points.

| Model | Camera | Overall | SD | Small | Outer | Partial | Combined | Location only | False alarms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | uniform | 22.1 | 3.4 | 4.9 | 18.3 | 15.0 | 6.5 | 38.5 | 4.5 |
| A | warped | 14.7 | 4.2 | 12.1 | 2.7 | 11.0 | 1.1 | 25.5 | 16.3 |
| B | uniform | 16.5 | 1.2 | 1.1 | 10.6 | 12.4 | 1.1 | 29.2 | 1.1 |
| B | warped | 16.0 | 1.8 | 7.8 | 9.4 | 15.3 | 0.0 | 37.6 | 1.5 |
| C | uniform | 33.5 | 2.1 | 9.5 | 31.3 | 27.2 | 15.1 | 40.3 | 16.8 |
| C | warped | 21.9 | 1.4 | 14.1 | 11.5 | 20.4 | 1.1 | 37.2 | 8.5 |
| D | uniform | 15.7 | 2.5 | 3.2 | 12.4 | 8.7 | 5.4 | 27.3 | 25.1 |
| D | warped | 8.8 | 10.0 | 4.9 | 4.7 | 6.8 | 1.1 | 36.3 | 0.8 |
| E | uniform | 16.0 | 0.9 | 5.5 | 17.1 | 9.2 | 8.6 | 30.7 | 11.1 |
| E | warped | 11.5 | 6.4 | 6.0 | 9.4 | 9.2 | 3.2 | 27.7 | 13.3 |

Validation selected C-451 across both cameras. Test performance on the six previously recorded swims is given below. These frames are temporally correlated and adjacent frames can contain almost identical views.

| Arm | Visible frames | Accepted correct % | Accepted wrong % | Abstained % |
|---|---:|---:|---:|---:|
| A | 470 | 10.0 | 19.0 | 71.0 |
| B | 470 | 5.4 | 21.9 | 72.7 |
| C | 470 | 8.9 | 17.9 | 73.2 |
| D | 470 | 4.0 | 10.9 | 85.1 |
| E | 470 | 4.9 | 17.6 | 77.5 |

### Reef classification

Known-class top-1 accuracy uses all 225 known test crops per projection. Correct accepted is the percentage of known crops both classified correctly and accepted. Unknown accepted is the percentage of the 135 unfamiliar crops given a known label. Lower is better for this last metric. Mixed and paired rows average three seeds. Selected is the validation winner paired-682 among the paired continuations.

| Classifier | Camera | Top-1 | Distant | Outer | Branch present | Correct accepted | Unknown accepted |
|---|---|---:|---:|---:|---:|---:|---:|
| current | uniform | 53.3 | 52.4 | 49.5 | 42.5 | 22.2 | 14.1 |
| current | warped | 30.7 | 25.7 | 22.9 | 26.7 | 9.8 | 13.3 |
| mixed | uniform | 68.1 | 63.2 | 64.1 | 58.1 | 22.5 | 3.0 |
| mixed | warped | 39.0 | 33.0 | 27.0 | 33.1 | 7.1 | 4.0 |
| paired | uniform | 69.0 | 66.7 | 64.4 | 57.5 | 24.0 | 4.0 |
| paired | warped | 40.0 | 32.7 | 27.3 | 35.0 | 7.1 | 4.4 |
| selected | uniform | 68.4 | 65.7 | 63.8 | 57.5 | 24.9 | 3.7 |
| selected | warped | 38.7 | 30.5 | 25.7 | 34.2 | 6.7 | 5.2 |

## Interpretation

Mixed training gave the best thresholded detection results on both cameras for all three main challenge slices. At the intersection of all three challenges, warped-camera recall was 1.1% for mixed and 3.2% for paired with lens variation. These 31 scenes remain difficult. The paired detector had 36.3% location-only accuracy on warped views compared with 37.2% for mixed. After the threshold the gap was much larger. Differences in confidence transfer and false alarms are material. The recorded-swim replay was weak for every detector and did not replicate the static ranking. Do not replace the existing tracker with these single-frame models.

Paired classifier continuation improved raw top-1 accuracy and rejected more unfamiliar objects than the previous classifier. Its advantage over mixed continuation was roughly one percentage point. The confidence floor suppressed more correct warped predictions too. Revisit that tradeoff using independent calibration reefs before using labels to steer the fish. To reproduce the selected weights load python/runs/paired-classifier-1/paired.pt with ReefObserver or python/runs/paired-detector-1/C-451.pt with paired_inference.Recognizer.
