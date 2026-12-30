# Confidence-based stereo boundary selection

The baseline (V) is the [previous full-resolution fish](BOUNDARY_RESULTS.md), including its trained world, frozen RimNet and learned BoundaryNet. The comparison fish (H) continues that world with a confidence selector over learned and geometric outlines. This is a paired comparison of two complete controllers after training. The same-frame replay isolates boundary selection from differences in the swims.

## Sensor path

[Acquisition](python/interceptor.py) still uses the calibrated 256 × 256 image from each warped eye. It keeps the existing scale handoff at 36 and 26 pixels and the sustained-loss search. The new selector runs on the full grid at either coarse detection scale. After stereo association, the same two coarse boxes initialize both fits.

* [BoundaryNet](python/boundary.py) returns the learned outer rim and the strength and coverage of the supported rays.
* [Geometric fitting](python/surface_aim.py) follows the outermost contrast on 48 directions and trims circle outliers. Its support reflects both inlier coverage and radial residual. Each method must supply two valid disks with consistent radii, vertical position and disparity.
* [The selector](python/hybrid.py) estimates a probability for each available stereo pair. Its nine inputs are method, fit support, edge contrast, edge isolation, relative left-right radius difference, vertical difference, center correction, size correction and log size. Contrast and isolation use the weaker eye. It gets no target identity, environment type, motion mode or simulator coordinates.
* The higher confidence wins when it reaches 0.55. Both eyes use the same method. As in V, half the center correction and all of the new radius feed tracking and stereo. When neither fit is convincing, the fish keeps the coarse observation and skips estimating a new surface normal from that image. It can still extrapolate a previous patch observation.
* The replay draws coarse boxes in gold, learned outlines in aqua and geometric fits in pink. The hybrid readout shows the selected confidence. The earlier controller continues to show its raw rim support, which has a different meaning.

## Calibration

The [offline trainer](python/train_hybrid.py) fits a regularized logistic model. A success requires both centers and both apparent radii to be within 3 pixels of the calibrated projected labels. The training target is an approximation to the outer rim. It does not model the exact silhouette of a tilted torus. Projected labels come from completed simulations and are never passed to the controller.

The first calibration used 882 valid stereo fits from the earlier rotating and pulsating replays. Its mean squared probability error on held-out swims was 0.1007, slightly worse than the 0.0996 constant-prevalence reference. We added six archived reef sets including spheres and toruses, using their original top proposals and eye poses. Across 36 seeds this gave 1,375 learned and 841 geometric fits. Of these, 1,761 satisfied the 3-pixel rule. Error fell to 0.0798 compared with 0.1632 for a constant probability on this expanded dataset. Each calibration fold excludes a whole seed. The reference uses the overall success fraction. Only the second selector is used in the resumed fish.

## Navigation training and evaluation

[School](python/school.py) continued the previous world and optimizer for 860 pursuit steps, 430 at minimum pulse radius and 430 at medium pulse radius. The detector and confidence coefficients stayed frozen. This continues predictive training. It does not directly retrain the contact timing network or train specifically on the spinning mark.

The three stages added 402, 187 and 187 world updates (44,747 to 45,523). Before the motion filter, the training log recorded 210 learned choices, 64 geometric choices and 452 fallbacks across 726 matched proposals. We reloaded all three stages and verified that the boundary weights and mapping reliability weights were unchanged. The final hybrid's additional navigation seeds and the selector's 36 calibration seeds are excluded from evaluation.

[Open-water and reef trials](python/propulsion_trial.py) alternate V then H and H then V. Both fish run the same adaptive propulsion, course and adaptive planner, gap-only memory and gaze logic, with no OpenCV. They use the same frozen coarse and boundary weights. Each arm uses its own world. The [scorer](python/propulsion_report.py) checks the realized worker path, target, layout and water settings before aggregation. This is a fresh panel, so use the paired V scores here rather than comparing H against the results on last study's seeds.

* **Moving** uses the same eight paths in clear water and among coral. Spheres loop at two speeds, accelerate, decelerate and zigzag. Toruses loop, accelerate or follow a rectangle. The deadline is 10.75 seconds.
* **Rotating** uses eight fixed-center marked spheres, two spin axes, both directions and periods of 3 or 6 seconds. The deadline is 16.75 seconds. The first surface impact must be within 25.71° of the center of the dark patch.
* **Pulsating** uses one open and two reef blocks. Each tests the minimum radius (20 cm) followed by medium (31.25 cm). The first physical touch must be within 0.001 cm for roundoff by 10.75 seconds. Later contact during the same approach cannot rescue a miss.

We measure control time through first contact or timeout, excluding the Unreal step. The 80 ms budget applies to p95. Lock requires three consecutive body-relative observations within 50 cm of the logged target vector. Errors are frame-weighted and computed on accepted observations. The controllers can see different views, particularly when one reaches the sphere sooner. Repeated paths and adjacent frames are correlated.

## Paired results

| Task | Previous full resolution (V) | Hybrid after training (H) | H gains / losses | V p95 | H p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moving in open water | 6/8 | 8/8 | 2 / 0 | 78.11 ms | 81.67 ms |
| Moving among coral | 5/8 | 6/8 | 1 / 0 | 73.03 ms | 79.21 ms |
| All moving | 11/16 | 14/16 | 3 / 0 | 75.50 ms | 80.54 ms |
| Rotating mark | 1/8 | 0/8 | 0 / 1 | 72.77 ms | 71.04 ms |
| Pulsating at requested size | 0/6 | 0/6 | 0 / 0 | 60.95 ms | 74.01 ms |
| All objectives | 12/30 | 14/30 | 3 / 1 | 73.17 ms | 76.44 ms |

**Decision.** Keep the hybrid available for experiments and retain the previous default. The moving gains merit another trial. Rotation regressed, the exact pulse objective remains unsolved and moving p95 narrowly exceeded 80 ms. We tested only a small panel. The paired comparison includes both boundary selection and 776 more world-model updates, so it cannot isolate their separate effects on navigation.

* First physical touches regardless of objective rose from 20/30 to 23/30. V had two obstacle impacts in one swim. H had none. One affected swim is weak evidence for a safety improvement.
* Both fish acquired all 30 targets. The median lock was 0.15 s overall and 1.05 s for moving trials in both arms. Mean absolute range error increased from 14.59 to 15.41 cm overall, and from 14.45 to 18.35 cm for moving reef targets.
* Of 2,370 accepted hybrid observations, 1,136 used geometric outlines, 679 used learned outlines and 555 kept the coarse detection. V used learned outlines on 1,205 of 2,502 accepted observations.
* V exceeded 80 ms on 1.68% of its 4,821 scored control decisions. H exceeded it on 3.43% of 4,837 decisions, including 5.44% of moving decisions. The overall p95 conceals a miss on moving trials.

### Moving

H added the fast loop in open water and both rectangular torus catches. Both fish missed the looping torus and zigzag sphere on the reef. Sphere contacts rose from 8/10 to 9/10, torus contacts from 3/6 to 5/6. Among the moving trials, H used geometry on 522 of 773 accepted observations in open water but only 10 of 473 on the reef. The classifier receives no environment flag.

### Rotating

Physical touches fell from 6/8 to 4/8. V's only successful mark contact was 16.58° from center. H's closest was 65.95°. Median error on instantaneous patch directions fell from 48.31° to 8.78°, but H reported fewer such observations (127 versus 195). H produced 97 estimates inside the mark's angular tolerance versus 91 for V. Accuracy while a mark is visible does not guarantee guidance at impact.

For the four H touches, the last patch fix was 3.30, 1.65, 3.35 and 2.75 seconds before impact. The planner's existing maximum extrapolation age is 2.5 s. Only one H touch had active mark guidance at contact. On the first, H reverted to the short approach 0.8 s before impact and missed the patch by 95.36°. For V, only one of six touches had active guidance at contact. The median age of the last fix increased from 1.25 s to 3.025 s. Replaying the last available angular velocity forward to the actual impact time gave a median direction error of 111.89° for V and 81.96° for H. This last calculation is an offline diagnostic and can extend beyond the planner's timeout.

### Pulsating

V touched 3/6 and H touched 5/6. Both scored 0/3 at minimum and 0/3 at medium. The mean absolute radius error fell from 7.11 to 6.43 cm overall, but rose from 4.58 to 6.05 cm on the reef. The nearest minimum contacts were 20.171 cm for V and 20.383 cm for H. Mean phase error on the touches alone was 211 ms for V and 340 ms for H. These use different sets of touches, including the two additional H touches.

## Identical-image verification

[Offline replay](python/hybrid_replay.py) checked both arms on 1,377 pre-contact rotating proposals and 386 additional reef pulse proposals, including the contact exposure when applicable. It reproduced the live decisions, selected disks and hybrid scores. On each eligible frame from either trajectory we applied all methods to exactly the same stereo proposal. Frames must have a projected disk inside each eye, center range at least 1 m and at most 280/512 samples blocked. The score uses the same 3-pixel center and radius requirement in both eyes as the trainer. A missing or rejected fit falls back to the coarse box.

| Correct stereo proposals | Coarse | Learned only | Geometry only | Hybrid |
| --- | ---: | ---: | ---: | ---: |
| Rotating, open water | 437/1,327 | 603/1,327 | 872/1,327 | 839/1,327 |
| Additional reef pulse block | 93/226 | 203/226 | 100/226 | 195/226 |

The hybrid came close to the better individual method in both settings. It chose geometry 857 times on the rotating frames, with 832 successes. Just 7 of the 103 learned choices there were correct. On the reef pulse frames, 192 of 201 learned choices were correct. This distribution shift is a substantial limitation of the confidence model.

Of 367 rotating fallbacks, 324 had no valid pair. The remaining 43 rejected low scores, including 25 proposals with at least one good fit. Of 16 reef pulse fallbacks, 7 had no pair and 9 fell below threshold, including 2 with a good fit. None of the coarse fallbacks in these two replay subsets met the strict three-pixel criterion. They still supply the original tracker estimate when accepted by the motion filter.

In a single-threaded CPU replay, median time to refine a proposal rose from 5.03 to 6.05 ms on rotating footage and 5.10 to 6.17 ms on reef pulse footage. The benchmark alternates method order, skips the first 16 pairs and excludes data loading and rectification. Full control latency also depends on the trajectory and planning workload.

**Next experiment.** Hold the world fixed and test whether the fish can keep sight of the rotating patch until launch or wait for it to return when its predicted position is too uncertain. Include the failed learned choices on rotating targets in the next calibration study and reserve new seeds for evaluation.

## Verification

All 370 tests passed, including 10 [new hybrid checks](python/test_hybrid.py). Independent replay of the actuator commands passed on all four comparison blocks. The viewer loaded both stereo panels and displayed an H-arm fit and the trajectory view. No Unreal rebuild was needed.

## Reproduction

Run from `D:\Colony` using the existing worker, source checkpoints and recorded eyes. The paths below identify the artifacts of this run. Pick new output paths and use the newly printed school paths in subsequent commands on a repeat. On a new run use the first stage's `latest.pt` where this sequence refers to `corrected.pt`. The two files now match. The first save initially used the same local variable for the map calibration and the hybrid selector. That save failed to reload. The corrected copy restored the original frozen map calibration from the verified parent without changing the trained world or optimizer. The save code now keeps the two fields separate.

~~~powershell
.venv\Scripts\python.exe -u python/train_hybrid.py python/runs/hybrid-1/selector.json python/runs/school-1798554763054310800/latest.pt Local/boundary-spin-2 Local/boundary-pulse-2
.venv\Scripts\python.exe -u python/train_hybrid.py python/runs/hybrid-2/selector.json python/runs/school-1798554763054310800/latest.pt Local/boundary-spin-2 Local/boundary-pulse-2 python/runs/fovea-eval-1798475387804861100 python/runs/fovea-eval-1798475979283910900 python/runs/fovea-eval-1798476177116198500 python/runs/fovea-eval-1798476684368089800 python/runs/fovea-eval-1798490921879843300 python/runs/fovea-eval-1798491332994302700
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798554763054310800/latest.pt --hybrid-selector python/runs/hybrid-2/selector.json --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 860 --experiment-seed 988341 --objective pursuit
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798556609892215800/corrected.pt --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 430 --experiment-seed 988342 --objective timed-touch --size minimum
.venv\Scripts\python.exe -u python/school.py --resume python/runs/school-1798556842941863800/latest.pt --multi-reef --glide --propulsion python/runs/surge-1/latest.pt --course python/runs/course-2/latest.pt --first-slot 8 --headless --fish 1 --frames 430 --experiment-seed 988343 --objective timed-touch --size medium
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/hybrid-open-1 --network python/runs/joint-1/latest.pt --first 9910721 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --boundary-world python/runs/school-1798554763054310800/latest.pt --hybrid-world python/runs/school-1798556952534389800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/hybrid-reef-1 --network python/runs/joint-1/latest.pt --first 9910721 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --coral --boundary-world python/runs/school-1798554763054310800/latest.pt --hybrid-world python/runs/school-1798556952534389800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/hybrid-spin-1 --network python/runs/joint-1/latest.pt --first 9920731 --physical --contact-network python/runs/physical-1/latest.pt --repeats 2 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --rotating --legacy-rotation --rotation-seconds 16.75 --boundary-world python/runs/school-1798554763054310800/latest.pt --hybrid-world python/runs/school-1798556952534389800/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/hybrid-pulse-1 --network python/runs/joint-1/latest.pt --first 9930761 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --pulse-only --coral --boundary-world python/runs/school-1798554763054310800/latest.pt --hybrid-world python/runs/school-1798556952534389800/latest.pt
.venv\Scripts\python.exe python/arrival_report.py Local/hybrid-comparison.json Local/hybrid-open-1 Local/hybrid-reef-1 Local/hybrid-spin-1 Local/hybrid-pulse-1 > Local/hybrid-comparison.log
.venv\Scripts\python.exe python/hybrid_replay.py python/runs/school-1798556952534389800/latest.pt Local/hybrid-spin-1 Local/hybrid-pulse-1
foreach ($tag in 'open-1','reef-1','spin-1','pulse-1') {
    .venv\Scripts\python.exe python/audit_propulsion.py "Local/hybrid-$tag" python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
}
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
.\watch-propulsion.cmd Local\hybrid-spin-1 --replay
.\watch-propulsion.cmd Local\hybrid-pulse-1 --replay
~~~

Local artifacts include `python/runs/hybrid-2/selector.json`, `python/runs/school-1798556952534389800/latest.pt`, `Local/hybrid-comparison.json` and the `hybrid_replay.json` files in the spin and extra pulse directories. Checkpoints and eye recordings are excluded from Git.
