# Where does each eye lose useful information?

Study baseline [b57c04f](https://github.com/ssullivan/colony/tree/b57c04f). Keep the live brain, its learning rules and the four-bit cameras unchanged during diagnosis. Start with a question a fish needs to answer while swimming. **Can it recognize the same object after a small movement and still tell where it went?**

## Trace one stroke

| Per eye | What to record | What could be lost |
|---|---|---|
| [Exposure](retina.js) | 256 × 256 pixels, 16 levels, 32 KiB. Sample light immediately before quantization in the lab too. | Faint contrast, blur, clipping, occlusion |
| [Patches](retina.js) | 32 × 32 non-overlapping patches, each with normalized brightness and four inherited detail responses | Fine structure inside a patch and consistency across boundaries |
| [Projection](retina.js) | For each of 12 outputs, capture the weighted contribution of each patch, its sum and the result after tanh | Cancellation, nearly duplicate features, saturation and lost spatial layout |
| [Routing](pond.js) | Interleaved left and right features, camera source in the workspace, core observation and actual motor command | Features retained in vision but ignored elsewhere |
| [Learning](unified.js) | Gradients and changes in the 48 mixing and 12,288 projection weights, by output and eye | Learning concentrated on a few features or too little feedback |

The eyes have separate poses and focus. They share visual weights within a fish. Each of the 12 outputs mixes detail differently before summing over space. The 5,120 patch values per eye are a logical count, with responses for black patches omitted from storage. Feature counts alone cannot measure useful information.

All 24 visual features enter the camera source and also feed cortical and temporal processing. The [core observation](plastic-mind.js) starts with three pairs. The next-step target in Unified.prepare uses just the first two pairs as its direct visual targets. All 24 can still receive gradients through the workspace. Check that distinction before widening the encoder.

## First diagnostic

A small read-only check on the eight founders in the first basin of `gray-orientation` found that **a one-pixel shift changed the twelve outputs more than a 90° rotation in 286 of 2,048 comparisons (14.0%)** with detail enabled. The brightness-only control had 281 such comparisons and 64 ties. Detail eliminated the ties. Movement is useful for steering, so a large response to movement alone is ambiguous.

To repeat, use the 1440-wide headless world, a black right eye and a 2 × 8 bar at level 11 on black in the left eye. Center the bar in an 8 × 8 square starting at (120,128). Sweep the square through all 64 offsets from 0 to 7 pixels on each axis. For each orientation compare the Euclidean distance of the twelve outputs after a centered rotation with the distance after a one-pixel shift right or down. Use Retina.encode with and without the fish’s spatial weights. The repeated observations come from one seed and test synthetic patterns before learning. They cannot establish recognition or a behavioral advantage.

## Experiment order

1. **Replay identical inputs.** Start with three fresh practice seas to check instrumentation. Save a bounded sample of stereo exposures, focus, pose, and matching encoder weights before each update. Freeze the same fish for all counterfactual views. Require exact agreement with the original 24 features and motor command on unchanged replay. Check the existing [bar test](gray-check.cjs) and [camera tests](vision-check.cjs). Record outside the live worker and verify recording leaves the trajectory unchanged.
2. **Separate identity from position.** Generate matched pairs of familiar food shapes, shells and swimmers. Change one factor at a time, including object identity, position by 1–8 pixels, apparent size, depth, lighting, focus, background or occlusion. Include brightness-matched pairs and shuffles within each patch. Score object presence separately from identity on visible trials. Keep scoring labels outside the fish. Reserve unseen placements and lighting for evaluation. Exclude reserved shapes, sealed school seas and held-out visibility swims from development.
3. **Measure what survives.** At raw pixels, normalized brightness alone, all five patch channels, pre-tanh sums, final twelve and workspace readout, fit small diagnostic classifiers for identity and regressors for bearing and range. Fit separately per frozen encoder because fish have private weights. Split by whole scene sequences so adjacent frames never cross splits. Use balanced accuracy, angular error and median absolute range error. Include shuffled labels, sample-size curves and a small nonlinear probe to check ambiguous losses. A weak probe alone cannot prove information was destroyed.
4. **Test stereo and use.** Compare left alone, right alone, both, duplicated, swapped and time-mismatched eyes. Vary physical size and range independently in the shared field of view. Compare one frame with a short sequence for motion. Then silence individual features and groups in cloned swimmers before all routing branches. Measure changes in turn, thrust, focus, jaw, approach and contact. Keep memory, sampling draws and other senses fixed for one-step comparisons. Score successful approaches and harmful bites separately in longer trials.
5. **Test learning.** Compare birth, equal numbers of private updates and equal numbers of digestive lessons. Track saturation, activation variance, correlations, gradient norms and prediction errors across all twelve pairs. If the first two pairs dominate, rotate which pairs receive direct prediction targets while keeping the number of targets fixed. Compare with frozen weights and shuffled targets. Repeat across at least 24 new paired practice seeds. Report per-seed differences and paired 95% intervals. Treat the seed as the independent unit.

## Decide what to change

| First repeatable loss | First controlled comparison |
|---|---|
| Contrast missing before patching | Hold pose fixed and isolate light, range, blur and quantization |
| Patches drop shape or react strongly at boundaries | Compare current filters with overlapping filters and a small shared convolution at the same 12 outputs |
| Patches work but global projection loses location | Compare 12 global outputs with 12 arranged as four regions × three features, then test 24 and 48 with a common readout |
| Stereo helps the diagnostic decoder alone | Test local left/right matching before global pooling |
| Features retain information but behavior ignores it | Test routing and prediction targets first |

**Deliverable.** Add a paused-stroke lab view where selecting a feature shows which patches increased or decreased it, its value before and after tanh, and how muting it changes a cloned fish’s command. Show the two eyes side by side. Label contribution maps separately from measured changes in behavior.

**Release gate.** Compare the best candidate with the unchanged full brain on fresh practice seeds at equal training budgets. Require a repeatable benefit on the task that exposed the loss, check for regressions in the other tasks, and report memory per fish, encoder time, full-ocean ticks/s and p95 display interval on both desktop hosts. Use a provisional 10% throughput budget and a 20 ms p95 frame target at 60 Hz. Check a physical phone before making mobile performance claims. Keep experiments offline until the evidence supports changing the live encoder.
