# Multi-view reef object recognition

**Status** — Pilot and expanded recognition comparison complete. The larger collection and full-frame experiments remain planned.

## Expanded recognition comparison

Use the original pilot samples and recognition-model-v1/best.pt unchanged. From the project root run the following in the same environment as the pilot.

```powershell
.\build-school.ps1
.venv\Scripts\python python/capture_recognition.py python/runs/recognition-expanded --expanded
.venv\Scripts\python python/expand_recognition.py
.venv\Scripts\python python/recognition_diagnostics.py python/runs/recognition-expanded Local/recognition-expanded.png --contrast
```

This second round adds 116 synthetic specimens with 32 views each. Known families gain ten training, two validation and four test geometries each. Chimney and kelp examples teach the head to assign diffuse probabilities to auxiliary negatives. Tube clusters, tires and broken trunks are entirely excluded from optimization and model selection. They each contribute four unfamiliar test geometries. These are shape approximations with shared neutral material. See [surface appearance research](REEF_APPEARANCE.md).

The new camera distances are 165 and 265 cm along the optical bench's forward axis. Half the poses use 50–65° positive or negative elevation. Validation and test use different azimuth offsets except for the common frontal reference. Each geometry index and distance uses a shared background across families. Random displacement reaches 36 cm per axis and gain ranges from 0.72 to 1.29. There is no color input or mask channel. Both runs use the same pilot visibility filter, normalization and left-eye crop.

The new model starts from the pilot weights with a fresh AdamW optimizer and replays old training crops alongside the new ones. Each update draws three identities per known type and two per auxiliary family, with four views per identity. The loss combines classification, supervised contrastive learning and a uniform target on auxiliary negatives. Validation selects the epoch with 60% weight on classification accuracy, 25% on identity top-1 and 15% on auxiliary rejection. The maximum probability threshold targets at least 90% known validation acceptance.

The comparison reloads both checkpoints after selection. The original evaluation retains the ten-reference gallery. If a frontal exposure is clipped, the closest valid near angle is chosen by pose alone. This affected one validation and one test structure. The expanded evaluation compares far queries with 20 near references, four individuals per known type. Accuracy is measured before rejection. Report both saved thresholds and thresholds calibrated individually on the same expanded validation set. The paired interval resamples four whole test geometries per known type with replacement. Four geometries per type still give a limited estimate. This experiment changes training data and objective together. It does not isolate their individual effects.

## Reproduce the pilot

Run in PowerShell from the project root with slot 9 free and a fresh model output directory.

```powershell
.\build-school.ps1
.venv\Scripts\python python/capture_recognition.py python/runs/recognition-pilot
.venv\Scripts\python python/train_recognition.py python/runs/recognition-pilot python/runs/recognition-model-v1
.venv\Scripts\python python/recognition_sheet.py python/runs/recognition-pilot Local/recognition-pilot.png 4
```

The pilot rotates each mesh through 12 azimuths and three elevations at 155 and 240 cm with random offsets and gain. The reef seed is shared across classes for each geometry index and distance. Indices 0–2 train the encoder. Index 3 selects the epoch on known-class accuracy and calibrates a maximum softmax threshold for at least 90% known acceptance. Index 4 tests the selected model. Tube clusters appear only in validation and test. The independent optimizer sees a standardized 64 × 64 grayscale crop of the left eye, with jitter and retained background. The right eye is archived. The offline mask only locates the crop and filters tiny or clipped views.

The retrieval gallery has one frontal near view from each validation and test structure of known type. Each far test query competes against ten references, including one other structure of the same class. Angle bins describe nominal rotation without translation offsets. The thumbnail comparison uses normalized 16 × 16 pooled crops and cosine similarity. Reported classification scores precede confidence rejection. This pilot has one test geometry per type and simplified synthetic surfaces. Test frames from the same object are correlated. Empty scenes, sphere distractors, occlusion sequences, full-frame detection and closed-loop navigation remain untested here.

## What the fish should learn

1. Recognize a type of object from different sides, above, below and at different distances.
2. Recognize the same individual structure after moving around it or losing sight of it. A similar neighboring coral should be a hard test.
3. Say unknown when the image lacks enough evidence. Distinguish a familiar type with unfamiliar identity from an unfamiliar type.

The current 11 × 11 descriptor matches local surfaces for depth and fixation. A whole branching colony can look different from opposite sides even when no surface patch remains visible. Train a separate object encoder with a wider field of view. Leave the local descriptor and the existing sphere recognition path unchanged.

## First dataset

| Label | Variations and difficult examples |
|---|---|
| Branching coral | Sparse and dense growth, forks, silhouettes behind other branches |
| Plate coral | Single and stacked shelves, undersides, thin edge-on views |
| Sea fan | Different spreads and orientations, edge-on fans beside branches |
| Boulder or outcrop | Smooth and rough rock, overgrowth, similar adjacent rocks |
| Rock arch | Vary span and opening, include side views where the opening disappears |

Use water, sand, shadows and cropped textures as background negatives. Include the navigation sphere as a distractor. Reserve a separate unfamiliar structure family for rejection tests once assets are available. Label one coherent colony or rock structure per identity. Keep attached coral and its supporting rock separate. Give ambiguous fragments an ignore label rather than forcing a class. The current Unreal generator groups fans and branches under CoralBranch and emits some rocks in batches. Assign stable per-instance IDs before mesh batching or render separate masks in the capture worker. Check a contact sheet of masks before collecting at scale.

### Proposed capture budget

- Pilot with five distinct geometries per class. Inspect silhouettes, mask boundaries, visibility and accidental shortcuts before scaling up.
- Expand to 40 geometries per class, 12 azimuths at 30° intervals, five elevations (−45°, −20°, 0°, 20°, 45°), three distance bands and two lighting or water conditions. This gives 72,000 nominal stereo pairs before visibility filtering. Keep rejected-view counts. Sample collision-free camera positions and skip impossible views beneath the seabed.
- Use the fish's calibrated 256 × 256, 8-bit monochrome eyes. Vary lighting, haze, visual contrast, texture, scale, background and neighboring objects independently of identity. Preserve narrow branches. Include views where the object enters the periphery and short passes with partial and complete occlusions.
- Capture ground-truth masks, persistent ID, class, pose, visibility and seed in offline sidecars only. No privileged state enters the encoder. Keep the left and right images together. Treat a stereo pair as one example.
- Split at generation time into 28 train, six validation and six test geometries per class. Keep parent mesh families, reef layouts, near-duplicate geometry and all views of one instance in one split. Reserve additional intermediate angles and unseen textures for evaluation. Use validation to set rejection thresholds and leave the test set untouched until selection.

## Train recognition only

Start with image crops from the offline masks and jitter the boxes with surrounding context. Never supply the mask or silhouette as an input. Train a compact convolutional encoder with a normalized 64-value identity embedding and a class head. Use supervised classification and a contrastive loss. Pair different views of the same structure and deliberately include different structures of the same class in each batch. Do not use training IDs as the only classification objective.

Progress from 15–45° view differences to larger rotations, changes in distance, clutter and occlusion. Treat views with no visible evidence as unknown. Test opposite-side recognition separately. If crops work, train a proposal or segmentation head inside this same recognition module and repeat the evaluation on full images. Report both results so perfect offline crops cannot hide detection failures.

Run an independent training entry point and save a standalone recognition checkpoint. Restrict optimizer parameters to the new encoder and its heads. Keep existing sensor processing, local descriptor, depth, odometry, map, eye/fin controller, sphere tracker, world model, navigation and motor weights frozen. Disable online learning and planner feedback. Verify hashes of existing checkpoints before and after, and confirm frozen buffers and parameters are unchanged. No navigation reward or driving loss participates.

## How to decide whether it worked

| Question | Evaluation |
|---|---|
| What kind of object is this? | Per-class precision and recall, macro F1 and confusion matrix on unseen geometries |
| Is it the same colony? | Top-1 retrieval and mean average precision using a gallery of unseen individuals, including same-class neighbors |
| Does the viewing angle matter? | Report separately for 0–30°, 30–60°, 60–90°, 90–135° and 135–180° with counts |
| Can it recover after occlusion? | Correct reidentifications, identity switches and false matches per pass, split by occlusion and gap length |
| Does it know when it is unsure? | False acceptance of unseen objects and empty scenes at a fixed known-object recall |
| Does it fit the robot budget? | Memory size and median and p95 latency per frame on an otherwise idle machine, then combined with frozen perception against the 51 ms control target |

Compare against raw normalized patches, pooled frozen descriptors and an identical encoder trained on frontal views alone. Use equal training budgets. Bootstrap differences by held-out geometry, never by individual frame. Prioritize better large-angle retrieval without increasing false matches. Review side-by-side examples of nearest matches, mistakes and rejected views.

After evaluation, run in observation-only mode on recorded swims. Show the fish's view, predicted class and confidence, nearest remembered example and identity history. Confirm the same actions as the original fish with recognition disconnected. Connecting identities to the cognitive map or planner is a separate future experiment.

## Expansion beyond the pilot

Use the [underwater field guide](REEF_OBJECT_FIELD_GUIDE.md) for shape cues and photo references. Keep the 72,000-pair budget scoped to the first five labels. Build the expansion as separate packs. Each pack starts with a visual review of five geometries per form from front, side, oblique, top and partially hidden views. Reject instances that become identifiable only by material or background.

| Pack | Positive examples | Hard comparisons |
|---|---|---|
| Living reef | Slender, broad and table-like branches, domes, ridges, plates, fans, tube and barrel sponges | Coral dome vs rock, plate vs ledge, fan vs branching coral, sponge vs chimney |
| Seafloor geology | Boulder fields, ledges, overhangs, arches, cracks, pillow lava, vent chimneys and diffuse vent areas | Natural arch vs hull opening, chimney cluster vs sponge tubes, mineral mound vs rubble |
| Submerged wood and vegetation | Fallen logs, root tangles, standing trunks, kelp stands | Broken tree crown vs coral, root vs beam, swaying kelp vs a rigid structure |
| Wrecks and artificial reefs | Upright and capsized hulls, frames, portholes, propellers, cars, wheel arches, windows and tires | Broken ribs vs branches, car window vs porthole, concrete tunnel vs arch |

**Separate appearance from function.** Track instance, parent structure, visible part, condition, visibility and habitat independently. A sponge growing on a car has its own ID. A window belongs to the car and can be an opening even when blocked behind it. Mark plumes, suspended sediment and bubbles separately from the emitting structure. Never use a class label to declare a gap safe.

**Evaluate shortcuts.** Keep a plausible habitat test with reef, volcanic, lake and wreck scenes separate from a controlled test that changes background and lighting while keeping geometry fixed. Include active and inactive chimneys. Give each habitat its own negative examples. Assess unknown rejection on whole families held out before expansion, then retire those unknown-test scores once training includes the family. Include heavy encrustation, partial burial, repeated instances and crops too small to identify. Score visible shape separately from semantic class and exact identity. Report mistakes for each confusable pair and viewpoint band.

### Candidate reference collections

- Inspect [Smithsonian coral shape and structure models](https://3d.si.edu/corals/shape-structure) from multiple angles to guide geometry design.
- Review the [NOAA Pewabic photomosaic and wreck photographs](https://thunderbay.noaa.gov/shipwrecks/pewabic.html) at whole-hull and individual-part scales.
- Explore [MBARI's FathomNet overview](https://www.mbari.org/data/fathomnet/) for curated real-world underwater imagery to test transfer after simulation.

Record source, creator, license, attribution and allowed uses per asset before acquiring any training material. Keep reconstructions and photos of the same real structure in the same split. Reference links alone do not imply a right to redistribute or train on a file. No external assets have been imported.
