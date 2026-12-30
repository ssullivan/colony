# Dragonfly interception research

## What has been mapped

The literature search located regional reconstructions and cell-level studies. It did not locate an openly available whole-brain dragonfly connectome resolving every synapse. A good place to start is [Figure 1 of the BSTMD1 study](https://www.frontiersin.org/journals/neural-circuits/articles/10.3389/fncir.2021.684872/full#F1), which places the reconstructed binocular target-tracking neuron within the brain.

* In [CSTMD1 recordings](https://pmc.ncbi.nlm.nih.gov/articles/PMC5526664/), sensitivity increased ahead of an observed target. During a brief simulated occlusion, the region of enhanced sensitivity continued along its expected trajectory and broadened.
* [Experiments with competing trajectories](https://www.nature.com/articles/s42003-022-03798-8) suggest that more than one possible path can remain represented while attention selects a target.
* [Free-flight measurements](https://www.nature.com/articles/nature14045) support predictions of both prey motion and the dragonfly's own dynamics. Tracking with the head can coexist with steering the body toward interception.
* [Descending neurons](https://pmc.ncbi.nlm.nih.gov/articles/PMC3545807/) collectively represent motion direction. A [wireless recording preprint](https://www.janelia.org/publication/wireless-recordings-from-dragonfly-target-detecting-neurons-during-prey-interception) reports limited activity during hunts and proposes a role in gaze stabilization and responses to unexpected motion. A directional response alone does not establish which neurons drive steering in flight.

## A test for Colony

This is an engineering hypothesis. Keep the current controller as a frozen comparison. Project a target estimate into each retina after compensating for expected body translation, rotation and measured eye pose. Apply a modest local boost to visual evidence near that prediction. Expand the search region as uncertainty grows. Carry a second plausible trajectory around corners. Require a fresh visual match before declaring reacquisition. Keep steering and gaze separate so the body can clear coral while the eyes search ahead.

Compare on identical sensory histories first, then paired live reefs. Measure false locks, reacquisition delay, clean catches, collisions and control p95 under one-level pixel changes, abrupt turns, changes in acceleration and brief coral occlusions. No dragonfly-inspired mechanism was inserted in the reported training run.

## Proposed implementation

1. In Interceptor.measure in python/interceptor.py, use Movement.paths at the elapsed time since the last measurement. Transform each of the four world positions into both eyes using the odometry pose, stereo offsets and calibrated camera orientations. Use rectified pixel coordinates for RimNet. Keep the short prediction used to match an observation separate from the longer lead for steering.
2. Replace the fixed constant-velocity matching penalty with a bounded, uncertainty-weighted score over those four projections. Three peaks per eye give at most 36 stereo-pair to trajectory comparisons. Keep a global candidate independent of the predicted location, retain the raw confidence and stereo checks, and prevent predictions from counting as new observations.
3. During occlusion, broaden the search and reduce the prior. A monocular cue may direct gaze but cannot update depth or pulse phase. Require new binocular measurements to re-engage pursuit. Keep the 700 ms fallback. Test a second short-lived identity hypothesis separately.
4. For a torus, sample the rim for depth. The center can show the background. Estimate the outer contour for both target shapes and keep radial variation separate from range changes. Use measured radii for the timing policy.
5. In Fish.look, test a small predicted gaze correction after interception.update and before stable_gaze. Honor escape, inspection and fixation. Leave directional_policy.reference and world.plan unchanged in the first trial.

First log alternative rankings without controlling the fish. Then compare baseline, ranking only, ranking plus gaze and finally the alternate hypothesis. Swap shapes on each reef, include abrupt changes in direction, and measure heading error at reappearance, time to reacquire and unsafe false locks. A proposed initial target is under 1 ms extra p95 for ranking with total control p95 under 80 ms. Neither cost has been measured yet.
