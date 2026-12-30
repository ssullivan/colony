# Recognizing the same reef structure after its appearance changes

**Status** Recognition comparison completed. The classifier is available in navigation as a frozen observer. Persistent landmark use has not passed the gate.

## Completed experiment and navigation handoff

The paired study in python/identity_study.py resumes v3 on 1,116 accepted training views, each rendered four ways. The cached training captures use shared appearance seeds per distance, with split-specific held-out seeds for validation and confirmation. Patterns and growth vary between distance bands. This controls identity-specific paint, although illumination, background and distance are still partially coupled. Randomized appearances are deliberately more uniform across categories than natural habitats.

Runs B, C and D each used seeds 337, 451 and 682 with 144 optimizer updates apiece. B uses randomized treatments. C synchronizes the four treatments across neighbors and adds a hardest same-type negative margin. D also splits the identity projection from classification and adds a consistency term between appearances of the same view. All batches draw distinct pose records per individual. Validation weights are 50% changed-condition identity, 15% unchanged identity, 25% mean classification accuracy and a 10% penalty for accepting unfamiliar validation families. The best mean variant and its best validation seed selected D-337 before confirmation.

The confirmation panel has 20 unseen known-type specimens and 12 unfamiliar ones. It varies sun direction and haze across poses and shares the reef between all individuals at each pose. Compare the 12 off-diagonal cells of the 4 × 4 table. There are 160 far known views per cell, with four individuals of each type in memory. The effective sample size is much smaller than the frame count. Bootstrap whole individuals within each type. Results and examples are in python/runs/identity-v4. The historical test remains separate.

### Reproduction

Run in PowerShell from the project root after the v3 materials experiment. The capture uses slot 9. Existing capture files and trained candidates are reused. Use a clean experiment directory when changing the protocol.

```powershell
.\build-school.ps1
.venv\Scripts\python python/capture_surfaces.py python/runs/identity-confirm --fresh
.venv\Scripts\python python/identity_study.py
.venv\Scripts\python python/identity_report.py --package python/runs/school-1798426065413559500/latest.pt
.venv\Scripts\python python/eval_fovea.py python/runs/identity-v4/navigation-observer.pt --learned-only --swim-crossing --first 488915021 --count 4
```

Packaging writes a new file and refuses to overwrite an existing package. The bundled checkpoint runs a frozen observer on every third tick with enough static stereo support. It chooses a near cluster using disparity-derived points, projects an approximate crop and reports a class only at confidence of at least 0.8. Labels are hypotheses about partial structures. There are no independent per-object labels in the free-swimming traces. Use --reef-weights with the standalone best.pt to add it to an existing stereo checkpoint in school.py or eval_fovea.py. The school runner carries the frozen state forward when saving.

Optional --reef-assist is a separate class-only experiment. It can add a small trajectory cost only for a repeated confident label at a consistent estimated position near a path with low geometric clearance. It never declares openings safe, writes landmark IDs or overrides adaptive control. Leave it off for observation. Identity failed the offline gate. The labeled occlusion, substitution and never-return tests remain deferred, and sphere crossings cannot establish reef identity persistence.

### Calibration limitation

The score for identity is cosine similarity plus the margin over the runner-up. Removing each true gallery entry calibrates a 95th percentile cutoff on the remaining validation choices. The validation gallery has ten entries versus twenty at test. Both models abstained on all changed-appearance single-reference trials on fresh structures. Zero false matches in this case provide no evidence of useful recognition. Recalibrate with equally sized disjoint galleries before relying on thresholded matches.

## Where we are

On the combined color and texture test, v3 classified 85.8% of known crops correctly. It picked the right individual from 20 references on 21.3% of far views. At its saved threshold it accepted 60.9% of unfamiliar views as familiar types. Those are three different tasks. The previous gallery and query used the same surface condition. Measure cross-appearance identity performance before setting a baseline for that task.

Two shortcuts need controls. In reef_materials.py the palette and noise seed depend on the specimen ID. The expanded captures also share reef seeds by identity index and distance. Both can provide clues unrelated to a landmark's shape.

## 1. Measure the frozen model first

- Keep v3 and v2b read-only. Start with the 1,856 existing captures on D. Put temporary files and caches on D and check available disk space before another Unreal run.
- Build a 4 × 4 table for neutral, color, texture and combined appearances. Each row is the appearance stored in memory. Each column is the appearance seen later. Use the same near reference and far queries across models, including the same fallback for clipped references. Separate the 12 changed-condition cells from the four unchanged cells. Record top-1 identity, mean reciprocal rank and sample counts.
- Test three distinct decisions. Can the fish name the type? Can it match a particular known individual? Can it decline a match when the right individual is absent? For the last test, remove the correct reference but keep same-type neighbors. Separately test completely unfamiliar families such as tires, tubes and trunks.

## 2. Break the link between appearance and identity

- Add explicit appearance seeds independent of geometry ID. Render several palettes, patterns and patchy growth levels per mesh. Reuse each appearance on different individuals, including similar neighbors. Hold out complete pattern seeds and palette combinations for evaluation.
- Vary one factor at a time, then combine changes. Start with cached surfaces. Capture new Unreal lighting directions, haze, occluders and randomized reef backgrounds separately. Changing camera gain alone does not reproduce moving shadows. Keep a paired subset with fixed geometry, pose and background.
- Preserve geometry splits and reserve fresh test specimens and reef seeds for confirmation. Keep continuous passes in a single split. Use the existing test set for historical comparisons only. Audit crops, clipping, contrast and background-only recognition before scaling up.

## 3. Train only the recognition component

Use the same 64 × 64 monochrome crop pipeline. Masks locate training crops offline. No ID, pose, mask, material, range or reef seed enters the network. Hash all existing checkpoints before and after. Keep the navigation, mapping, sphere tracking, eye, fin and adaptive motor systems frozen.

| Run | Change | Question |
|---|---|---|
| A | Frozen v3 | How much does a surface change hurt? |
| B | Resume v3 with randomized surfaces and the existing objective | How much does data diversity help? |
| C | Add deliberate cross-view positive pairs and same-type negatives wearing the same surface | Does the embedding distinguish geometry? |
| D | If C still confuses neighbors, add a separate shape embedding head with a lightly weighted consistency loss across appearances | Does separating type and instance features help? |

Use equal updates, the same initialization and three paired random seeds for trained variants. Sample positives from different camera poses so duplicated frames cannot solve the task. Keep the class and unfamiliar-family losses. Select on validation only. Compare single-reference retrieval first, then separately measure a memory with three reference angles per landmark.

## 4. Calibrate uncertainty and decide

- Calibrate type confidence on validation for 90% known-type acceptance. Independently calibrate identity similarity and the gap between the best two matches using present and absent landmarks. Report the fraction of correct matches retained at a fixed 5% absent-landmark false-match rate. Report actual test operating points as well as saved-threshold results.
- Proposed promotion targets are a gain of at least 10 percentage points over frozen v3 on changed-appearance top-1, at most a two-point drop in combined classification and unchanged-appearance identity, and lower unfamiliar-family acceptance under matched calibration. Reject candidates that increase false landmark matches at matched true-match recall. Report paired 95% intervals by whole geometry and variation across training seeds. If uncertain, expand held-out geometry before deciding.
- Export the 4 × 4 comparison, per-family errors and side-by-side examples of reference, changed view, closest wrong neighbor and rejection. Include steep and opposite-side views. Report full-frame latency separately from crop inference.

## 5. Check persistence on recorded swims

After the offline gate, replay passes where a landmark disappears behind coral and returns under different lighting. Include lookalike substitutions and passes where it never returns. Measure correct reacquisition, time to match, identity switches and false matches by gap length. Repeat with image-derived proposals to expose localization errors. Run observation-only and verify identical control commands and combined p95 latency within 51 ms. Any map writes or planner integration require a separate experiment.
