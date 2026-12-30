# Colony Desktop verification log

2026-12-26 local Windows session. Start with README.md. The old web project was reviewed through GitHub and left unchanged. The first verified C++ / Python integration is commit 144fe83. Subsequent work added an in-engine keyboard test, measured FPS in place of fixed timestep reporting, camera gain and noise, and offscreen spectator suppression.

## Verified

* UE 5.8.3 Development Editor compiled with MSVC 14.51.36260 and SDK 10.0.26100.0. The compiler is newer than UE's preferred version. Standalone -game launched on the RTX 3070. Derived data in Local/DDC was confirmed in the log. About 4.5 GB remained on C:. The Python 3.13.7 venv is on D: and uses CPU torch.
* Seed 42 screenshot in Saved/Screenshots/WindowsEditor/ScreenShot00002.png shows chase view, telemetry and both live eyes. The W injection test reported command and thrust 1.00 at tick 100, X = 75.50 cm. Total path over the test was 3.10 m. Physical gamepad, pause/step, other camera modes, F8 and collision response still need specific acceptance tests.
* 15.003 s interactive test at 1440 x 900 with -KeyTest -LabShot recorded 116.78 game ticks/s, 14.717 simulation seconds, 283 pairs (18.86/s), mean 19.873 ms synchronous capture, readback, conversion and HUD texture enqueue combined. Includes screenshot and startup effects after first tick. Local/keyboard.log is untracked. Physics substeps are configured up to 1/120 s, not independently measured. The cold launch included shader compilation and is unsuitable for comparison.
* Live lockstep with viewport. Seed 42 produced distinct eye bytes at 15508 of 65536 positions. After 35 forward actions the sphere range dropped from 7 to 5.262 m. Each transition advanced 0.050000003 s. A changed seed triggered reset. python/live_check.py repeats the acceptance checks and saves Saved/test.g8.
* Python protocol and synthetic PPO tests for both networks passed. In a 100-step live GRU benchmark with viewport, 227161 parameters, 25.91 observations/s (1.30x), 3.76 ms mean CPU inference, 34.82 ms mean environment step. A 128-step training smoke run recorded 14.54 observations/s and wrote python/runs/gru-1798334227080443600/latest.pt. Reload on evaluation seed 1000042 for 64 steps ended 6.14 m away. No completed episode in these short trials.

## Remaining

This is a single-body prototype covering portions of phases 0 through 6 and timing from phase 8. No demonstrated recognition, obstacle avoidance or reliable goal reaching. The stationary centered sphere is vulnerable to a straight-line shortcut. Next vary target bearing and depth, add distractors, and compare held-out visual and blinded trials before interpreting reward gains. Measure readback stalls and implement paired asynchronous acquisition with bounded lag. Multi-instance transport, CUDA, full 1/4/8/16/32 scale tests, 10x and 1000 observations/s remain open.

The body and sensors still need general plugin interfaces, independent sample rates and calibrated errors. The environment uses primitive meshes, static particles and simple lighting. No cooked distribution yet. The UI is an Unreal Canvas HUD with fixed panels. Neural inspection, replay, advanced architectures, hardware and most curriculum and scientific evaluation features are pending. See PLAN.md.

Git was initialized under the sandbox account. If Git reports dubious ownership in a separate shell use git -c safe.directory=D:/Colony status after verifying the folder. No global Git trust settings were changed.

## Offscreen and continued training, before art update

-Lockstep -BatchFish -RenderOffscreen passed live_check.py with identical eye ranges, disparity count and timing as interactive lockstep. The 100-step offscreen benchmark gave 39.66 pairs/s, 1.98x, 3.37 ms CPU inference and 21.84 ms round trip. Resumed for 512 additional PPO steps at 21.94 observations/s with 2 collisions and 0 successes in 1 completed episode. Latest 640-step checkpoint in python/runs/gru-1798334405850492800/latest.pt. These measurements and weights precede the higher-resolution materials. Re-run before comparing visual policies.

## Parrotfish update

Rebuilt Swimmer, Reef and LabMode. The original reference informed the colors and shape. The fish is procedural, with a new UV texture, fins and a separate tail pivot. UE imported all three textures and materials successfully. Corrected the instanced mesh usage flags for sand and rocks. Verified the textured reef and grayscale feeds in Saved/Screenshots/WindowsEditor/ScreenShot00008.png. Use -FishView for the new side view. A project rebuild may show checkerboards for the first few seconds while the editor compiles materials. Rocks can show texture stretching on steep faces.

Textured 1440 x 900 chase run, -KeyTest -LabShot -LabSeconds=18, seed 42. Local/textured.log recorded 68.55 game ticks/s, 18.83 pairs/s, 25.961 ms capture path, 3.840 m traveled. Includes shader preparation. The W event test again reached 1.0. Repeat longer warm trials before assigning changes to art. The training checkpoint above has not been retrained on the revised reef.

## Marine structure references

Outcrop.cpp generates irregular boulders, ridged scalloped plates, planar fans and branching staghorn forms. The outcrop rocks and first two rings of the tunnel use triangle collision. The coral is cosmetic. Distant rocks and the rear tunnel still use simpler instances. The new geometry and changes to random draws alter the scenes for old seeds. Use the same revision for comparisons.

Rebuilt ColonyEditor and inspected the scene and both eye feeds. python/live_check.py passed on seed 42 with 33,401 differing stereo pixels and 50 ms simulated steps. A separate full-thrust scripted test reached the sphere threshold on seeds 42, 43 and 71 after 102 actions each (0.577 m range, one contact each). This confirms that the approach is open and highlights the fixed-target shortcut. No learned policy was used in this test.

## Physical coral and avoidance challenge

This supersedes the earlier cosmetic coral and open lane notes. Chaos now uses the coral surfaces for collision. CCD is enabled on the swimmer. A seeded plate or staghorn outcrop blocks the direct approach by default. -OpenLane retains the straight baseline layout with physical coral at the sides. Observation schema and reward function unchanged.

UE 5.8 Development Editor rebuilt successfully. python/coral_check.py passed against -Lockstep. Straight full thrust hit CoralPlate on seed 42 at step 59 and CoralBranch on seed 43 at step 54. The first contact applied the expected 0.2 penalty, and neither run reached the sphere over 70 further steps. Reset cleared hit counts. The scripted climb and descent reached the target threshold at step 159 on both seeds at 0.582 m with zero hits. This is a physics regression check, not evidence of learned navigation. A common scripted route still works on these seeds. Vary obstacle height, placement and overhead clearance before evaluating learned avoidance. No retraining performed in this update.

## Live recurrent PPO

Launched the 50,000-action watch run on CPU PyTorch with Unreal rendering on the RTX 3070. Initial seed 42. Local output python/runs/reef-1798335707177553600 includes latest.pt, episodes.jsonl and TensorBoard events. See README for startup and resumption. ColonyEditor compiled, the live HUD was verified on pair 600, and python/test_bridge.py passed with the HUD byte layout and optimizer checks. The first five attempts ended in contact with zero arrivals, 13 optimizer updates and about 9.8 steps/s. This is an early snapshot, not final performance. Use the latest metrics file before resuming.

The run varies the sphere location and seed, ends trials on pre-arrival hits and uses an additional collision penalty. The actor receives no simulator labels. Early blank-eye sensitivity was small (mean absolute motor response difference under 0.001 in the first samples). This diagnostic alone cannot demonstrate visual navigation. Evaluate a frozen checkpoint with matched held-out seeds and both eyes blanked across entire episodes. The normal fixed-target evaluation CLI uses different task settings.

## Camera clearance and training continuation

Archived python/runs/reef-1798335707177553600/before-camera.pt at step 6095, 43 attempts, 114 PPO updates, Adam step 342. UE Development Editor rebuilt. -CameraCheck passed with a global and two eye near planes of 0.5 cm. The 0.35 cm test card was clipped and the 0.65 cm card covered both eyes. Follow view retracted to 30.75 cm and eased back to 95.78 cm. Saved test output in Local/camera-check.log. This verifies the near-plane and collision behavior, not the absence of aliasing or all possible visual artifacts.

Resumed with --steps 43905 from the archive. The new watch run is python/runs/reef-1798336447507458200. Verified the checkpoint at step 6344 with 119 PPO updates, Adam step 357, 45 completed attempts and zero wins. The 227161-parameter CNN + GRU and optimizer were retained. Episode state and random stream restarted, and observations now use the closer near plane. Use the new run for future resumes.

## Live brain inspector

Saved python/runs/reef-1798336447507458200/pre-inspector.pt at step 8513 with 163 updates and 63 completed attempts. Rebuilt ColonyEditor and resumed with 41487 additional actions. New output python/runs/reef-1798336790359693800, log Local/watch-brain.log. The policy and optimizer architecture are unchanged. Resume starts a fresh episode with cleared GRU state.

Verified actual HUD output on pairs 12 and 100 in Saved/Screenshots/WindowsEditor/ScreenShot00033.png and ScreenShot00034.png. Different reef seeds produced distinct maps and unit values. The second attempt showed update 164 and a fresh trace. python/test_inspector.py passed for two recurrent steps, including direct comparison of all displayed tiles and 512 unit values, unchanged policy output and exclusion of the blank-eye pass. B and J/K shortcuts are implemented but have not been exercised with a physical keyboard. See README for the display scales, selection logic and separate BRN1 mapping. Inspect activity as evidence of a response, not proof of target recognition.

## Sensor response and visual navigation study

Run reef-1798336790359693800 remains live with the original PPO controller. Saved probe.pt at step 18697 and used 21 gap-free windows of 32 observations, resetting GRU memory for each. Replay compares tanh of the Gaussian mean, with one group fixed to the sample mean throughout each window. Average absolute change over four commands was 0.06260 for acceleration, 0.00466 for angular velocity, 0.00104 for motor feedback, 0.000209 for depth and temperature and 0.00000028 for the compass. Pitch alone changed by 0.173 with constant acceleration, 0.528 with blank eyes and 0.224 with another recorded stereo window. These are sensitivities on fixed histories. Successful navigation requires separate tests.

Passive capture uses python/record.py with a new output directory during watch training. Each action produced the associated observation. Check episode and sequence continuity before using transitions. Reproduce the probe from the project root with the saved local files.

```powershell
$run = 'python/runs/reef-1798336790359693800'
.venv\Scripts\python python/probe_sensors.py "$run/transitions" "$run/probe.pt" 000018306.npz 000018822.npz 000019336.npz 000019848.npz
```

Built and started the isolated worker. At seed 20000 high climb with zero yaw, both capture schedules ran 183 steps to closest 1.132 m. Saved body readings matched within tolerance. Mean absolute pixel difference 0.53 of 255, so exposure schedules are perceptually close on this test but not identical. Three study tests passed. The exploratory 10 training and 2 test seed fit ran all ten arms for 60 epochs. B, F and G each arrived on one test seed, matching the best fixed choice. Just one of these reefs had any successful branch. No conclusion on generalization. Full 48 plus 12 run queued. See Local/choices.log and Local/finish-study.log. Online study verification pending.

## Matched navigation results

Completed all 60 branch records and both 60 epoch fits. See study-results.csv and python/runs/choices/fit-48-12-{42,43}-60. Branch index is 3 times climb plus turn. Online early means contact before turn. For the extra spaced check run python/online_study.py with B.pt and F.pt from initialization 42 and --start 50123 --stride 7919 --count 6. Save to Local/spaced.log. python/study_report.py reads that and Local/finish-study.log to regenerate the CSV. Verified the three tests again after online runs.

The best fixed branch reached 6 of 12 with no contact. Successful choices existed on 11. Arrivals with both sensors for initializations 42 and 43 were A 10/9, B 9/9, C 8/8, D 6/7, E 9/6, F 9/5, G 8/8, H1 10/9, H3 9/10, I3 9/9. All blank-eye counts were at most 6. The 12 reefs are reused across fits. The scores do not represent 24 independent tests. Removing the world decision path left F and G arrival counts unchanged and improved I3 by one both times. Single and triple attention passes tied in aggregate.

Fresh online evaluation in Unreal at full camera cadence used ten new seeds per model with and without eyes. B reached 8 with vision and 5 blind, F reached 9 with vision and 3 blind. Neither contacted coral with vision. On the spaced subset B reached 4 of 6 with vision and 5 blind. Seed selection matters. Treat this as a small demonstration of sensor-based skill selection with no reliable evidence of superiority for any particular architecture. The live continuous motor PPO remained separate with one win in 257 completed attempts at step 31394. No experimental policy was substituted into its inspector.

## Parallel body training and Unreal transfer

Trained seed 42 for 500 updates of 256 fish by 32 steps, 4096000 simulated transitions. Local/body-training.log recorded 345, 10141 and 64957 transitions per second for 1, 32 and 256 fish including backpropagation. This is aggregate experience rate in the simplified model. The benchmark does not establish a speedup in time to convergence. On the 512 evaluation fish the final mean absolute local angle error was 0.068 degrees and forward speed error 0.113 m/s, versus 16.22 degrees and 0.193 m/s with open-loop commands.

Unreal tests used the isolated study worker. A five-tick motor override in two directions left magnetic vector deviations 28.423 and 18.445 degrees without correction, 0.233 and 0.231 with correction. The field comparison is independent of gyro integration but cannot measure rotation around the field vector. See Local/body-verify.log. The trained body plus frozen F navigator reached 5 of the prior 6 spaced targets with no contacts, matching F with the earlier scripted motor sequences. Blank eyes reached 0 with 3 contacts. On 8 additional seeds starting at 810015 with stride 48611 the combined controller reached 6 and hit no coral. All navigation checks rendered both eyes every step. The original interactive PPO watch and checkpoints were left alone. See body-results.csv and Local/hierarchy*.log. Nine Python tests passed.

## Parallel visual training and continuous trajectory correction

Built the dedicated Unreal school project with build-school.ps1 and launched school.cmd. The original live PPO reached stage 2 at 50000 steps and 960 updates before closing its finished window. The new run is python/runs/school-1798341214145172300. The visible worker is slot 0. The other is offscreen. Both submit stereo and body observations at each simulated control tick. The original body and F route networks remain frozen. Only the new action-conditioned visual predictor trains online. No reverse request is in its candidate set.

Verified live rendering using Local/School/Saved/Screenshots/WindowsEditor/ScreenShot00000.png and ScreenShot00002.png. The latter shows stereo feeds, fish 1 of 2, 283 updates and 1188 samples. At 4736 total samples the run had completed 1170 updates and 16 clean arrivals in 26 training attempts at 12.68 aggregate samples per wall second, including evaluation contention. Simulation runs slower than real time. Training counts include exploratory swims. A clean arrival requires no contact on the success tick. The simulator hit counter includes contacts with any geometry. The observer does not identify the collider.

Tested with .venv\Scripts\python -m unittest discover -s python -p "test_*.py". Thirteen tests passed including pooled training, resume, isolation and terminal masking. The live run converts read-only NumPy images to float tensors before any computation. A warning about non-writable storage on startup led to adding an explicit image copy for subsequent runs.

A fixed input probe (python/probe_school.py visual-probe.pt with the full checkpoint path) changed 14 of 228 choices by swapping only pictures at update 405 with neutral reference rates. This measures visual sensitivity. For closed-loop testing, python/check_school.py used a separate study worker at full camera cadence. Six identical starting seeds gave 4/6 clean arrivals with the original route. At update 186 paired.pt made zero changes on these six and tied. At update 761 paired-later.pt made 71 steering changes and reached 3/6. All variants avoided contacts on these six. Seed 9951665 changed from a 0.597 m arrival to a 0.623 m miss. See school-results.csv. This small evaluation demonstrates replanning and a regression on one seed. Keep the reference available and test later snapshots on independent seeds before claiming better navigation.

## Adaptive curriculum, escape and visual loop

The original parallel run was archived at python/runs/school-1798341214145172300/pre-curriculum.pt. Closing its window produced the expected simulator-closed exception and a final save in latest.pt. The new school resumed from latest.pt at 17856 samples with the inherited clean-arrival history of 10/20. The new live run is python/runs/school-1798342846542570300. See Local/school-v2.log. Both workers progressed from stage 0 to 1 after 12 clean arrivals out of 20. The display numbers placement levels from 1 to 5. The live policy has no access to trajectory labels, curriculum state or simulator coordinates.

Trained signed forward and reverse control for 500 updates of 256 fish and 32 steps (Local/body-reverse.log). The synthetic average speed error was 0.221 m/s versus 0.211 open loop, so this is not evidence of a generic speed tracking improvement. During the controlled Unreal collision at seed 20001, the first two controllers reversed but accelerated forward too soon. The final maneuver enforced reverse thrust and then coasted while turning. The motor sensor was negative on 35 ticks and range to the goal increased by 1.62 m along the retreat, with no further contact during the test. See Local/reverse-guard.log. The live learner also triggered recovery on seed 134392711 and subsequently timed out. Retreat does not guarantee a successful retry.

The SchoolV2 project compiled with refreshed source discovery. Sixteen Python tests passed. A fake two-slot migration test loaded an actual prior checkpoint and took further optimizer steps. A frozen probe at update 4612 changed 33 of 228 steering choices when stereo frames were swapped. Bypassing the new branch changed zero choices, mean absolute relative score difference 0.00085. The probe uses isolated frames without temporal differences. There is no measured navigation benefit from the transformer yet.

Run .venv\Scripts\python python/check_targets.py against the compiled SchoolV2 project for optical calibration. It uses a separate non-training slot. Local/optical.log records 40 stationary placements across five levels, followed by two matched tests with opposing diagonal oscillations and 192 fixed-range target images. Moving versus stationary ranges varied in both directions and stereo frames changed on both seeds. The 192 captured images at 1.75 m were distinct when reduced to 32 by 32, with minimum pairwise mean absolute difference 2.19 gray levels in the central ten by ten region. These optical checks do not prove recognition or tracking by the learner.

Recreate the standalone gallery with .venv\Scripts\python python/target_gallery.py python/runs/optical-1798342749765912400/patterns.npy Local/target-atlas.html. A Node canvas stub checked all gallery controls and pixel buffers. The interactive page has not been inspected in a browser. The raw views come from the Unreal left eye. Contrast is drawn with gray as zero. The live HUD continues to show the unmodified stereo readings.

## Vision sampling comparison

Generate with .venv\Scripts\python python/compare_vision.py python/runs/optical-1798342749765912400/patterns.npy Local/vision. Uses the same six left-eye captures as the earlier comparison. Box means at 32, 64 and 128 are checked against independent reductions. The foveated layout uses fixed tile-center radii of 48, 80 and 112 sensor pixels with native, 2x2, 4x4 and 8x8 sampling. Sample count describes the logical layout. Display arrays expand back to 256 square. The contrast preview uses a common 55-pixel surround on expanded maps. Centered targets favor foveation. No navigation weights or training settings changed. The previous run ended at the planned 53856 samples.

## Fixed fovea and 32x32 paired control

Continued school-1798342846542570300 at 53,856 samples, 13,437 optimizer steps. Run school-1798345991237535200 adds 18,000 steps per fish across two reefs. Only the world planner has new vision. Each G8 eye becomes 12,040 block means using the preview's radial bands. The outer band keeps the previous 8x8 pixel averaging. The inner three bands contribute spatial detail relative to each tile's mean, from both eyes now and four ticks ago. A zero-initialized final convolution adds this to the old visual maps before the recurrent transformer and prediction network. The coarse route selector and swim controller are unchanged. No target coordinates or appearance labels enter the fish.

The live swimmer uses the new planner. A separate 32x32 planner starts from the same model and Adam state and fits the same replay batches. This matches exposure, though experience comes from the foveated policy. Both optimizers and models are saved together. Replay and in-flight swims start fresh on resume. Training loss and plan disagreement are diagnostics, not success rates.

From the repository root, after the current school exits, resume with school.cmd --resume python/runs/school-1798345991237535200/latest.pt. Use --foveated to upgrade an older checkpoint. During training use .venv\Scripts\python python/watch_fovea.py python/runs/school-1798345991237535200 for ten-second updates. Ctrl+C in the monitor stops just the monitor.

### Peripheral entry

Use python/collect_sweeps.py on slot 9. Here python/runs/sweeps-1798345924066096000 contains eight reefs, both entry directions, and sphere and ring with matched pattern. Body sensors were equal within each pair. Scripted turning brought the shapes back into the frame. Time zero is the first frame with over 50 stereo pixels differing by more than 35 gray levels in the outer 16 columns on either side. This measures when these two shapes become distinguishable. It does not establish the first detection of any object.

Run python/eval_entry.py with the paired checkpoint, sweeps directory and --original followed by the old checkpoint. Use python/plot_entry.py with the sweeps directory and output PNG. The diagnostic ridge readout predicts shape from each frozen 64-value fused representation, fitting on seven reefs and holding out both directions of the eighth in turn. Each 250 ms window includes 160 correlated frames across 32 sweeps. No decoder feedback reaches the planner. Steering probes use a neutral route with zero previous correction and drift, so yaw can also reflect the scripted rotation.

At evaluation.pt (13,948 updates, 511 new), percentage correct by simulated time

| Window | Original 32 | Matched 32 | Foveated |
| --- | ---: | ---: | ---: |
| Before entry | 50 | 50 | 50 |
| First frame | 50 | 50 | 50 |
| 0 to 250 ms | 75 | 70.625 | 71.25 |
| 300 to 550 ms | 98.75 | 93.125 | 100 |
| 600 to 850 ms | 95.625 | 98.75 | 95 |
| 900 to 1150 ms | 100 | 100 | 96.25 |

The first window differed by just one frame between matched models. The foveated planner steered toward the entry side on 58/160 frames versus 63/160 for the control. Both steered away on 28. Shape-dependent action changes were 32/80 versus 39/80. No evidence yet for a consistent early steering advantage.

At later.pt (14,260 updates, 823 new) first-window accuracy was 73.75% foveated versus 69.375% matched and 75% original. Left entries were 85% vs 72.5%, right entries 62.5% vs 66.25% for foveated and matched. Zeroing the detail contribution with the other learned weights unchanged yielded 71.875% and changed 18 of 160 early actions. Extra detail anywhere in the scene, including central reef structure, can influence these actions. The same sweeps are reused across checkpoints.

### Navigation

Use python/eval_fovea.py with evaluation.pt on isolated slot 8. Compare eight level-one stationary sphere seeds beginning at 5103001 with stride 75653, alternating which model goes first. The same frozen route policy and body serve both. No exploratory noise. Count a clean swim only on arrival with zero contacts. These are ordinary navigation trials, distinct from the scripted entry sweeps.

Both planners reached 6/8. The matched 32x32 planner had six clean arrivals and no contacts. The foveated planner had four clean arrivals and one contact each on 5103001 and 5329960. Both timed out on 5481266 and 5556919. This small pilot does not support replacing the control. Training continued separately.

## Peripheral orientation

Resumed from school-1798345991237535200/latest.pt at 63,266 samples and 15,776 updates. The active branch is school-1798348132458653300, started with school.cmd --resume python/runs/school-1798345991237535200/latest.pt --motion python/runs/orient2.pt --frames 13295. Later resumes only need the saved latest.pt. The two Unreal workers share the navigation learner. Both the motion weights and paired 32x32 shadow are checkpointed. The shadow's route excludes orientation. Its world predictions share replay with the live learner.

### What learns

The detector receives the existing full-field 32x32 view reconstructed from the packed stereo retina. The learned part is a three-layer convolutional map. Inputs are each eye's deviation from its 7x7 local mean and signed difference from four ticks (200 ms) ago. Feature training uses 32 recordings on eight optical bench reefs. Each matched sphere/ring pair supplies a rough pixel mask by differencing the two views offline. The detector sees one history at a time. It also trains on still pairs and early route views from 24 reefs as background examples. No simulator coordinates, object identity, motion labels or release side enter the policy. The detector is fixed during online world-model training.

Explicit controls multiply strong responses by local brightness change, estimate horizontal position and gate acquisition on outer-field evidence. For a candidate side the block matcher compares an interior strip with 13 offsets in the previous frame. Require a 2 to 6 cell inward match at least 11 percent better than the best other match. This measures motion in the image and can still respond to motion induced by the fish. Steep pitch or escape suppress acquisition. Track the chosen side for up to 26 ticks per acquisition. Reduce steering near the center and during strong route turns. Pass this adjusted route to the planner, which can still make residual corrections. Body control and escape remain separate. Track contributions in metrics.jsonl via orient_yaw.

### Reproduction

From D:/Colony, use the project virtual environment. Outputs and logs are local to the workspace.

- python/motion.py python/runs/sweeps-1798345924066096000 python/runs/orient.pt
- python/motion.py python/runs/sweeps-1798345924066096000 python/runs/orient2.pt --initial python/runs/orient.pt --reefs python/runs/choices
- python/eval_focus.py python/runs/focus2.pt --first 921673
- python/eval_fovea.py python/runs/focus2.pt --count 3 --ablate
- python/plot_motion.py python/runs/focus2.pt python/runs/sweeps-1798345924066096000 python/runs/focus-1798348115196903300 Local/vision/motion.png

focus2.pt is a frozen copy of the starting school checkpoint with the orient2.pt state dictionary added under motion. The two evaluations share the same world model and toggle only orientation. The original unfiltered detector and the version with pitch suppression but without block matching each missed their first four live arrivals with contacts. Both partial runs were saved and stopped. The final run starts again from the pre-experiment checkpoint.

### Results

The optical bench turns the fish away from a stationary patterned sphere or ring then rotates it back until edge entry. At release the fish already has angular velocity. Only yaw is free for the next 1.8 simulated seconds, with a neutral base route. Score four consecutive 50 ms ticks within 0.30 radians of the initial centered heading using the simulated magnetometer. Report the beginning of that interval. The two sides alternate patterns across four new reef seeds. This tests reorientation during an existing sweep. It does not establish detection of independently moving objects or performance from rest.

Final direction-gated results in Local/focus3.log. The same frozen world model achieved 8/8 with the pathway, 0/8 without it. Median sustained focus began at 0.80 s (0.70 to 0.95). Mean absolute heading error at 1.8 s was 6.9 degrees enabled versus 45.9 degrees disabled. Orientation bias above 0.1 rad/s occurred in 103, 50, then 0 of the first 468 live samples across the three revisions. These samples come from diverging trajectories. The count measures activation frequency, not a labeled false-positive rate. No motion detector update occurs during evaluation.

Ordinary level-one navigation (Local/motion3-nav.log) had identical outcomes in all three matched pairs. Both reached 3/3, with 1/3 clean and two contacts. There is no demonstrated navigation advantage. All 23 unit tests passed.

## Independent motion against a stationary background

The prior school finished at 89,856 samples and 22,410 updates (213 clean arrivals in 477 cumulative episodes). The isolated TargetCheck worker on slot 9 can now present a blank scene or slide a patterned target in from outside the field at constant speed. Its lateral distance shrinks from 220 to 90 cm after a 250 ms delay. The target stops 175 cm ahead and 90 cm to one side. Routine training slots retain their existing curriculum. Only scoring uses the test geometry.

On the first four reefs (crossing-1798374393799110900), the original broad block matcher prevented every acquisition, 0/16. The learned response was present. Added an alternative local direction check for a quiet background. It examines signed temporal changes and horizontal brightness gradients at the candidate edge. The convolutional weights remain frozen. The same 16 clips then passed. A replay of 32 historical scripted sweeps produced 32 correct-side responses within eight frames of the reference entry and two pre-threshold responses both with and without the new check.

Rebuild with build-school.ps1, then run the following from D:/Colony with the project interpreter.

- python/eval_crossing.py python/runs/school-1798348132458653300/latest.pt --both --first 1917381
- python/plot_crossing.py python/runs/crossing-1798374504628681100 Local/vision/crossing.png

Fresh validation used four new reefs, eight sphere and eight ring entries balanced across sides and speeds, plus four blank trials. The stationary test compared body readings to the blank trial. Entry required four stereo cells differing from blank by over 0.09 on the normalized 32x32 grid. All 16 first responses over 0.15 rad/s had correct direction and none of the four blanks triggered. Median latency was 450 ms at 0.8 m/s and 200 ms at 1.6 m/s.

In the paired yaw trials the body started at rest, with no scripted rotation. Translation, pitch and roll were held fixed. Both arms used the same frozen planner. The enabled arm included the full motion pathway. The detector could only see image and body history, with no side, speed or blank labels. Focus required heading error below 0.30 radians for the final four samples at 20 Hz, after the target had stopped. Logs are in Local/crossing-validation.log. The separate two-worker school resumed as school-1798374591504518900 for 4,000 steps per fish.

The enabled pathway held focus in 16/16 yaw trials versus 0/16 disabled. Mean absolute final heading errors were 3.8 and 26.8 degrees respectively. All four blank pairs stayed still. These are controlled turns, not free navigation results. Unreal build succeeded and 24 Python tests passed.

## Learned binocular fixation

Saved the fixed-eye school at 92,630 samples and 23,090 optimizer updates (school-1798374591504518900). The school transport uses AIM1 at byte 232 for conjugate yaw and pitch demands and EYE1 at byte 84 for the two measured angles read with each frame. The Unreal capture components rotate physically within +/-32 degrees yaw and +/-22 degrees pitch. Each axis slews at most five degrees per 50 ms. Resets recenter the eyes. The ideal encoder reports the applied angles without noise. The original 15 body sensors and four motors are unchanged.

A convolutional network trained on matched camera recordings learns a fixation priority map from stereo luminance and local contrast. The recorded target and blank images supply difference masks during supervised training. Inference only needs the camera history, eye feedback and body readings. To avoid chasing the reef, require a local change when acquiring a new fixation. This may miss a static object if the entire view is still. During tracking, favor the attended area. A proportional controller maps visual offsets to angular requests. Near fixation it adds a programmed four-step scan of roughly 0.26 degrees. These controls move the eyes together. Independent convergence and gains in resolved detail have not been tested.

The world model still receives current and lagged foveated images. A learned linear layer adds measured eye poses from the same frames to the visual embedding. The frozen route selector and peripheral reflex use a separate 32x32 projection aligned to body axes with the 85 degree camera model. Border replication fills unobserved regions and can cause artifacts at large excursions. Escape and steep pitch temporarily request neutral gaze. Gaze weights are frozen during online navigation learning. The world model and its eye-angle layer continue to update.

### Reproduction

Rebuild via build-school.ps1. Run these scripts from the root with the project interpreter.

- python/collect_gaze.py captures the additional eye sweeps including blank and plain sphere scenes.
- python/gaze.py python/runs/crossing-1798374393799110900 python/runs/gaze2.pt --extra python/runs/looks-1798375234431354500 --steps 900
- python/eval_gaze.py python/runs/gaze2.pt
- python/plot_gaze.py python/runs/gaze-1798375488049363500 Local/vision/gaze-final.png --seed 3128571
- python/eval_fovea.py python/runs/eye-comparison.pt --compare-eyes --count 6

eye-comparison.pt copies the saved fixed-eye school checkpoint and adds the trained gaze state. Both arms share the same frozen navigation weights before online adaptation. The first version of gaze on 16 patterned crossings scored 14 focused but turned toward two of four blank scenes. Added the onset and tracking checks, then ran fresh camera trials. Reused the fixed-eye navigation arm (Local/gaze-navigation.log) and reran its six seeds with the revised controller via --learned-only (Local/gaze-final-nav.log). The paired 32x32 training shadow sees the moving cameras too and is not a fixed-eye control.

Final stationary-body comparison across four new reefs (Local/eye-final.log). Each reef had one blank scene plus four target trials with a sphere or ring moving from the left or right, above or below the fish at 0.8 or 1.6 m/s. Active eyes held the target within 17 degrees of the binocular midline for the last 200 ms on 16/16 versus 0/16 fixed. Mean final-window angular error was 2.34 vs 31.15 degrees. All four blank pairs had zero excursion. Encoder limits and maximum per-frame travel were verified over all 40 recordings. These large, off-axis objects favor movable eyes. This test does not establish a gain from the small scanning pattern alone.

Training continues under school-1798375584218140600, started with school.cmd --resume python/runs/school-1798374591504518900/latest.pt --gaze python/runs/gaze2.pt --frames 4000. This budget adds 8,000 samples across two workers. Use python/watch_fovea.py python/runs/school-1798375584218140600 to read the training log and live gaze encoder. The new checkpoint includes gaze weights and the angle encoder, so subsequent resumes do not need --gaze.

With the shared pre-adaptation world model, fixed eyes reached 5/6 with four clean arrivals and one contact. Learned gaze reached 4/6 with two clean arrivals and three contacts. The gaze improvement in the viewing task did not transfer to better swimming in this pilot. All 28 tests passed. Live measured eye movements appeared in the first 304 samples of resumed training.

## Learning when to return gaze to the path

The world model is a learned GRU dynamics model with model predictive control. The looped visual transformer runs twice. The 64-unit GRU starts from fused sensory features each planning tick and rolls out nine candidate steering corrections over 12 steps (0.6 seconds). The MPC applies the first action and replans at 20 Hz. GRU rollout state is not persistent between decisions.

The gaze scheduler in python/attention.py is a separate contextual bandit. Per-action regularized least squares estimates the payoff of following the candidate proposed by the frozen visual gaze map or looking ahead along the body axis. The decision uses camera change, stereo differences, eye position, time away from the path, angular rates, the previous choice and the proposed eye command. It stays forward if there is no request and both eyes are centered. Otherwise, each option lasts up to six ticks (300 ms). Steep pitch and escape take priority. The scheduler learns from displacement toward the proposed fixation, refreshing a stale forward view, distance progress, contacts and arrival. Distance and events are training outcomes only. The visible fish chooses greedily. The second fish randomly samples an option on 30 percent of decisions. Actual pose remains rate-limited and can lag the command. A tracking decision does not guarantee the selected feature is the goal.

### Training history

Saved the previous school at 99,936 samples and 24,903 world updates. Started school-1798376684095662700 with --schedule-gaze. The first 65 rewarded options were skewed toward the forward view. To address this, python/practice_gaze.py used recorded left-eye sweeps (gaze-1798375488049363500) and calibrated motor recentering. The stationary recordings duplicate the available eye for this practice only. Their measured tracking endpoints and simulated recentering endpoints provide paired practice without invented swim outcomes.

Then resumed with --mixed in school-1798376929349820800. The six-task cycle interleaves two placement ranges for stationary spheres, two sphere motion levels, stationary patterned objects and moving patterned objects. Each swim randomizes reef geometry. Task identifiers stay outside the policy. The scheduler also received stereo practice from crossing-1798374393799110900 using --entries-only and --entries. Future differences between target and blank frames supplied scoring labels for an offline estimate of short-term acquisition gain. Only the current and past camera data informed decisions. The total practice and live counts in trained.pt are 518 path and 450 tracking decisions, including 876 offline updates.

### Matched comparison

Used a frozen snapshot at 101,808 samples (25,344 world updates) with exploration disabled and order alternated. Both arms used the same world model, route, motion reflex, body controller, target and reef per pair. With eyes locked the pose contribution is zero. Reproduce from the repository root in the project Python environment.

- python/eval_fovea.py python/runs/school-1798376929349820800/trained.pt --compare-eyes --count 6 --first 7253021 --mixed
- python/plot_attention.py python/runs/fovea-eval-1798377062512010200 Local/vision/attention.png
- python/watch_fovea.py python/runs/school-1798377123057623400

The online run school-1798377123057623400 resumes trained.pt for 4,000 further ticks on each of two fish. The new checkpoint preserves the scheduler's fit, random stream and mixed-task cursor. The live 32x32 shadow is not the fixed-eye comparator. The test traces are separate from training.

Results in Local/schedule-eval.log. Both arms reached two of three stationary targets and none of the three moving ones. Both had one clean arrival and three contacts in six swims. The scheduler selected seven 300 ms looks at candidates across five reefs and returned to forward mode after each. This verifies switching without demonstrating a navigation advantage. All 31 tests passed.

## Short-term object memory and anticipatory planning

The mixed attention run completed at 109,808 samples and 27,330 updates. Preserved its latest.pt and resumed into school-1798378347185358400 with two workers. With --anticipate, the GRU evaluates nine candidate paths over 24 ticks (1.2 s) instead of 12 (0.6 s), replanning every 50 ms of simulated time. The foveated model receives one confidence-weighted track per fish. The track uses a local appearance template from the frozen gaze network, eye angles and gyro-corrected bearing, angular velocity, apparent size and time since detection. Confidence decays with missed sightings and the track clears after 24 misses or an episode reset. This is an angular track without range or guaranteed identity.

A small learned head forecasts changes in bearing, initialized on optical crossings and updated using later camera detections and integrated rotation. A forecast alignment term contributes to the planner score. The planner approximates future turns using requested angular rates. As before, simulator outcomes supervise training and evaluation. The live observation has no target ID, true direction or trajectory. The 32x32 shadow trains on the longer sequences and is separate from the pre-change navigation baseline.

Commands from the project root using the project Python environment

- python python/forecast_bearing.py python/runs/school-1798377123057623400/latest.pt python/runs/crossing-1798374393799110900 --train python/runs/bearing-prior.pt
- .\school.cmd --resume python/runs/school-1798377123057623400/latest.pt --anticipate --lead-weights python/runs/bearing-prior.pt --mixed --frames 4000
- python python/watch_fovea.py python/runs/school-1798378347185358400
- python python/forecast_bearing.py python/runs/school-1798378347185358400/evaluation.pt python/runs/lead-check-1798377939092559900
- python python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --against python/runs/school-1798377123057623400/latest.pt --moving --count 6 --first 11523019

The initial comparison ran --learned-only once per checkpoint on identical seeds in separate evaluation sessions. The --against form interleaves them. Run collect_forecasts.py to recapture the independent stationary-camera dataset on slot 9. Each reef includes a target-free recording for scoring only. Fit speeds were 80 and 160 cm/s. Held-out speeds were 100 and 140 cm/s with vertical offsets of 18 cm in either direction. Forecast scoring requires a track and 24 future frames of measurable optical labels. It averages yaw/pitch vector errors within trajectories before averaging across trajectories.

The evaluation snapshot had 110,508 samples and 27,485 updates (+700 samples, +155 updates). The independent test yielded 237 overlapping windows in 16 crossings on four reefs. Mean errors in degrees from Local/bearing-damped.log, reproducible by adding --prior python/runs/bearing-prior.pt to the forecast command

| Seconds ahead | Hold | Constant velocity | Damped velocity | Initial predictor | Online predictor |
| --- | --- | --- | --- | --- | --- |
| 0.3 | 10.58 | 10.43 | 9.95 | 10.32 | 13.54 |
| 0.6 | 10.91 | 13.92 | 10.86 | 11.27 | 17.93 |
| 1.2 | 10.86 | 20.96 | 10.98 | 14.45 | 33.38 |

The learned forecast lost to holding on every trajectory at 1.2 s. Even the original fitting set degraded from 1.82 to 30.42 degrees at 1.2 s after the online updates. All 47 false detections among 192 empty frames were on reef 9531371. Frames within a reef are highly correlated. The damped rule was an exploratory follow-up on the same test data. These stationary camera trials do not establish object permanence behind real coral. Keep the prior checkpoint as the reference. Test a frozen or replay-regularized prediction head, require consistent identity across training pairs, and include hard negatives from other reefs before trusting long-range steering.

Matched moving-target swims in Local/anticipation-before.log and Local/anticipation-after.log reached the same 3/6 targets. Clean arrivals rose from 2 to 3 while total contacts stayed at 1. The collision moved from seed 11674325 to 11523019. Mean closest distance fell from 0.918 to 0.806 m, largely due to that new collision trial. Of 1,166 updated ticks, 537 had confidence above 0.15, including 77 without a fresh detection. Six pairs and extra online training cannot isolate a memory effect. All 35 unit tests passed. Two-fish learning continues in the experimental branch of checkpoints.

## Reef false positives during approach

The former forecast test set is now training data for recognition experiments. The prior results are historical. A new validation capture uses first seed 13424117 and 12 cm vertical offsets on four reefs. Each blank is reused by four crossing trials, so the 768 blank comparisons represent 192 unique frames. The old gaze network saw 595 of 638 visible frames and localized 436 within 8 degrees. Hard-negative training on the three prior stationary-camera sets localized 430 with 589 sightings. Both gave 192 false responses in 768 blank comparisons. This first variant was not promoted.

To measure the difference between bench and swimming views, collect_swims.py replays identical motor outputs through two copies of a seeded sphere approach. The target is visible in one and hidden in the other. Reject frames after any divergence in the 15 body readings. The optical difference provides training or scoring masks only. The recognition test counts a visible target when at least four pooled pixels change, and scores angular localization using the same mass threshold as a new track measurement. These are per-frame detection metrics before memory. Repeated frames within each reef are correlated. The first three swims train variant two. Later swims are reserved for evaluation.

- python python/collect_forecasts.py --first 13424117 --height 12
- python python/collect_swims.py python/runs/school-1798378347185358400/evaluation.pt
- python -u python/recognition.py python/runs/school-1798378347185358400/evaluation.pt --weights python/runs/recognition-two.pt --absolute-swims --fit python/runs/crossing-1798374393799110900 python/runs/looks-1798375234431354500 python/runs/lead-check-1798377939092559900 --test python/runs/lead-check-1798378924316229900 --swims python/runs/paired-swims-1798379090117763300 --steps 480

Inspection of paired frames revealed a dark patch below the sphere, consistent with a cast shadow. The absolute-difference sphere labels include this patch. Variant three uses only positive changes on bright sphere swims. Both signs remain useful for patterned optical trials. The new labels still approximate the visible object and can omit shaded parts. The last three swims were used to diagnose this issue and now serve as development data. Counts below compare all detectors against the corrected reference using the same 8-degree threshold. All six swims matched for 155 frames each.

| Detector | Crossing frames localized / 638 | Empty bench responses / 768 | Swim frames localized / 241 | Empty swim responses / 465 |
| --- | --- | --- | --- | --- |
| Original | 436 | 192 | 0 | 231 |
| Two | 525 | 192 | 4 | 150 |
| Three | 532 | 0 | 5 | 124 |

The updated detector still struggles to separate bright coral from distant spheres while moving. Median reef-level performance needs more independent swims. Reproduce three with the variant two command above, removing --absolute-swims and changing the output to recognition-three.pt. The live learner retains the original detector. The evaluation override changes only the gaze weights in memory and leaves the saved policy untouched.

Navigation audit, frozen 110,508-sample checkpoint. Compared with Local/anticipation-after.log, variant two in Local/recognition-nav.log reached 4/6 instead of 3/6 with the same three clean arrivals and one total contact. Mean closest distance moved from 0.806 to 0.764 m. Seed 11523019 changed from a miss with contact to a clean arrival, while 11749978 picked up a contact. This small reused panel needs independent replication.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --learned-only --moving --count 6 --first 11523019 --gaze-weights python/runs/recognition-two.pt
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --learned-only --moving --count 6 --first 11523019 --gaze-weights python/runs/recognition-three.pt

## Compact fixation training and single-region gaze

A compact supervision patch and an explicit no-target option in the training loss encourage the fixation network to place one peak on an object. Only pooled monochrome eye pairs enter the network. For the optional local readout, a 5x5 average identifies the most supported patch and the weighted centroid uses only responses within five pixels. The gaze command and object memory share the readout. Old checkpoints keep their original global pooling. All 41 unit tests passed, including recovery of both checkpoint formats and rejection of mismatched navigation trials.

Results on development recordings. The swimming clips and crossing clips have been used repeatedly for diagnosis. Scores use the same frame counts and 8-degree tolerance as the previous audit.

| Training / readout | Swim localized / 241 | Empty swim responses / 465 | Crossings localized / 638 | Empty crossing comparisons / 768 |
| --- | --- | --- | --- | --- |
| Approach only | 88 | 200 | 43 | 768 |
| Approach and rehearsal | 41 | 195 | 474 | 0 |
| Approach and rehearsal with local readout | 99 | 152 | 536 | 0 |
| Detector three with local readout | 2 | 113 | 545 | 0 |

The third detector with its ordinary readout reached the same 3/6 targets as the original on the first navigation panel but had one fewer clean arrival (2/6) and two contacts instead of one. Detector two advanced to the new panel because of its 4/6 arrivals with 3/6 clean and one contact. Both challengers face the same six new tasks and 110,508-sample frozen policy. Recheck on additional reefs before drawing a broad conclusion. The live training run remains independent.

- python -u python/focus.py python/runs/paired-swims-1798379090117763300 python/runs/recognition-three.pt python/runs/focus-one.pt --crossings python/runs/lead-check-1798378924316229900 *> Local/focus-one.log
- python -u python/focus.py python/runs/paired-swims-1798379090117763300 python/runs/recognition-three.pt python/runs/focus-two.pt --crossings python/runs/lead-check-1798378924316229900 --rehearse python/runs/crossing-1798374393799110900 python/runs/lead-check-1798377939092559900 --steps 900 *> Local/focus-two.log
- python -u python/peak_audit.py python/runs/paired-swims-1798379090117763300 python/runs/lead-check-1798378924316229900 python/runs/focus-two.pt *> Local/peak-integrated.log
- python -u python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --learned-only --moving --count 6 --first 21390617 --slot 7 *> Local/replication-original.log
- python -u python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --learned-only --moving --count 6 --first 21390617 --gaze-weights python/runs/recognition-two.pt *> Local/replication-two.log
- python -u python/eval_fovea.py python/runs/school-1798378347185358400/evaluation.pt --learned-only --moving --count 6 --first 21390617 --gaze-weights python/runs/focus-two-peak.pt --slot 7 *> Local/replication-peak.log
- python python/compare_swims.py Local/replication-original.log Local/replication-two.log
- python python/compare_swims.py Local/replication-original.log Local/replication-peak.log

### Frozen policy on new moving reefs

Same world checkpoint, six new matched reefs beginning at 21390617, mixed patterned and spherical targets. All three reached only seeds 21390617 and 21768882. Original gaze reached two, one clean, with one contact and a mean closest distance of 1.025 m. Recognition two and focus-two-peak reached both cleanly without contact. Mean closest distances were 1.091 and 1.073 m respectively, each worse than the original on five of six trials. Both avoided contact at 21390617. No improvement in arrival count replicated.

Live learner school-1798378347185358400 finished at 117,808 samples and 29,310 updates. Its latest.pt is preserved. Resumed into school-1798380584372313400 with focus-two-peak.pt as an experiment given the tied clean navigation score, lower mean distance among the two challengers and stronger development localization. The frozen comparison used 110,508 samples, so this later training checkpoint needs separate evaluation.

- .\school.cmd --resume python/runs/school-1798378347185358400/latest.pt --gaze python/runs/focus-two-peak.pt --mixed --frames 4000
- python python/watch_fovea.py python/runs/school-1798380584372313400

## Steering after the final route decision

The diagnostic records the measured candidate track, base route, planner choice, drift, issued rate and recovery flag on each tick. Simulator distance is logged separately from the policy inputs. The audit excludes recovery and stops at the closest pre-action frame. A late frame starts six ticks after the final steering decision. A fresh candidate needs confidence >= 0.4, no missed observation and angular magnitude <= 0.68 rad. The audit marks a limit when a bearing component exceeds 0.07 rad and the corresponding drift is at its bound in the same direction. This does not establish true identity or prove that the planner wanted a larger command.

Using the frozen 118,238-sample single-region model, 27 of 113 fresh late frames met that condition. The optional --pursuit controller requests an extra pitch/yaw rate after three consecutive fresh readings within 0.12 rad of each other. Its lead uses 0.12 s of angular velocity. A separate cumulative angular budget limits this addition to 0.22 rad pitch and 0.30 rad yaw. The usual nine-route planner still evaluates this adjusted route, and recovery takes precedence. The experimental --extended-pursuit variant unlocks 0.38 rad pitch or 0.58 rad yaw independently when that axis has > 0.16 rad residual after at least eight consistent detections and confidence > 0.75. Both variants are evaluation-only.

Command references
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 30417991 --count 6 --slot 7 *> Local/steering-base.log
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 30417991 --count 6 --slot 8 --pursuit *> Local/steering-guided.log
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 30417991 --count 6 --slot 8 --extended-pursuit *> Local/steering-extended.log
- python python/steering_audit.py python/runs/fovea-eval-1798380692871859800 python/runs/fovea-eval-1798380745684079700
- python python/plot_steering.py Local/steering-base.log Local/steering-guided.log python/runs/fovea-eval-1798380692871859800 python/runs/fovea-eval-1798380745684079700 Local/vision/steering.png
- python python/plot_steering.py Local/steering-base.log Local/steering-extended.log python/runs/fovea-eval-1798380692871859800 python/runs/fovea-eval-1798381055502457800 Local/vision/steering-extended.png

| Six paired moving tasks | Reached | Clean | Contacts | Mean closest distance (m) |
| --- | --- | --- | --- | --- |
| Original | 3 | 2 | 1 | 1.046 |
| Moderate | 3 | 3 | 1 | 0.796 |
| Extended | 3 | 2 | 3 | 0.694 |

Moderate steering reduced the first miss from 2.094 m to 1.231 m and the fourth from 1.384 to 0.725 m. The single contact moved from the second to the first reef. Extended steering reached the fourth target with contact but lost the fifth, which had been clean. The first was still outside the success radius at 0.639 m with contact. Keep extended steering disabled. The policy never receives target identity or distance. The diagnostic cannot distinguish a real target from a persistent false sighting. All 46 tests passed. Generated Local/vision/steering.png and Local/vision/steering-extended.png.

Six additional matched seeds to check the moderate setting

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 39417281 --count 6 --slot 7 *> Local/repeat-base.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 39417281 --count 6 --slot 8 --pursuit *> Local/repeat-guided.log
- python python/compare_swims.py Local/repeat-base.log Local/repeat-guided.log

The second set of six reefs used the same frozen 118,238-sample weights. Moderate visual steering reached 6/6 versus 4/6, with 4/6 clean versus 3/6, 2 versus 1 total contacts, and a mean closest approach of 0.588 m versus 0.608 m. Seed 39492934 was a baseline miss at 0.602257 m. Across the first two panels, arrivals rose from 7 to 9 and clean arrivals from 5 to 7 of 12. Total contacts rose from 2 to 3. These are exploratory results. The first panel guided the choice of controller.

Training and evaluation support --pursuit and --no-pursuit. The option defaults to the saved setting, disabled for older checkpoints. A new swim resets guidance, and the per-fish rates appear in watch_fovea.py. Extended guidance remains restricted to the evaluation command. The later test freezes 123,322 samples, uses six additional moving targets and reverses the assignment of evaluation slots.

- .venv\Scripts\python python/plot_steering.py Local/repeat-base.log Local/repeat-guided.log python/runs/fovea-eval-1798381324427893900 python/runs/fovea-eval-1798381324429944900 Local/vision/steering-repeat.png
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/later.pt --learned-only --moving --first 47860129 --count 6 --slot 8 --no-pursuit *> Local/later-base.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/later.pt --learned-only --moving --first 47860129 --count 6 --slot 7 --pursuit *> Local/later-guided.log
- .venv\Scripts\python python/plot_steering.py Local/later-base.log Local/later-guided.log python/runs/fovea-eval-1798381709426087400 python/runs/fovea-eval-1798381709498935200 Local/vision/steering-later.png

On the later checkpoint, moderate steering increased arrivals from 4/6 to 5/6 but reduced clean arrivals from 2/6 to 1/6 and raised contacts from 2 to 6. Mean closest distance rose from 0.639 to 0.784 m. Across all 18 matched pairs (two model ages), the counts were 11 to 14 arrivals, 7 to 8 clean, and 4 to 9 contacts. Keep pursuit off in live training. It currently shifts the planned route before evaluating all nine candidates, leaving no explicit option to keep the original route. The three panels are small and heterogeneous. All 46 tests passed with the optional training path.

## Comparing visual turns against the original route

The peak run completed normally at 125,808 samples and 31,290 updates. Two frozen copies from earlier in that run provide comparison panels. The --guarded-pursuit evaluation scores nine trajectories for each of the original and proposed routes. For each route winner, rank contact hazard across the first six steps and all 24. Adjust the contact logits for the positive loss weight of 12 and accumulate negative log survival. These are heuristic rankings. Accept the visual turn only if neither horizon is worse and its full hazard is below 0.25. Rejections leave the pursuit budget intact.

On the two panels the guard accepted 74 of 371 proposals (57 of 187 and 17 of 184). Across 12 swims it reached seven targets, four clean with four contacts, compared to eight reached, five clean with three contacts for the original. Straight pursuit reached eleven with five clean and eight contacts. Rejection alone did not make navigation safer. Keep the guard as an evaluation option only.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/later.pt --learned-only --moving --first 47860129 --count 6 --slot 7 --guarded-pursuit *> Local/later-guarded.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 39417281 --count 6 --slot 8 --guarded-pursuit *> Local/repeat-guarded.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/later.pt --learned-only --moving --first 47860129 --count 6 --slot 7 --level-pursuit *> Local/later-level.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/steering.pt --learned-only --moving --first 39417281 --count 6 --slot 8 --level-pursuit *> Local/repeat-level.log

Horizontal-only steering leaves the planned pitch unchanged while adding visual yaw. Both training and evaluation accept --level-pursuit. Legacy boolean flags remain supported. The restored setting is specific to the checkpoint. All 51 tests passed.

| Two development panels (12 swims) | Arrivals | Clean | Contacts |
| --- | --- | --- | --- |
| Baseline | 8 | 5 | 3 |
| Full visual steering | 11 | 5 | 8 |
| Learned risk check | 7 | 4 | 4 |
| Horizontal steering | 10 | 9 | 2 |

The completed 125,808-sample checkpoint then faced 12 new reefs. Horizontal steering increased arrivals from 2 to 4, tied at 2 clean, and raised contacts from 3 to 5. Mean closest distance was 0.932 m in both. Spheres went from 0/6 to 3/6 reached while patterned targets went from 2/6 to 1/6. This breakdown is post hoc and does not separate target appearance from the different reef layouts. No policy saw target type or simulator distance. Retained the baseline configuration in school-1798383121156617700, a new 4,000-tick run per fish.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 8 --no-pursuit *> Local/holdout-base.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 7 --level-pursuit *> Local/holdout-level.log
- .venv\Scripts\python python/plot_level.py Local/holdout-base.log Local/holdout-level.log Local/vision/horizontal.png
- .\school.cmd --resume python/runs/school-1798380584372313400/latest.pt --no-pursuit --mixed --frames 4000 *> Local/reef-vision-live.log

## Appearance swaps and retinal detail

Matched the original moving panel at 125,808 samples against the opposite appearance for each seed. Verified all 12 logged Unreal placements, axes and periods, including the task levels, with compare_appearance.py. Spheres reached 3/12, two clean with four contacts. Patterned objects reached 3/12, three clean without contact. Only seeds 59114577 and 59492842 differed on arrival. Mean fractions with a candidate belief above threshold were 45% for spheres and 36% for patterns. This does not measure correct identity.

The frozen route selector and scheduler use the same 32x32 view as before. An optional fine branch adds detail to the fixation features used for eye movement, object memory and future observation labels. Each cell receives the four quadrant deviations and RMS contrast for each eye computed from its existing retinal samples. Peripheral cells with one sample supply zero residuals. No new camera or scene inputs. Coarse and detailed detectors start from the same checkpoint with the extra branch zero initialized. They receive the same 600 batches, mirroring stereo eyes and quadrant order together.

On ordinary slot 9 without TargetCheck, collect_detail.py records a sphere and a patterned target on the same route with exactly replayed motor requests and matched inertial readings. Diverged frames are excluded. The first eight pairs train the models and eight later pairs measure localization. Changes in the optical pair provide an approximate label only. The patch with most support limits shadow contamination. An unchanged pair is ambiguous, for example both appearances could look alike. Do not interpret unchanged-frame detections as verified false positives.

Commands
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --swap-appearance --first 58963271 --count 12 --slot 8 --no-pursuit *> Local/appearance-swap.log
- python python/compare_appearance.py Local/holdout-base.log Local/appearance-swap.log python/runs/fovea-eval-1798382628508404800 python/runs/fovea-eval-1798383172979990900
- python -u python/collect_detail.py python/runs/school-1798380584372313400/latest.pt *> Local/detail-capture.log
- python -u python/fit_detail.py python/runs/school-1798380584372313400/latest.pt python/runs/detail-1798383310706569900 --training 8
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 8 --no-pursuit --gaze-weights python/runs/detail-1798383310706569900/gaze-detail.pt *> Local/retinal-detail.log
- python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 7 --no-pursuit --gaze-weights python/runs/detail-1798383310706569900/gaze-coarse.pt *> Local/retinal-coarse.log
- python -u python/fit_detail.py python/runs/school-1798380584372313400/latest.pt python/runs/detail-1798383310706569900 --training 8 --score

Results on eight separate replay pairs. The models were fitted on the first eight pairs, 600 identical minibatches. All 16 pairs matched for all 155 frames. Localization requires both a detection and angular error below 8 degrees using the approximate optical label. Frames within each approach are correlated.

| Gaze model | Sphere correct / 507 | Pattern correct / 507 | Unchanged responses sphere / 627 | Unchanged responses pattern / 627 |
| --- | --- | --- | --- | --- |
| Original | 276 | 80 | 59 | 59 |
| Additional coarse practice | 364 | 198 | 35 | 35 |
| Additional practice with detail | 361 | 317 | 43 | 46 |

Detail beat matched coarse practice on patterned localization for all eight reefs. It had more responses on ambiguous frames. On the previously used 12 navigation seeds starting with 58963271, both newly fitted variants reached the same two targets as the original with no contacts. Original gaze recorded three contacts, all on one reef. Mean closest approaches were 0.932 m original, 0.930 m coarse and 0.942 m detail. The contrast gain alone did not translate into additional arrivals. All 56 tests passed.

- .venv\Scripts\python -u python/fit_detail.py python/runs/school-1798380584372313400/latest.pt python/runs/detail-1798383310706569900 --training 8 --score
- .venv\Scripts\python python/plot_detail.py python/runs/detail-1798383310706569900 Local/vision/retinal-detail.png
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 8 --level-pursuit --gaze-weights python/runs/detail-1798383310706569900/gaze-detail.pt *> Local/retinal-detail-level.log

## Two-axis steering from retinal detail

The 125,808-sample checkpoint and detailed gaze weights were fixed for 12 moving-target reefs starting at 58963271. All 12 earlier inspections showed the same climb and straight final heading. The detailed detector frequently retained an offset above the fish during an approach.

| Correction | Reached | Clean | Contacts | Mean closest (m) |
| --- | --- | --- | --- | --- |
| Off | 2 | 2 | 0 | 0.942 |
| Yaw only | 5 | 3 | 4 | 0.709 |
| Pitch and yaw | 11 | 7 | 4 | 0.588 |

Full correction improved closest distance on all 12 development reefs. Both formerly clean successes involved contact under full correction. Retain an unmodified reference. Guidance uses a fixed feedback rule with a learned detector. This does not test adaptation to a new control mapping.

The two-worker school completed at 133,808 samples and 33,270 updates. Resumed in school-1798385337974606600 with detailed vision and two-axis guidance as an experiment. Verified identical gaze weights, enabled pursuit and advancing updates in the new checkpoint. All 56 tests passed.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 58963271 --count 12 --slot 7 --pursuit --gaze-weights python/runs/detail-1798383310706569900/gaze-detail.pt *> Local/retinal-detail-full.log
- .venv\Scripts\python python/plot_level.py Local/retinal-detail.log Local/retinal-detail-full.log Local/vision/aim.png --title 'Two-axis correction on familiar reefs' --after 'Pitch and yaw correction'
- .\school.cmd --resume python/runs/school-1798383121156617700/latest.pt --gaze python/runs/detail-1798383310706569900/gaze-detail.pt --pursuit --mixed --frames 4000 *> Local/detail-guided-live.log

Fresh paired evaluation starting at 83271149 froze the same 125,808-sample navigation checkpoint for both arms. Original vision and route reached 4/12 (1 clean, 4 contacts, mean closest 0.982 m). Detailed gaze with two-axis guidance reached 9/12 (7 clean, 3 contacts, 0.623 m). Retained every prior arrival, added five, improved clean arrivals on six reefs and lost none. Contacts occurred on three previously contact-free reefs. Sphere arrivals rose from 3/6 to 5/6, patterned arrivals from 1/6 to 4/6. This small panel measures a combined change. The live training checkpoint is separate.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 83271149 --count 12 --slot 8 --no-pursuit *> Local/fresh-base.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798380584372313400/latest.pt --learned-only --moving --first 83271149 --count 12 --slot 7 --pursuit --gaze-weights python/runs/detail-1798383310706569900/gaze-detail.pt *> Local/fresh-full.log
- .venv\Scripts\python python/plot_level.py Local/fresh-base.log Local/fresh-full.log Local/vision/fresh.png --title 'Moving targets on fresh reefs' --before 'Original vision and route' --after 'Fine detail and two-axis steering'

## Fast motor adaptation with frozen weights

The separate two-fish training run finished at 141,808 samples. Both evaluation workers used the same earlier frozen snapshot python/runs/motor-reference.pt at 138,708 samples and 34,475 updates. SHA256 A7177F9018F64FB2F06B3906DF4ADE5F51E56AD48EA6239CA0B0DE6C62307BD8 matched before and after. No optimizer updates or calibration carryover. All 60 tests passed. The calibration unit test allows one 0.01 grid step for the estimator's conservative choice among near ties.

Pilot optionally estimates a shared pitch/yaw gain and integer command lag from recent commands and fin telemetry. It assumes nominal fin dynamics, tries gains 0.45 to 1.80 and delays 0 to 200 ms, and compensates with inverse gain and a gyro-based projection through queued actions. Route preview comes from the current plan. Each fish resets on each swim. School flag --motor-adaptation persists in checkpoints. Default off for existing checkpoints.

Four fresh moving-target layouts starting at 93147019 repeated across six conditions. Mean rate error is the mean vector magnitude of measured minus reference pitch/yaw angular velocity, averaged within swims then across swims in degrees per second. Identification time is simulated and requires four subsequent confirming ticks. Correct estimates can drift later, particularly with saturated actions.

| Setting | Median identification ms | Error current / adaptive | Arrivals current / adaptive | Clean current / adaptive | Contacts current / adaptive |
| --- | --- | --- | --- | --- | --- |
| Normal | 50 | 0.60 / 0.60 | 2 / 2 | 2 / 2 | 2 / 2 |
| 0.7 gain | 50 | 10.95 / 10.62 | 3 / 3 | 2 / 1 | 4 / 4 |
| 1.4 gain | 750 | 1.22 / 1.19 | 2 / 2 | 2 / 2 | 2 / 2 |
| 50 ms | 100 | 4.53 / 2.46 | 2 / 2 | 2 / 2 | 1 / 2 |
| 150 ms | 200 | 57.84 / 5.74 | 2 / 2 | 1 / 2 | 1 / 2 |
| 1.3 gain and 100 ms | 800 | 44.50 / 3.93 | 3 / 2 | 3 / 2 | 0 / 2 |

All 20 changed trials attained identification, median 200 ms. Rate error averaged 23.81 vs 4.79 degrees/s, closest approach 0.785 vs 0.750 m. Arrivals fell from 12 to 11, clean arrivals from 10 to 9 and contacts rose from 8 to 12. Keep opt-in. The planner still normally requests 1.6 m/s and zero roll while steering both axes. Test adaptive speed near obstacles separately. No evidence yet for transfer to noisy sensors, independent axes or changes mid-swim.

- .venv\Scripts\python -u python/eval_motor.py python/runs/motor-reference.pt --slot 7 --profiles lag150 strong normal weak lag50 combined --arm adaptive *> Local/motor-adaptive.log
- .venv\Scripts\python -u python/eval_motor.py python/runs/motor-reference.pt --slot 8 --profiles lag150 strong normal weak lag50 combined --arm current *> Local/motor-current.log
- .venv\Scripts\python python/compare_motor.py Local/motor-current.log Local/motor-adaptive.log
- .venv\Scripts\python python/plot_motor.py Local/motor-current.log Local/motor-adaptive.log Local/vision/motor.png

## Joint speed and steering

All Pilot instances reset and run motor adaptation unconditionally. Removed both the school toggle and the disabled evaluation arm. Earlier motor comparison commands using --arm apply to commit d211c47. Current eval_motor.py runs one adaptive trial per profile and seed. Old checkpoints evaluated via eval_fovea.py retain fixed cruise and escape logic. School always trains joint drive.

From the preserved 141,808-sample snapshot, two fish completed 900 ticks each in school-1798387721475564500. Final checkpoint at 143,608 samples and 35,680 updates. Both models score 36 options (four speed profiles times nine angular paths). The planner projects a brake for eight ticks before slow approach and a reverse for up to 20 ticks before stopping. A new choice is made every 50 ms. Emergency impact recovery can still override the planner. Only background fish perform extra speed exploration. Visible fish voluntarily chose 89 slow and 54 brake commands. Background exploration supplied 120 reverse commands. Scripted and reflex actions are excluded from voluntary counts.

Development panel of 12 moving targets starting at 108357221, reusing the same trained weights for scoring revisions

| Version | Reached | Clean | Contacts |
| --- | --- | --- | --- |
| Previous fixed cruise | 9 | 7 | 4 |
| Initial joint scoring | 1 | 0 | 5 |
| Discounted lost distance penalty | 7 | 5 | 2 |
| Also correct event weights for speed comparisons | 8 | 7 | 1 |

Initial scoring used fixed speed penalties [0, .45, 1.1, 2.5] plus a switching cost. Early deceleration disrupted timed routes. Final scoring charges half the discounted loss of forward distance in progress units capped at seven. Speed changes are evaluated against cruise at the same heading after correcting for positive class weights in the collision and arrival losses. The heading preference at cruise stays intact. The two scoring changes were made after fitting. The revised reverse command enforces minimum opposing thrust since the inertial estimate under compound turns led to weak retreat in the original maneuver test.

Simulated actuator checks used noiseless signed calibration pulses on permuted, coupled and redundant linear layouts (8, 8 and 12 measurements). Normalized command errors below 1e-6 across 160 commands per layout. A scripted Unreal test with coupled motors accelerated to an estimated 1.16 m/s, braked to -0.11 and reversed at -0.85 m/s. During retreat the depth changed 0.547 m and 35 of 36 ticks had negative thrust and simultaneous pitch and yaw rotation. This verifies commanded behavior only. No test on physical motors, nonlinear mappings or stronger currents. Weak simulator current unchanged. All 63 unit tests passed.

- .\school.cmd --resume python/runs/school-1798385337974606600/latest.pt --mixed --frames 900 *> Local/joint-live.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798385337974606600/latest.pt --learned-only --moving --first 108357221 --count 12 --slot 8 *> Local/joint-base.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798387721475564500/latest.pt --learned-only --moving --first 108357221 --count 12 --slot 8 *> Local/joint-calibrated.log
- .venv\Scripts\python python/check_actuators.py python/runs/school-1798385337974606600/latest.pt
- .venv\Scripts\python -u python/check_joint_drive.py python/runs/school-1798387721475564500/latest.pt *> Local/joint-maneuver-revised.log

Independent paired comparison on 12 new moving-target reefs from 135738983 with fixed weights, no probes, and mandatory adaptation for both controllers

| Checkpoint | Reached | Clean | Contacts | Mean closest (m) |
| --- | --- | --- | --- | --- |
| 141,808 fixed cruise | 8 | 6 | 3 | 0.755 |
| 143,608 joint drive | 7 | 7 | 0 | 0.784 |

Two arrivals became clean. One clean arrival was lost. The joint planner requested 1,820 cruise, 285 slow and 131 brake ticks. It used both angular axes above 0.01 rad/s together with reduced speed or braking on 76 ticks. No voluntary reverse or emergency escape in this panel. This comparison includes training and scoring changes and is too small to establish collision safety. The independent checkpoint is preserved. Live two-worker follow-up school-1798388896787652300 uses the revised scoring.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798385337974606600/latest.pt --learned-only --moving --first 135738983 --count 12 --slot 7 *> Local/drive-reference.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798387721475564500/latest.pt --learned-only --moving --first 135738983 --count 12 --slot 8 *> Local/drive-new.log
- .venv\Scripts\python python/compare_swims.py Local/drive-reference.log Local/drive-new.log --count 12
- .venv\Scripts\python python/plot_level.py Local/drive-reference.log Local/drive-new.log Local/vision/joint-drive.png --title 'Joint speed and steering on fresh reefs' --before 'Previous fish' --after 'Joint planner'
- .\school.cmd --resume python/runs/school-1798387721475564500/latest.pt --mixed --frames 4000 *> Local/drive-live.log

## Frozen navigation benchmark and predictive gaze behind coral

The latest checkpoint at 151,608 samples and 37,660 updates reached 6/12 moving targets, 4 clean, 2 contacts, mean closest 0.926 m on 12 reefs from seed 158402137. These seeds differ from earlier benchmarks. No evaluation seed was found in the available school training metrics.

Built the isolated school worker with build-school.ps1. Slot 9 with -TargetCheck -CoralCrossing adds a thick procedural coral trunk and crosses a sphere through the field of view. The body receives neutral commands and drifts in the existing weak flow. Eye motors run normally. Unreal logs 256 disk rays per eye and true bearing separately for post-run scoring. Full occlusion means all 512 rays hit coral. No score, task ID or timing signal goes to the gaze algorithm. The scorer chooses the longest fully blocked span. Both arms had identical ray counts and true bearings on every paired frame.

Pilot seed 201714331 exposed shadow errors with pure frame differencing. Two 21x21 appearance cues are from left-eye crops of that pilot's original fish. For sphere_eye.csv average 2x2 pixels in rows 114:156 and columns 21:63 of frame 28 of the -1 crossing. For sphere_right.csv use frame 20 of the +1 crossing and columns 200:242. Round to nearest integer. The experimental controller compensates for eye rotation, requires visual change and appearance similarity, then fits a weighted constant-velocity track to recent tangent-plane positions. It projects three ticks ahead, holds motion memory for up to 30 missed ticks and clears on strong body rotation. The direction of the sphere, speed, occlusion times and exit point are unknown to this controller.

12 paired runs from six separate reefs, both directions, 110/140/160/190 cm/s, offsets +/-16 cm. Hidden intervals lasted 450 to 850 ms. Accuracy means gaze within 8 degrees of the sphere center at the first unblocked sample, using yaw/pitch vector distance.

| Gaze | 200 ms early | 50 ms early | Mean error 50 ms early |
| --- | --- | --- | --- |
| Original | 4/12 | 4/12 | 10.20 degrees |
| Predictive | 9/12 | 10/12 | 5.50 degrees |

Straight ahead matched the original score. The predictor had a live track on 9/12 final hidden frames. It accepted no new sightings during full blockage. In 11/12 crossings two consecutive post-return measurements supported a track within 8 degrees of the moving target. Median time among these 11 was 600 ms. This includes late first acquisitions. Gaze alignment alone does not prove recognition. Both misses approached from the right. Specialization to one sphere size, two appearance examples and nearly stationary cameras limits generalization. This is an experimental gaze override in the crossing harness. No weight changes or deployment to the free-swimming policy. Full Unreal build and 67 unit tests passed. Replay uses lossless left-eye frames. The playback script was smoke tested with mock controls.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798388896787652300/latest.pt --learned-only --moving --first 158402137 --count 12 --slot 8 *> Local/latest-unseen.log
- .venv\Scripts\python -u python/coral_crossing.py python/runs/school-1798388896787652300/latest.pt *> Local/oc-pilot.log
- .venv\Scripts\python -u python/coral_crossing.py python/runs/school-1798388896787652300/latest.pt --modes original memory --first 218051707 --count 6 --speeds 110 140 160 190 --height 16 *> Local/oc-unseen.log
- .venv\Scripts\python python/score_coral.py python/runs/coral-1798393194041201000
- .venv\Scripts\python python/plot_coral.py python/runs/coral-1798393194041201000 Local/vision/coral-anticipation.png
- .venv\Scripts\python python/replay_coral.py python/runs/coral-1798393194041201000 Local/vision/coral-replay.html

## Free-swimming visual interception

Built the isolated school worker via build-school.ps1. The --swim-crossing course adds a procedural coral trunk to randomized reefs. A sphere starts on one side, crosses at 105 to 135 cm/s after a brief hold and continues at 10 cm/s. The weak current, collisions and mandatory motor calibration remain active. Scoring uses separate Unreal logs of sphere bearing and 512 sampled rays to the sphere. New course commands use stage 4 for sphere appearance. Actual trajectory is set by the isolated simulator flag, not the standard stage 4 motion.

The original optical tracker reset during turns. The swimming version uses the same appearance matching and short linear extrapolation strategy with two smaller image patches for a more distant sphere. The templates in swim_sphere.csv use first-frame stereo averages from two pilot swims, seeds 237155111 and 237230764. Average 2x2 pixels and round the crops [122:140,84:102] and [116:134,158:176] to 9x9. Neither pilot reef appears in the test. Assume a 6.8 m range plane for this familiar apparent diameter. The estimate is approximate, particularly for objects moving toward the fish. A per-fish filter integrates rotation and velocity from onboard sensors, fits up to ten sightings, and carries a trajectory for up to 36 ticks. The predicted bearing goes to the world model and eye controller. A 0.65 s lookahead biases yaw within a cumulative 0.095 radian budget while preserving the climb. The normal planner still scores 36 joint speed and steering choices. Ground truth never enters this controller. Memory resets per episode and during escapes.

The two-fish training pass used 850 ticks each, 405 updates, eight completed swims and no held-out seeds. The checkpoint advanced from 151,608 to 153,308 samples. The estimator is algorithmic. Training updates the world model and attention scheduler. No weights were overwritten in the original run. Unit suite passed 70 tests.

- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798388896787652300/latest.pt --learned-only --swim-crossing --first 237155111 --count 2 --slot 7 *> Local/intercept-pilot.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798388896787652300/latest.pt --learned-only --swim-crossing --first 252623111 --count 12 --slot 8 *> Local/intercept-base.log
- .\school.cmd --resume python/runs/school-1798388896787652300/latest.pt --intercept --swim-crossing --frames 850 *> Local/intercept-training.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798394350360874200/latest.pt --learned-only --swim-crossing --first 252623111 --count 12 --slot 8 *> Local/intercept-new.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798394350360874200/latest.pt --learned-only --swim-crossing --first 252623111 --count 12 --slot 7 --ablate-intercept *> Local/intercept-off.log
- .venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798388896787652300/latest.pt --learned-only --swim-crossing --first 252623111 --count 12 --intercept --slot 8 *> Local/intercept-original-memory.log
- .venv\Scripts\python python/score_interception.py python/runs/fovea-eval-1798394209589827000 python/runs/fovea-eval-1798394773293082000
- .venv\Scripts\python python/plot_interception.py python/runs/fovea-eval-1798394209589827000 python/runs/fovea-eval-1798395009278192900 python/runs/fovea-eval-1798394787145597100 python/runs/fovea-eval-1798394773293082000 Local/vision/free-intercept.png

### Paired free-swimming results

Each arm used the same 12 unseen reef seeds with weak current and adaptive motor control. Arrival means within 0.60 m. Clean arrivals exclude any coral contact.

| Weights | Prediction | Arrived | Clean | Contacts | Mean closest (m) |
| --- | --- | ---: | ---: | ---: | ---: |
| Original | Off | 8 | 6 | 2 | 0.663 |
| Original | On | 8 | 3 | 5 | 0.667 |
| Resumed | Off | 7 | 2 | 5 | 0.737 |
| Resumed | On | 8 | 2 | 6 | 0.716 |

Nine paired original-off and resumed-on swims had full coral occlusion in both runs. Gaps lasted 50-650 ms. At the last blocked frame the resumed fish retained 8 confident estimates, 6 within 8 degrees of the first unblocked bearing. Mean error across the 8 estimates was 6.03 degrees. The original retained none. Mean physical gaze error fell from 67.76 to 48.51 degrees, still large during climbs with a 22 degree downward eye limit. Paths differ and some gaps last only one tick. These sphere-specific trials do not establish long-term tracking.

Keep the original checkpoint as the navigation reference. Even with frozen original weights the predictor cost three clean arrivals. Next test steering toward the predicted point only after a candidate route clears coral, and compare on fresh seeds.

## Stereo clearance and multi-trajectory interception

Resumed the 153,308-sample interception checkpoint with two Unreal swimmers, active motor adaptation and the weak current. The 480 steps per swimmer added 960 samples and 220 world-model updates, ending at 154,268 samples and 38,285 updates in python/runs/school-1798395421607811900/latest.pt. Four full training episodes timed out without contact. The training seeds did not overlap this paired panel. Model fitting continues to use actual outcomes. The new geometric scores are hand-designed. See PLAN.md for assumptions.

The original 151,608-sample fish and three modes of the same new weights ran without exploration. The final time discount was introduced after observing excessive braking on this panel. It halves the clearance penalties about every five steps (0.87 per step). Treat that comparison as exploratory. Training and evaluation accept --discount-clearance or --no-discount-clearance. The stored run used full strength.

Commands from D:\Colony

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798388896787652300/latest.pt --learned-only --swim-crossing --first 392661421 --count 12 --slot 8 *> Local/routes-base.log
.\school.cmd --resume python/runs/school-1798394350360874200/latest.pt --passage --swim-crossing --frames 480 *> Local/routes-training.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --learned-only --swim-crossing --first 392661421 --count 12 --legacy-intercept --slot 7 *> Local/routes-legacy.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --learned-only --swim-crossing --first 392661421 --count 12 --slot 8 *> Local/routes-new.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --learned-only --swim-crossing --first 392661421 --count 12 --discount-clearance --slot 7 *> Local/routes-soft.log
.venv\Scripts\python python/plot_passage.py python/runs/fovea-eval-1798395315253814600 python/runs/fovea-eval-1798395771913326500 python/runs/fovea-eval-1798395771903204200 python/runs/fovea-eval-1798396085360657900 Local/vision/passage.png
```

| Mode | Reached / 12 | Clean | Contacts | Mean closest (m) | Brake ticks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 8 | 5 | 3 | 0.634 | 92 |
| Trained, legacy interception | 7 | 5 | 2 | 0.850 | 113 |
| Trained, stereo | 1 | 1 | 0 | 1.184 | 439 |
| Trained, time discount | 7 | 2 | 5 | 0.791 | 143 |

For both stereo comparisons with the original, 10 paired swims had complete occlusions. The original had no confident estimate at the last blocked step. Each stereo mode had six, three within 8 degrees of the first unblocked bearing. Mean error among the six was 6.65 degrees at full strength and 6.66 with discounting. Physical gaze error remained around 71 degrees. No improvement in clean arrivals. Keep the original as reference. Next distinguish the target from static obstacles in the map, measure actual stopping response from calibration swims and evaluate fresh seeds. All 73 Python tests passed.

## Binocular depth planning

Added the staged binocular depth and motion parallax plan to PLAN.md. The next experiment is a frozen stereo replay with known-depth scoring and confidence overlays. No controller, model or training state changed.

## Calibrated stereo replay

The worker publishes actual horizontal FOV, baseline in metres and toe in the remaining 12 bytes of the header. Synchronized stereo and measured gaze drive binocular.py. A separate left-eye depth capture on the isolated StereoBench worker writes an acknowledgement and axial depth in metres to disk for scoring only. The matcher estimates subpixel disparity from brightness differences between adjacent projected patches. Confidence combines texture, uniqueness, residual and left/right consistency. It is not a calibrated probability.

Reproduce with build-school.ps1, then the following commands. Substitute the newly printed run directory for the recorded one.

```powershell
.venv\Scripts\python python/capture_stereo.py
.venv\Scripts\python python/report_stereo.py python/runs/stereo-1798396858159231900 Local/vision/stereo
```

Six reef seeds, three yaw/pitch pairs in degrees (0,0), (20,-15), (-32,22). No learning. The dense replay accepted 439,823 pixels at reference depths up to 8 m (68.9%). Median absolute error fell from 27.9 cm at whole pixels to 12.0 cm on the identical mask. This isolates refinement and does not compare end-to-end planners. P90 error was 81.6 cm. Median errors for successive 2 m bins were 3.9, 9.0, 33.1 and 91.9 cm. Beyond 8 m median error worsened from 2.01 to 3.45 m among matches up to 100 m. Confidence >=0.7 reduced median error to 7.0 cm within 8 m but covered just 4.3% of eligible pixels.

The 9 by 9 sparse lattice accepted 594/787 eligible samples and had median error 12.25 cm. Three-thread CPU median was 22 ms per sparse pair versus 343 ms dense. This excludes capture and control. Training and evaluation support --subpixel with the stereo planner. Existing checkpoints retain the original mode. No navigation benchmark or weight update was performed. The isolated UE build and 76 unit tests passed. Verified frame selection and pixel inspection in a JS test harness across 18 views. Outputs are Local/vision/stereo.html, stereo.png and stereo.json.

## Static-scene motion parallax

- .venv\Scripts\python python/capture_parallax.py
- .venv\Scripts\python python/report_parallax.py python/runs/parallax-1798397401775791100 Local/vision/parallax

Use the new capture folder printed by the first command when rerunning. Each of the six existing stereo reef seeds had an eye movement control, a straight swim and a turning swim with gaze directed off axis. These were scripted sensor trials with a stationary target and weak current. No training, navigation change or model promotion. Ground truth stayed in offline scoring.

Integrate gyro and gravity-compensated acceleration from rest with the left camera mount and measured gaze. Reproject between ticks 12 and 19 in both directions, reject short or ill-conditioned baselines, and blend compatible inverse depths only at accepted stereo points. No visual correction of accumulated pose drift yet. Control travel was about 1 mm and caused no updates. Estimated travel during swimming was 33.6 to 34.1 cm.

For reference depths up to 8 m, 335,202 of 448,837 swimming pixels had stereo estimates. Median error on those same pixels fell from 9.82 to 9.18 cm. Of those, 51,608 were refined (15.4%). Median error there fell from 6.81 to 5.11 cm, with 58% improving and 42% worsening. On updated turning pixels it fell from 6.09 to 3.56 cm. At 4 to 8 m, median error over all accepted swimming matches fell from 55.66 to 54.54 cm, versus 25.03 to 17.79 cm on the 5,400 updated matches. At 8 to 100 m the overall 90th percentile remained over 20 m. These are correlated pixels from short trials, not independent navigation outcomes.

Three-thread dense CPU median was 682 ms per moving pair. All 78 tests passed. Node harness exercised the replay selector and pixel readout across 54 combinations. Results are in Local/vision/parallax.html, parallax.png and parallax.json.

## Sparse motion parallax, odometry and target motion

Every third step the controller samples 49 stereo patches, tracks them into a previous left image up to 300 ms old, and uses a robust translation fit with gyro rotation. It excludes the detected sphere neighborhood from landmark fitting. Updates to inverse depth require perpendicular displacement and small residuals. An appearance detector trained on separate calibration and crossing images supplies sphere centers. Eye pose, body rotation and estimated translation compensate apparent motion before a linear fit over five to nine sightings. The transverse still threshold is 0.34 m/s. The static map and the predictive interception planner consume the results. Both motor adaptation and the previous navigation weights were preserved.

After building the isolated school worker, run the following and substitute the new run folders as needed. The appearance detector CSV is included.

```powershell
.venv\Scripts\python python/capture_odometry.py
.venv\Scripts\python python/capture_odometry.py --first 5879271
.venv\Scripts\python python/fit_odometry_detector.py python/runs/odometry-1798397838785588300 python/odometry_detector.csv --crossings python/runs/fovea-eval-1798395315253814600
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 7599321 --count 4 --slot 8 *> Local/odom-final.log
.venv\Scripts\python python/score_odometry.py python/runs/odometry-1798397917846078500 --loop python/runs/fovea-eval-1798398298517858300
.venv\Scripts\python python/plot_odometry.py python/runs/odometry-1798397917846078500/scores-0.0.json python/runs/fovea-eval-1798398298517858300 Local/vision/odometry.png
```

The 18 paired 1.2 s sensor trials covered six evaluation reefs, stationary targets and two lateral directions at 0.7 to 1.3 m/s. After the initial hold and velocity window, 191 of 216 correlated frames were classified correctly, 25 were unknown. None of the reported classes was wrong. Median absolute lateral speed error on classified frames fell from 2.04 m/s for uncompensated image motion at the same assumed range to 0.108 m/s. The tests include deliberate changes of gaze. The position endpoint median fell from 4.85 to 3.02 mm with landmark updates, but p95 rose from 5.86 to 6.96 mm. With a simulated 0.1 m/s^2 lateral bias the median fell from 6.86 to 5.25 cm. Of 3,757 accepted stereo samples within 8 m, 784 were refined. On those, median depth error increased from 7.91 to 9.09 cm while p95 fell from 83.1 to 60.4 cm. Across all matches median error was 11.32 vs 11.36 cm.

Initial free trials exposed false matches during climbs. Added hard negative examples and older crossing images, batched independent world model projections at inference and cached the angular response. Final four swims were a timing panel on the same seeds used for development. No navigation gain is inferred. Only 37 of 749 frames had fresh target motion classifications. All four had the expected initial direction and the tracker could coast. Two arrivals, one clean. Measured from sensor availability to action including trace instrumentation, median 34.28 ms, p95 45.43 ms, max 71.93 ms, 16 of 749 above 50 ms. Through the next Unreal observation, median 60.01 ms, p95 76.18 ms, 740 above 50 ms. Sparse perception alone median 3.49 ms and p95 10.13 ms on 450 replay frames. No hard deadline guarantee. Isolated UE build and all 81 tests passed.

## Reacquisition benchmark and resumed school run

The reference was the 154,268-sample school checkpoint with visual odometry and discounted clearance, the same settings as the previous timing experiment. Four separate pilot reefs supplied 321 scaled training examples for the near-view detector. The detector uses the existing patch classifier architecture with separate weights. Unreal labels supplied training targets and offline scores only. Runtime uses visual, inertial and gaze measurements.

The first training attempt encountered a missing thrust reading on an escape map reset. Initialize the map and take current motor feedback during reset. The completed two-fish run restarted from the unchanged reference. It added 1,200 samples and 280 updates to python/runs/school-1798399019708365400/latest.pt. Five complete training swims plus partial trajectories used seven seeds disjoint from evaluation. No live training remains. The frozen recognition arm had launched before the fix. Its last swim hit the same reset bug and was rerun separately on exactly that seed. Scoring merges disjoint seed sets with their own labels.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 490139 --count 4 --slot 7 *> Local/reacquire-pilot.log
.venv\Scripts\python python/fit_reacquire.py python/runs/fovea-eval-1798398679818293700 python/near_sphere.csv
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 86897103 --count 8 --slot 8 *> Local/reacquire-base.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --odometry --reacquire --learned-only --swim-crossing --discount-clearance --first 86897103 --count 8 --slot 8 *> Local/reacquire-frozen.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798395421607811900/latest.pt --odometry --reacquire --learned-only --swim-crossing --discount-clearance --first 87426674 --count 1 --slot 8 *> Local/reacquire-last.log
.\school.cmd --resume python/runs/school-1798395421607811900/latest.pt --reacquire --discount-clearance --swim-crossing --frames 600 *> Local/reacquire-resumed.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798399019708365400/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 86897103 --count 8 --slot 7 *> Local/reacquire-new.log
.venv\Scripts\python python/plot_reacquire.py python/runs/fovea-eval-1798398696920346700 python/runs/fovea-eval-1798398924258521500 python/runs/fovea-eval-1798399483791973900 Local/vision/reacquire.png --retry python/runs/fovea-eval-1798399266517694600
```

Use each new run's folder when reproducing. Omit the retry if the frozen panel completes. Compare accepted visual positions with the left/right midpoint bearing from offline Unreal labels. Require two accurate initial sightings in the first 20 frames, at least ten consecutive frames outside the central camera view or mostly blocked during the climb, and a later observable center. Observable means within a four-pixel image margin with at least half of the sphere rays clear. From step 40 onward count the first pair of live sightings within 8 degrees in three frames, timing from the first return to view. This excludes predictions alone. Two reefs lacked verified initial sightings. All eight count toward navigation.

| Variant | Confirmed again / 6 | Arrivals / 8 | Clean / 8 | Contacts | Correct post-climb observations / visible frames |
| --- | ---: | ---: | ---: | ---: | ---: |
| Current | 1 | 5 | 3 | 2 | 4 / 577 |
| Recognition on original weights | 5 | 6 | 3 | 4 | 478 / 591 |
| Recognition after training | 5 | 6 | 1 | 5 | 486 / 599 |

Successful reacquisitions took 100 to 150 ms of simulated time with the new checkpoint. Both recognition variants missed the one reef solved by the prior fish. The final run exceeded 50 ms on 75 of 1,405 decisions (median 37.82, p95 50.46 ms). Timing is not comparable across arms because concurrent workloads varied. Clean arrivals regressed, so retain the original navigation checkpoint. The small panel measures repeated sphere detection, not discrimination of multiple identical targets. Local/vision/reacquire.png shows the first eligible example. All 86 Python tests passed.

## Learned attention benchmark

Starting from python/runs/school-1798399019708365400/latest.pt, the shared network learned a prior from 882 previous training contexts (369 path, 257 watch, 256 pursue) and received 277 online updates in two parallel swims per step. Training covered 1,440 samples with seven completed swims and two partial trajectories, nine training seeds disjoint from the evaluation set. The world model received 340 updates. The new checkpoint python/runs/school-1798400377959762000/latest.pt has 156,908 samples and 38,905 world updates. The original checkpoint is unchanged.

Commands from the workspace root. When reproducing, use the newly printed run folders.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798399019708365400/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 187537113 --count 8 --slot 7 *> Local/decision-base.log
.\school.cmd --resume python/runs/school-1798399019708365400/latest.pt --decision --swim-crossing --frames 720 *> Local/decision-training.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798400377959762000/latest.pt --odometry --learned-only --swim-crossing --discount-clearance --first 187537113 --count 8 --slot 7 *> Local/decision-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798400377959762000/latest.pt --no-decision --odometry --learned-only --swim-crossing --discount-clearance --first 187537113 --count 8 --slot 7 *> Local/decision-off.log
.venv\Scripts\python python/plot_decision.py python/runs/fovea-eval-1798400273272503800 python/runs/fovea-eval-1798400962671293900 python/runs/fovea-eval-1798400829704417000 Local/vision/decision.png
```

The prior and replay critic use sensor-derived features at inference. Progress, contact and arrival labels enter training rewards only. The live evaluations used frozen weights without exploratory choices. The two resumed modes ran sequentially with no trainer. The final part of the previous checkpoint benchmark overlapped worker startup, so treat earlier latency as descriptive only. The 51 ms criterion applies to observation-to-command p95, excluding the subsequent Unreal step.

| Mode | Arrivals / 8 | Clean / 8 | Contacts | Reacquired / 7 | Decision p95 |
|---|---:|---:|---:|---:|---:|
| Previous | 6 | 3 | 3 | 7 | 67.60 ms |
| Resumed, decisions off | 7 | 4 | 3 | 7 | 49.89 ms |
| Resumed, decisions on | 7 | 3 | 4 | 7 | 50.64 ms |

Clean arrivals require reaching within 60 cm without coral contact. One reef lacked a confirmed initial sighting and was excluded only from reacquisition. The learned controller chose pursuit on 670 frames, path on 429 and watch on 257. Median decision time was 38.56 ms and p95 including the Unreal step was 81.08 ms. All 90 tests passed.

Keep the learned network experimental. Use --no-decision with the resumed checkpoint for the strongest clean arrival count on this small panel. The extra arrival was also achieved with learned decisions off. The paired trials give no evidence yet of safer navigation with learned decisions enabled.

## Conflict fine-tuning and edge sampling

The decision network received 80 offline gradient steps on the last training log. Three training encounters yielded 48 correlated conflict frames out of 1,334 available contexts. The path choice rose from 16 to 48 on these frames and from 378 to 453 on the other contexts. The optimizer also penalized changes to the value estimates and ordinary decisions. No new simulator samples entered training. This isolates the effect of changing decision weights on the same world model. Evaluation used eight new seeds per frozen controller. The original weights remain available.

Reproduction from the workspace root with an unused destination folder and slot 7 free

```powershell
.venv\Scripts\python python/refine_attention.py python/runs/school-1798400377959762000 python/runs/attention-conflict-01
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798400377959762000/latest.pt --no-decision --odometry --learned-only --swim-crossing --discount-clearance --first 213654101 --count 8 --slot 7 *> Local/risk-off.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/attention-conflict-01/latest.pt --decision --odometry --learned-only --swim-crossing --discount-clearance --first 213654101 --count 8 --slot 7 *> Local/risk-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798400377959762000/latest.pt --decision --odometry --learned-only --swim-crossing --discount-clearance --first 213654101 --count 8 --slot 7 *> Local/risk-prior.log
.venv\Scripts\python python/plot_decision.py --conflict python/runs/fovea-eval-1798403152285208100 python/runs/fovea-eval-1798403407808981000 python/runs/fovea-eval-1798403282280346700 Local/vision/conflict.png
.venv\Scripts\python python/audit_edges.py python/runs/stereo-1798396858159231900
```

Replace evaluation folders in the plot command with the new off, original and fine-tuned run folders in that order.

Offline stereo replay used 18 calibrated pairs from six reefs. Each variant proposed 49 locations per pair. The edge sampler moved each site up to 12 pixels horizontally to maximize horizontal contrast. The optional reverse check required a sub-half-pixel return. Logistic regression used stereo residuals, inverse depth, contrast and the reverse check to estimate match accuracy. Each reef was held out with all three of its views. Labels came from the isolated depth bench. Counts below measure sample yield across different locations. They do not imply better coverage of a specific coral branch.

| Sites | Within 10% at true depth up to 2 m | Estimated within 2 m but actually farther | Within 10% at true depth up to 8 m | Median error up to 8 m |
|---|---:|---:|---:|---:|
| Fixed | 14 | 5 | 248 | 13.69 cm |
| Edges | 22 | 19 | 305 | 11.82 cm |
| Edges with reverse check | 21 | 16 | 301 | 11.35 cm |
| Edges with classifier | 21 | 16 | 264 | 8.79 cm |

Keep the fixed live grid. The classifier improved median error among accepted matches but retained too many false near surfaces for steering. The offline classifier was excluded from live timing.

| Frozen controller | Reached | Clean | Contacts | Reacquired | Decision p95 |
|---|---:|---:|---:|---:|---:|
| Decisions off | 6/8 | 3/8 | 3 | 7/7 | 52.85 ms |
| Original attention | 7/8 | 3/8 | 4 | 7/7 | 49.96 ms |
| Fine-tuned attention | 8/8 | 4/8 | 4 | 7/7 | 52.00 ms |

One initial sighting was unverified. Fine-tuned attention had two wrong post-climb estimates, 35.09 ms median decision latency and 85.51 ms p95 including Unreal. The runs overlapped some offline analysis so small timing differences may reflect system load. Keep the checkpoint experimental. It missed 51 ms p95 and contacts stayed flat against original attention. All 95 tests passed.

## Obstacle perception training

The network started with 400 optimizer steps on 4,096 noisy synthetic apertures. Accuracy on 1,024 independent apertures (generator seed 123) was 95.2% before swimming and 95.4% after. These labels test the known half extents against a rectangular opening. They cannot measure safe passage through real coral.

Two fish resumed attention-conflict-01 for 540 steps each. The checkpoint now holds 157,988 samples, 39,155 world updates and 172 online obstacle updates from 719 labeled examples including 48 positive windows. Consecutive windows share events. Three swims finished and two were truncated by the training budget. The new checkpoint stores the model, optimizer, RNG, counters and replay. Pending windows reset with each new swim.

Commands use the folders from this run. Substitute the new output folders when reproducing.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/attention-conflict-01/latest.pt --decision --odometry --learned-only --swim-crossing --discount-clearance --first 234103187 --count 8 --slot 7 *> Local/opening-base.log
.\school.cmd --resume python/runs/attention-conflict-01/latest.pt --decision --obstacle --swim-crossing --frames 540 *> Local/opening-train.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798403744614472400/latest.pt --obstacle --decision --odometry --learned-only --swim-crossing --discount-clearance --first 234103187 --count 8 --slot 7 *> Local/opening-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798403744614472400/latest.pt --no-obstacle --decision --odometry --learned-only --swim-crossing --discount-clearance --first 234103187 --count 8 --slot 7 *> Local/opening-off.log
.venv\Scripts\python python/refine_openings.py python/runs/school-1798403744614472400 python/runs/openings-sparse-02
.venv\Scripts\python -u python/eval_fovea.py python/runs/openings-sparse-02/latest.pt --obstacle --decision --odometry --learned-only --swim-crossing --discount-clearance --first 234103187 --count 8 --slot 7 *> Local/opening-sparse.log
.venv\Scripts\python python/plot_openings.py python/runs/fovea-eval-1798403652273792300 python/runs/fovea-eval-1798404270275382800 python/runs/fovea-eval-1798404475531120100 Local/vision/openings.png
.venv\Scripts\python python/score_reacquire.py python/runs/fovea-eval-1798404035082366400 | Select-Object -First 2
```

The original scorer never changed the selected candidate across eight evaluation swims. The sparse variant adds 320 offline updates with one to five landmarks per aperture, 4 cm standard deviation scan offsets, balanced synthetic sparse labels, dense apertures and oversampled contact replay from the training checkpoint. An initial unbalanced sparse trial gave 90.8% blocked recall but 16.0% clear recall. Only the balanced version was evaluated in Unreal. It identified 87.3% of blocked and 22.6% of clear sparse synthetic openings at a 0.5 cutoff (64.4% overall versus 49.5% before refinement). Dense accuracy was 95.7%. The planner uses continuous scores. These diagnostic sets were reused during development. The reefs were excluded from training but the sparse variant was developed after seeing the first controller's results, so this is exploratory.

| Controller | Reached | Clean | Contacts | Reacquired | Decision p95 |
|---|---:|---:|---:|---:|---:|
| Current attention fish | 8/8 | 5/8 | 3 | 7/7 | 67.92 ms |
| Resumed, scoring off | 7/8 | 3/8 | 4 | 7/7 | 83.53 ms |
| Resumed, initial scorer | 7/8 | 3/8 | 4 | 7/7 | 116.44 ms |
| Resumed, sparse scorer | 7/8 | 3/8 | 4 | 7/7 | 85.60 ms |

All seven sparse reroutes among 1,351 steps occurred within 0.70 to 1.19 m of the target. No paired outcome changed. The largest change was on reef 234103187, step 153. The target fills much of both images. Audit possible target contributions to stereo landmarks before increasing the weight. One seed lacked verified initial sighting and was excluded only from reacquisition. No arm met the 51 ms criterion. Sparse round-trip p95 was 128.60 ms. System load varied and baseline evaluation overlapped training startup. Do not infer network overhead from between-run timing differences. Retain the pre-training checkpoint. All 100 tests passed.

## Multi-resolution map trial

Started from the preferred attention-conflict-01 fish. The obstacle perception experiment remained disabled. Two parallel swimmers completed 420 steps each, three complete episodes and two partial swims across five training seeds. The run ended at 157,748 samples and 39,095 world updates (+190). Spatial scoring changed 12 candidate selections across 840 training steps. The run recorded 141 scans of the first fish. Start each unseen reef with no remembered cells or places.

Reproduction commands from the project root. Substitute the new training and evaluation folders as needed.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/attention-conflict-01/latest.pt --decision --odometry --learned-only --swim-crossing --discount-clearance --first 251457623 --count 8 --slot 7 *> Local/map-base.log
.\school.cmd --resume python/runs/attention-conflict-01/latest.pt --decision --mapping --map-view --swim-crossing --frames 420 *> Local/map-train.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798405217948457700/latest.pt --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 251457623 --count 8 --slot 7 *> Local/map-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798405217948457700/latest.pt --no-mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 251457623 --count 8 --slot 7 *> Local/map-off.log
.venv\Scripts\python python/map_view.py python/runs/school-1798405217948457700 Local/vision/spatial.html
.venv\Scripts\python python/score_reacquire.py python/runs/fovea-eval-1798405021512415000 python/runs/fovea-eval-1798405639945261800 python/runs/fovea-eval-1798405496684024500
```

| Frozen controller | Reached | Clean | Contacts | Reacquired | Decision p95 |
|---|---:|---:|---:|---:|---:|
| Preferred attention checkpoint | 8/8 | 3/8 | 5 | 7/7 | 51.16 ms |
| Resumed without spatial scoring | 4/8 | 4/8 | 0 | 7/7 | 48.39 ms |
| Resumed with spatial scoring | 4/8 | 4/8 | 0 | 7/7 | 54.88 ms |

Mapping changed four of 1,563 trajectory choices and no paired outcome. Each mapped swim built 14 or 15 places. Closest distances on the four misses were 0.68 to 0.78 m against a 0.60 m threshold. Round trip p95 was 86.82 ms with memory. The zero-contact result held with memory off, so there is no demonstrated incremental safety benefit. Keep this checkpoint experimental and the previous fish available. Evaluate longer routes with revisits before judging graph utility. All 106 tests passed and 141 exported camera-map frames decoded successfully.

## Active stereo and gaze trial

The mapped checkpoint resumed for 420 steps per fish. The new checkpoint python/runs/school-1798407184002066300/latest.pt contains 158,588 samples and 39,285 world model updates. Five training seeds were separate from the evaluation panel. Three training episodes ended and two remained partial. The active policy learned from 176 completed, uninterrupted windows. All evaluations used frozen parameters.

Reproduce from the project root and replace the printed run paths as appropriate.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798405217948457700/latest.pt --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 272634501 --count 8 --slot 7 *> Local/active-base.log
.\school.cmd --resume python/runs/school-1798405217948457700/latest.pt --decision --mapping --active --map-view --swim-crossing --frames 420 *> Local/active-train.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798407184002066300/latest.pt --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 272634501 --count 8 --slot 7 *> Local/active-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798407184002066300/latest.pt --no-active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 272634501 --count 8 --slot 7 *> Local/active-off.log
.venv\Scripts\python python/map_view.py python/runs/school-1798407184002066300 Local/vision/active.html
.venv\Scripts\python python/bench_robot.py python/runs/school-1798407184002066300/latest.pt python/runs/fovea-eval-1798407421284677700/gaze-0-learned.json --bundle Local/vision/robot-bench.zip
.venv\Scripts\python python/score_reacquire.py python/runs/fovea-eval-1798407035695350400 python/runs/fovea-eval-1798407559377541300 python/runs/fovea-eval-1798407421284677700
```

| Controller | Reached | Clean | Contacts | Reacquired | Decision p95 |
|---|---:|---:|---:|---:|---:|
| Original mapped fish | 2/8 | 2/8 | 0 | 7/7 | 51.99 ms |
| Retrained fixed | 5/8 | 2/8 | 3 | 7/7 | 52.65 ms |
| Retrained active | 4/8 | 2/8 | 2 | 7/7 | 52.56 ms |

One initial sighting was unverified. Across 400 scans per retrained arm (first 150 ticks per reef), mean fan confidence rose from 0.04122 to 0.05882 while mean accepted matches fell from 14.83 to 14.44. More evidence is not proof of better geometry. Sector counts were 146 centre, 2 left, 151 right, 12 up and 89 down. Check this bias with mirrored reefs before promotion. No controller improved clean arrivals or met 51 ms p95 in live evaluation.

The extracted benchmark archive ran two measured passes after one warm-up on a Ryzen 7 2700X using one PyTorch CPU thread. It replayed 322 timed steps from the first active evaluation swim. Median 31.45 ms, p95 49.59 ms, p99 64.60 ms. Inputs are recorded and the control output has no effect on them. Camera acquisition and physical actuator latency are excluded. No embedded hardware was tested. Verified all 141 replay images, archive integrity and 110 tests.

## Physics-based map error audit

Eight earlier active stereo swims supplied 209,201 training cell observations. A separate set of eight new reefs supplied 210,262 observations. Five snapshots per swim were taken at 1.5 s intervals through 7.5 s. The first collection failed during feature construction before labels were generated. The corrected collection used geo-train2. The new network ran 1,000 minibatch updates. All other weights stayed frozen. The threshold was 87.5% confidence in either class. Repeated cells and snapshots are correlated.

| Metric | Original | Calibrated |
|---|---:|---:|
| Confident observations | 3,226 | 2,890 |
| False obstacles at high confidence | 61 | 22 |
| Missed obstacles at high confidence | 34 | 19 |
| Errors among top 2,890 scores by confidence | 92 | 41 |
| Wrong classes across all cells | 7,728 | 7,041 |
| Brier score | 0.11546 | 0.11421 |

Of the 95 original confident errors, 41 persisted, 52 became uncertain but still wrong and two changed to the right class. The 50 cm grid accounted for 36 remaining confident errors and the 15 cm grid for five. The independent calibrated swims produced the same aggregate map scores. The gallery uses the original observations with both readouts. Dark areas outside queried geometry have no label.

Both policies reached 5/8, with four clean arrivals, one contact and 8/8 eligible reacquisitions. The memory term changed seven choices before training and zero after. Mean remembered points available per tick fell from 2.78 to 0.83. Decision p95 was 74.40 ms before and 59.68 ms after. Baseline overlapped the isolated label worker, so no latency improvement can be inferred. Both exceeded the 51 ms budget. No promotion. Unreal build and 113 tests passed. Verified decoding all 95 gallery images.

Commands use fresh output folders. Replace run paths with the printed folders on repetition.

```powershell
.\build-school.ps1
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798407184002066300/latest.pt --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 294028111 --count 8 --slot 7 *> Local/truth-before.log
.venv\Scripts\python -u python/audit_map.py collect python/runs/fovea-eval-1798407421284677700 python/runs/geo-train2 *> Local/geo-train.log
.venv\Scripts\python -u python/audit_map.py collect python/runs/fovea-eval-1798409112077617100 python/runs/geo-valid *> Local/geo-valid.log
.venv\Scripts\python python/audit_map.py fit python/runs/geo-train2 python/runs/school-1798407184002066300/latest.pt python/runs/geo-cal1
.venv\Scripts\python python/audit_map.py compare python/runs/geo-valid python/runs/geo-cal1/latest.pt
.venv\Scripts\python -u python/eval_fovea.py python/runs/geo-cal1/latest.pt --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 294028111 --count 8 --slot 7 *> Local/truth-after.log
.venv\Scripts\python -u python/audit_map.py collect python/runs/fovea-eval-1798409386562856700 python/runs/geo-after *> Local/geo-after.log
.venv\Scripts\python python/audit_map.py compare python/runs/geo-after python/runs/geo-cal1/latest.pt
.venv\Scripts\python python/score_reacquire.py python/runs/fovea-eval-1798409112077617100 python/runs/fovea-eval-1798409386562856700
.venv\Scripts\python python/map_errors.py python/runs/geo-valid python/runs/geo-after python/runs/geo-cal1/latest.pt Local/vision/reef-errors.html
```

## Adaptive resolution and uncertainty-driven exploration

The calibrated parent checkpoint remained unchanged. A shared controller resumed for two swimmers and 420 steps each. Three episodes finished and two ended at the sample limit. Training used five seeds separate from evaluation. The resulting checkpoint has 159,428 samples and 39,475 world updates. Training initiated 19 investigations, with four estimated new viewpoints and two nearby returns. The thresholds use measured odometry and have no simulator pose assistance. Inspection is a fixed rule over learned confidence and map evidence. Existing trainable policies continued updating.

Run from the project root, substituting the resulting school and evaluation directories. The offline geometry worker must be built with build-school.ps1. It alone receives the query boxes for collision labels after the swim. Live mapping uses only sensors and previously trained weights.

```powershell
.venv\Scripts\python -u python/eval_fovea.py python/runs/geo-cal1/latest.pt --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 312534717 --count 8 --slot 7 *> Local/refine-base.log
.\school.cmd --resume python/runs/geo-cal1/latest.pt --active --mapping --decision --refine --map-view --swim-crossing --frames 420 *> Local/refine-train.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798410778250051500/latest.pt --refine --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 312534717 --count 8 --slot 7 *> Local/refine-on.log
.venv\Scripts\python -u python/eval_fovea.py python/runs/school-1798410778250051500/latest.pt --no-refine --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 312534717 --count 8 --slot 7 *> Local/refine-off.log
.venv\Scripts\python python/score_reacquire.py python/runs/fovea-eval-1798410644815078500 python/runs/fovea-eval-1798411129511964600 python/runs/fovea-eval-1798410997356052900
$ErrorActionPreference="Stop"
foreach ($arm in 'base','on','off') {
    $source = (Get-Content "Local/refine-$arm.log" -Head 1).Split(' ')[0]
    .venv\Scripts\python -u python/audit_map.py collect $source "python/runs/refine-labels-$arm" *> "Local/refine-labels-$arm.log"
    if ($LASTEXITCODE -ne 0) {Get-Content "Local/refine-labels-$arm.log" -Tail 14; exit 1}
}
.venv\Scripts\python python/score_refinement.py python/runs/geo-cal1/latest.pt python/runs/refine-labels-base python/runs/refine-labels-on python/runs/refine-labels-off
.venv\Scripts\python python/map_view.py python/runs/school-1798410778250051500 Local/vision/refine.html
```

| Mode | Reached | Clean | Contacts | Reacquired | Wrong post-climb sightings | Decision p95 |
|---|---:|---:|---:|---:|---:|---:|
| Calibrated baseline | 4/8 | 1 | 3 | 6/6 | 4 | 51.86 ms |
| Resumed, refinement off | 4/8 | 1 | 3 | 6/6 | 25 | 52.44 ms |
| Resumed, refinement on | 4/8 | 2 | 2 | 6/6 | 28 | 56.46 ms |

With refinement on, 23 inspections produced six estimated second viewpoints and five nearby returns. All six were on swims that missed with all three controllers. The single gain against the disabled run was reef 312837329. The spatial scoring term did not directly reorder a trajectory in either resumed arm, so the extra clean arrival cannot be attributed to finer obstacle scoring alone. Round trip p95 for refinement was 82.86 ms.

| Mode | Standard cell observations | Wrong | Confident errors / confident | False blocked / false free at high confidence | Brier |
|---|---:|---:|---:|---:|---:|
| Baseline | 209333 | 6634 | 48 / 2914 | 30 / 18 | 0.11391 |
| Off | 209811 | 6620 | 51 / 3298 | 25 / 26 | 0.11235 |
| On | 210617 | 6691 | 50 / 3232 | 26 / 24 | 0.11257 |

The most confident equal fractions had error rates 1.65%, 1.51% and 1.47% respectively. At the 87.5% cutoff the refined main grid had more confident misses than baseline. Overall accuracy stayed around 96.8%. These observations share map history and sample different locations between controllers.

Among 486 observed child boxes selected for uncertainty, applying the parent estimate directly to every child classified 98 correctly, versus 362 with subdivision. The child Brier score improved from 0.2890 to 0.2017. All selected parents leaned occupied. Only 31 of 98 true occupied children were detected, and predicting every child clear would get 388 correct. Of 39 confident child calls, ten were wrong, including eight missed obstacles. Treat these estimates as experimental. Never infer safety solely from a clear child vote. Keep the original checkpoint preferred. All 117 tests passed and all 141 exported frames decoded.

## Pectoral inspection and matched reef audit

The initial steering experiment (school-1798411912793389000) used a yaw excursion and countersteer. It is superseded by direct lateral force and its checkpoint does not enable pectoral control. Rebuilt the isolated school worker. A no-drive probe on seed 39021 integrated the lateral accelerometer over 22 ticks with ten active ticks. Estimated drift was −0.16 cm with no stroke, +25.04 cm with right thrust and −17.02 cm with left thrust. Measured yaw stayed zero. This is a sensor check under weak current.

Resumed school-1798410778250051500 with --active --mapping --decision --refine --lateral --map-view --swim-crossing --frames 300. Two swimmers generated 600 steps and 130 optimizer updates to school-1798412186426060900/latest.pt. No change to the preferred checkpoint. Local/vision/fin.html has 101 decoded frames. The visible fish starts a left stroke at frame 64. All 122 tests passed.

Eight matched reefs from 333018917 with stride 75653, frozen checkpoints, identical rebuilt worker, weak current and moving sphere. Evaluation options were --refine --active --mapping --decision --odometry --learned-only --swim-crossing --discount-clearance --first 333018917 --count 8 --slot 7. The fin run used --lateral, the disabled run --no-lateral. Directories under python/runs use prefix fovea-eval-.

| Mode | Run | Clean / reached | Contacts | Second views / supported | Control p95 |
|---|---|---|---|---|---|
| Original | 1798412625722880200 | 3 / 4 | 1 | 5 / 2 | 55.98 ms |
| Resumed off | 1798412497119225200 | 5 / 5 | 0 | 4 / 0 | 55.16 ms |
| Resumed on | 1798412366213088100 | 5 / 5 | 0 | 7 / 1 | 56.38 ms |

The extra arrival on 333245876 and avoided contact on 333321529 occurred with both resumed modes. Both missed the same three reefs. All controllers reacquired on eight swims and exceeded 51 ms at p95. Eleven maneuvers on five reefs shifted the body an estimated median 10.7 cm farther toward the requested side than in the matched off windows. Ten windows lasted 0.9 s and one ended at 0.2 s. This includes changes in swimming path and current. Few of the inspection sites produced supporting returns.

Physics audits in fin-labels-base, fin-labels-off and fin-labels-on used ticks 30 through 150 at 30-tick intervals. Each mode saw 93635 common observations, including 6495 occupied. Counts are correlated across time.

| Mode | Wrong on common cells | Occupied detected | Common Brier | Wrong on all observed cells | Confident errors | Fine occupied detected |
|---|---|---|---|---|---|---|
| Original | 3310 | 4415 | 0.10887 | 6731 / 212922 | 67 / 3589 | 21 / 66 |
| Resumed off | 3365 | 4424 | 0.10879 | 6509 / 208477 | 58 / 3425 | 17 / 78 |
| Resumed on | 3319 | 4425 | 0.10866 | 6556 / 209301 | 42 / 3450 | 16 / 85 |

Confident false-free counts were 25, 23 and 20 respectively. The fine cells cover different uncertain locations. The small sample and weak fine recall warrant keeping the controller experimental. Next test a second stereo fixation timed to the measured sideways displacement, since many inspections stop directing gaze before the body finishes coasting.

## Next experiment planned

Added the coordinated gaze and pectoral inspection experiment to PLAN.md. The first check is an offline diagnosis of the 11 recorded maneuvers. No training or controller changes in this planning step.

## Coordinated stereo fixation

Development replays of the previous 11 strokes showed the selected cell persisted for 3 to 9 ticks and started beyond 100 pixels from center five times. On the same eight development reefs, frozen coordinated control reduced the median selected-cell error from 49.22 px to 5.78 px. It made 6 strokes versus 11. Each of the three frozen modes (fins off, fins on, coordinated) reached 5 spheres with no contacts. No strict match in the coordinated arm. Frozen coordinated run fovea-eval-1798414664543675400.

Forked school-1798412186426060900 with --active --mapping --decision --refine --lateral --map-view --swim-crossing --frames 300. Each arm added 600 transitions and 130 optimizer updates. Parallel assignment had reversed the first two seeds in an initial coordinated pilot. Assign seeds on the main thread before dispatching resets. Excluded pilot school-1798414844221975700. Both comparison runs started workers 0 and 1 on 941950484 and 615060257 respectively. The second pair (414222639 and 37438751) changed roles because the two controllers finished their initial swims in different orders. Training exposure is only partially matched.

Frozen evaluation of 32 fresh reefs beginning at 385021219, stride 75653, with the original crossing task and sensors. All models kept adaptive motors. The current checkpoint used fovea-eval-1798414533482222700. Control school-1798415076912262700 used fovea-eval-1798415657829292500. Coordinated school-1798415329968183700 used fovea-eval-1798415657184143900.

| Mode | Arrivals | Goal touches | Obstacle contacts | Strokes | Held ≥6 ticks | Median cell error | Within 28 px |
|---|---|---|---|---|---|---|---|
| Current | 21 | 8 | 0 | 33 | 13 | 44.56 px | 65/187 |
| Retrained control | 27 | 14 | 0 | 24 | 10 | 26.37 px | 73/138 |
| Coordinated | 19 | 12 | 0 | 16 | 14 | 1.81 px | 157/168 |

The coordinated arm attempted 47 acquisitions. Of 16 strokes, only one produced a strict patch match. It is clip 7, reef 387215156 at tick 165 in Local/vision/coordinated-stereo.html. Local/vision/coordinated-map.html shows the training map. All 478 stereo and 101 map frames decoded. Gaze metrics are conditional on strokes and selection duration. The new controller can decline difficult opportunities. Across paired reefs the coordinated arrival difference was −6.25 percentage points against current (reef bootstrap interval −15.63 to 0) and −25 against the retrained control (−40.63 to −12.50).

Replayed every swim with a contact in the independent ContactAudit build. All 34 traces matched pre-action ranges exactly, with the same arrival and contact counts. Each hit occurred on the last tick with the sphere. Local/contact-replay/attribution.json records the evidence. Earlier untyped raw contacts cannot establish coral hits. No improvement in obstacle avoidance can be inferred. The original and retrained groups ran with other workloads active. Control p95 was 137.7, 191.4 and 185.1 ms respectively, above 51 ms and unsuitable for isolating the cost of fixation.

Geometry files are gaze-labels-current, gaze-labels-off and gaze-labels-on. Paired comparisons use only matching positions, sizes and ticks 30, 60, 90, 120, 150 within each reef and weight each reef equally. Ground truth was available only in the separate Unreal overlap audit.

| Mode | Shared accuracy | Shared Brier | Shared occupied recall | Confident errors on all cells | Fine occupied detected |
|---|---|---|---|---|---|
| Current | 96.209% | 0.10901 | 66.41% | 174 / 13762 | 70 / 355 |
| Retrained control | 96.214% | 0.11020 | 66.83% | 175 / 13828 | 72 / 368 |
| Coordinated | 96.224% | 0.11031 | 66.86% | 195 / 14272 | 54 / 320 |

Shared accuracy change versus current was +0.015 percentage points (paired reef bootstrap 95% interval −0.075 to +0.108). Probability error increased on shared cells. Different fine cells were observed between controllers. No convincing mapping or avoidance gain. Keep the current checkpoint. Test whether the patch can be reidentified before spending more time on a fixation. Also correct goal-touch reward handling and add reefs where obstacle contacts occur before using collision differences to select a policy. All 128 tests passed.

## Learned descriptor experiment

Used fit_descriptor.py on odometry-1798397838785588300. The 97,025 training triples were drawn from 18 sequences on six reefs. Trained 1,200 steps on CPU and saved python/runs/descriptors-v1/descriptor.pt. A development replay of odometry-1798397917846078500 reduced median depth error from 11.356 to 11.064 cm over 3,757 accepted samples.

Captured six fresh depth reefs with capture_odometry.py --first 7391021 (odometry-1798417773239559700). In score_descriptor.py, a forced choice between the true patch and a nearby distractor gave the following results on textured patches. Correlated patches across views are not independent trials.

| Viewpoint change | Trials | Raw 9 × 9 | Raw 11 × 11 | Learned |
|---|---|---|---|---|
| All | 95074 | 96.64% | 96.85% | 97.11% |
| ≥3° | 21447 | 93.94% | 93.50% | 95.03% |
| ≥8° | 922 | 92.19% | 90.89% | 93.06% |

Depth comparison used identical sparse sample positions for each frame with no access to Unreal truth until scoring. The mask removes the target and restricts static scene depth to 0.35–8 m. Samples within 10% rose from 2788 to 2796 of 3681. The adjusted set is selected by the new algorithm, so overall results are the main measure.

| Region | Count | Median cm before / after | Mean cm before / after | p95 cm before / after |
|---|---|---|---|---|
| All | 3681 | 11.694 / 11.641 | 34.606 / 34.401 | 147.428 / 144.938 |
| Within 3 m | 1884 | 6.086 / 5.968 | 10.967 / 10.857 | 37.106 / 37.594 |
| Adjusted | 332 | 10.217 / 7.623 | 21.267 / 18.986 | 70.868 / 66.619 |

Resumed coordinated school-1798415329968183700 with the frozen descriptor and two fish for 300 frames, adding 600 transitions and 130 world model updates. The new school-1798426065413559500 checkpoint embeds the encoder. Evaluate against the archived 32-reef coordinated fish and toggle the descriptor at inference on the same new checkpoint. This isolates the immediate effect of the descriptor but cannot isolate its effect on weight training. The 32 reefs are the existing benchmark panel starting at 385021219, not a new independent navigation panel. Run IDs under python/runs/fovea-eval- are 1798415657184143900 (previous), 1798426292308551900 (off) and 1798426291913802500 (on).

| Mode | Arrivals / 32 | Obstacle hits | Fin inspections | Strict matches | p95 control under load |
|---|---|---|---|---|---|
| Previous | 19 | 0 | 16 | 1 | 185.11 ms |
| Resumed, off | 20 | 0 | 16 | 0 | 80.85 ms |
| Resumed, on | 20 | 0 | 16 | 1 | 83.77 ms |

There were 9438 accepted descriptor corrections in the on traces. All 32 arrival outcomes matched the off arm despite changes to control traces. Across the 27 commonly eligible swims all three models reacquired the target. All 14 counted touches in the two new arms reproduced with zero range error and involved the goal on the last tick (Local/desc-contacts/attribution.json). Control times are above the 51 ms target. The resumed arms ran concurrently, and previous timings had different background load. No demonstrated navigation gain from the descriptor. Preserve the prior model and retain this as an experimental checkpoint. All 132 tests passed.

The next proposed dataset and frozen-network protocol are documented in REEF_RECOGNITION_PLAN.md. No object-level recognition training has begun.

## 2026-12-27 — Recognition-only pilot

Isolated Unreal slot 9 captured 1,944 stereo pairs from 25 known-type structures plus two unfamiliar tube clusters. One training crop was excluded. The recognition encoder trained for 32 epochs on 1,079 left-eye crops. Validation selected epoch 23 (89.4%). Reloaded python/runs/recognition-model-v1/best.pt and verified the held-out result and SHA-256 equality for 121 previous PT files and five CSVs. No navigation connection. Isolated build and 136 Python tests passed.

Known test accuracy 313/360 (86.9%, thumbnail 66.1%), macro F1 0.860. Individual retrieval 65/180 (36.1%, thumbnail 28.9%), mAP 0.634. For nominal angles 135–180° retrieval was 19/45 vs 13/45. The validation threshold accepted 328/360 known and 55/72 unfamiliar views. Sea fan was mistaken for branching coral in 40/72 views. Only one test structure per type. Prioritize more same-type neighbors, varied backgrounds and explicit unknown examples before planner use. See REEF_RECOGNITION_PLAN.md, local report.json beside the checkpoint and Local/vision/recognition-pilot.png.

## Expanded recognition-only comparison

Added 3,712 stereo pairs on 116 geometries. Filtered 7 training, 1 validation and 7 test crops. Resumed the pilot encoder with 3,312 usable crops, 447 new validation views and a fresh optimizer. Selected epoch 30 of 32 by expanded validation. The initial run stopped before selection when a validation reference was clipped. The restarted run uses the nearest valid near pose in that case. Checkpoint and report are in python/runs/recognition-model-v2b. The original pilot checkpoint and all 126 other PT/CSV files had identical hashes after training. Unreal build succeeded and all 141 tests passed with temporary files on D after the system drive filled.

| Measurement | Pilot | Expanded |
|---|---:|---:|
| Original known classification, 360 views | 86.9% | 96.4% |
| Original top-1 identity, 180 queries | 36.1% | 25.6% |
| Original tubes accepted, 72 views | 76.4% | 8.3% |
| New known classification, 633 views | 89.1% | 92.1% |
| New steep views, 317 | 85.8% | 89.6% |
| New identity top-1, 319 queries | 21.9% | 24.5% |
| New known acceptance | 84.8% | 90.0% |
| New unfamiliar acceptance, 384 views | 76.8% | 43.2% |

After calibrating both thresholds on the new validation set, unfamiliar acceptance was 81.8% vs 43.2% and known acceptance 88.2% vs 90.0%. The equally weighted mean accuracy change per geometry was +2.9 points (paired 95% bootstrap interval +0.8 to +5.0 points). Four new test structures per type limit generalization. New tire false acceptance was still 103/128. Branching coral accuracy fell from 107/122 to 99/122 while fan accuracy rose from 103/127 to 117/127. No change to navigation.

Local/vision/recognition-expanded.png and the adjacent JSON show the camera samples and boundary contrast. Median edge steps dropped from 16 to 14 gray levels for sea fans and from 32 to 29 for boulders between near and far groups. Poses differ between groups. No causal color inference is possible. See REEF_APPEARANCE.md.

## Matched color and texture experiment

See REEF_APPEARANCE.md for the offline rendering method and reproduction commands. The isolated worker captured 1,856 left-eye views in 232 files on D. Unreal logged cache write failures on C. All exposures were read and checked against the split, pose, visible pixel count and sensor conversion. Excluded 4 train, 1 validation and 2 test crops per condition. Resumed from v2b with 4,464 variants and 2,233 neutral replay crops. Validation selected epoch 17/24. Reloaded both checkpoints. Hashes of 128 existing files were unchanged. Unreal build and 144 Python tests passed. Local report and weights are in python/runs/recognition-model-v3. Sheets are under Local/vision/materials-*.png.

| Condition | Class accuracy v2b → v3 | Identity top-1 | False acceptance at saved thresholds |
|---|---|---|---|
| Neutral | 94.0 → 94.3% | 25.6 → 26.3% | 42.2 → 64.6% |
| Color only | 55.0 → 87.7% | 20.6 → 23.8% | 43.2 → 57.8% |
| Texture only | 56.9 → 84.3% | 11.9 → 23.8% | 59.9 → 60.9% |
| Combined | 51.6 → 85.8% | 13.8 → 21.3% | 40.1 → 60.9% |

Each condition uses the same 318 known views, 192 unfamiliar views and 160 far queries against 20 references. Recalibrating both checkpoints on mixed validation for 90% known acceptance changes combined false acceptance to 78.1% versus 60.9%, with known acceptance 87.4% versus 84.0%. Original expanded classification rose from 92.1% to 94.2% while original identity fell from 24.5% to 22.3%. No replacement of live navigation weights.

## Landmark identity planning

Added REEF_IDENTITY_PLAN.md with a frozen baseline, appearance and background controls, training comparisons, separate rejection tests and proposed promotion criteria. Planning only. No model or runtime changes.

## Identity comparison and return to navigation

See REEF_IDENTITY_PLAN.md for reproduction. Nine runs completed and validation selected D-337. The final captures completed after training. The scoring rerun reused the nine saved candidates. Local results in python/runs/identity-v4 include results.json, comparison.md, examples.png, best.pt, navigation-observer.pt and navigation.json. The isolated Unreal build succeeded and 147 tests passed.

Cross-appearance top-1 was 19.2% → 20.9% historically, 23.3% → 22.9% on fresh geometry (paired delta −0.47 points, 95% interval −3.13 to +1.93). Three references yielded 24.0% → 22.8% fresh. Single-reference fresh top-1 by nominal angle was 25.2 → 26.9% below 45°, 20.8 → 22.1% at 45–90°, 20.6 → 18.8% at 90–135° and 26.9 → 25.4% above 135° inclusive. Fresh combined classification declined 84.1% → 80.6%. Unfamiliar acceptance fell 54.9% → 48.2% alongside lower known acceptance (87.1% → 82.1%). Identity abstained throughout. No promotion for identity.

Compared school-1798426065413559500 on four unseen crossings starting at 488915021, with adaptive control in all arms. Trace folders fovea-eval-1798431001057059400 (off), 1798431128815818100 (observer), 1798431251310785900 (bundled, optional class assistance). Each reached two targets with zero contacts. Choices, steering, speed and poses matched on 746 ticks. Of 69 proposals, 45 were unknown and five were stable repeats. No redirected trajectory. Observer p95 classifier 2.92 ms on proposal ticks, full control 77.04 ms. Assisted control p95 70.34 ms. Baseline ran concurrently with training and capture, so elapsed times cannot establish speedup. Both misses (488990674 and 489141980) ended over a meter from the target.

## Predictive pursuit, pre-warp reference

Resumed identity-v4/navigation-observer.pt with school.py --predictive --swim-crossing --fish 2 --frames 440. Output school-1798431570914732100/latest.pt has 162108 transitions, 40065 updates, unchanged classifier tensors and adaptive motors. Confirmed line-of-sight rates compensate body rotation. Short-gap gaze search and sustained fresh lock allow more yaw during pursuit. The original four crossings went from 2/4 to 4/4 with the control changes alone. For eight held-out seeds use eval_fovea.py CHECKPOINT --learned-only --swim-crossing --count 8 --first 513609771 --slot 8. Baseline and resumed trace IDs 1798431492229004100 and 1798432010762831700.

score_crossings.py compared 6/8 vs 8/8 arrivals, 7/7 common reacquisitions at 100 ms median both, 90.3% vs 90.6% visible-frame recall and zero vs one wrong confirmation. All three touches per arm replayed as goal contacts, no obstacles. Candidate p95 control was 136 ms, baseline ran concurrently with other work. See Local/cross-v5.json and Local/cross-v5-contacts/attribution.json. 150 tests passed. Extra yaw improved observed interception. No demonstrated first reacquisition speedup.

## 2026-12-28 GPU retinal pilot

Both Unreal 5.8 builds succeeded. 159 tests passed including GPU capture validation. [Architecture, audit, commands and results](RETINA.md). Unchanged COL1 and original foveated baseline. Warped high-resolution textures stay on the GPU except on explicit snapshot requests. Debug boards in Local/reef-eye/comparison.png and Local/optics2/comparison.png. The 1024 and 2048 cameras resolve all 20 scan-line transitions on the fine chart. On 14,759 common moving-chart matches the median outer-plane depth errors were 9.55 cm uniform, 9.11 cm warped 512 and 2.54 cm warped 1024. The 1024 arm accepted fewer matches.

All 33 held-out probe swims reached the moving sphere without an obstacle contact. These are repeated conditions on only four distinct test seeds. The isolated 22-second foveated, 512 and 1024 arms made 50, 46 and 46 updates. Each arrived in 159 ticks. Median decision times were 38.9, 42.5 and 43.8 ms and all p95 values exceeded 51 ms. No change to the navigation default. All experiments stopped and retained separate checkpoints on D. See Local/retina-study.json.

## 2026-12-28 Native perception challenge pilot

[Implementation and reproduction](NATIVE_RETINA.md). Both UE builds and 164 tests passed. Saved school-1798434436253985200/latest.pt after 780 transitions and 362 updates. All three arms reached 4/6 with one obstacle contact. On the same 144 chart sites, median stereo error dropped from 5.69 to 3.75 cm. On identical replay frames the native sphere recognizer fell from 64.9% to 48.4% recall after tick 40. Native closed-loop recall was 38.2% with 153 wrong confirmation frames. The 51 ms tail budget remains unmet. Original defaults and checkpoints preserved. Local/ch-results.json contains the paired scores.

## 2026-12-28 Paired recognition

Both camera bench projects compiled. All 168 tests passed. Recognition-only training compared five detector arms with three seeds apiece. Mixed training led the static comparison at 33.5% regular and 21.9% warped thresholded recall. Replay on moving-camera recordings was weak. The paired reef classifier improved top-1 on known raw warped crops from 30.7% to 40.0% and reduced unfamiliar false acceptance from 13.3% to 4.4%, with fewer correct predictions clearing its confidence floor. See [tables and commands](PAIRED_RECOGNITION.md). Saved the selected paired continuation in python/runs/paired-classifier-1/paired.pt. Navigation defaults and prior weights unchanged.

## 2026-12-28 Temporal sphere recognition

[Training and paired replay](TEMPORAL_RECOGNITION.md) on warped swimming footage improved recall from 52.5% to 92.3% on six fresh swims and from 61.1% to 84.9% on six older swims. Saved python/runs/temporal-1/best.pt. All 173 tests passed. Streaming recognition p95 was 22.23 ms on one CPU thread. Existing controller and navigation weights unchanged.

## 2026-12-28 Closed-loop tracker and directional reefs

[Paired results and commands](TRACKER_TRIAL.md). Temporal steering achieved 24/30 obstacle-free arrivals versus 23/30 for current. Both touched obstacles on six swims. Engine goal contacts are counted separately. Control p95 was 75.1 versus 67.4 ms. Both met the revised 80 ms budget. Retained the current default pending stronger evidence. The school worker compiled and all 32 directional reef layouts passed the five-path clearance audit. All 180 tests passed. Navigation weights unchanged.

## 2026-12-28 Eight-direction navigation

[Reproduction and results](DIRECTIONAL_NAVIGATION.md). Built the eight-direction worker and checked 64 collision layouts. Continued route learning and ran 1,800 navigation steps with 872 updates. Saved school-1798464828498978300/latest.pt with route-net-8/best.pt. On eight unseen reefs the directional fish reached seven spheres and five other targets. The original fish timed out on all attempts. Both recorded zero obstacle contacts. Directional p95 was 79.4 ms on spheres and 78.7 ms on other shapes.

## 2026-12-28 · Multi-opening navigation and first-touch timing

Built the Unreal school worker. Verified 64 layout sweeps and trained the eight-sector selector on 48 layouts with 16 validation layouts. Resumed school for 1,200 steps from school-1798464828498978300 to school-1798466193983117700 at step 165256. Both checkpoints remain separate. The local suite passed 195 tests.

[All 80 matched pairs and reproduction commands](MULTI_REEF.md) · [Next interception experiments](INTERCEPTION_PLAN.md). Each fish cleared 80/80 with zero recorded coral impacts. The new fish caught 27/48 moving targets versus 15/48. It touched 14/24 pulsing targets, with no correct first-touch timing versus one for the previous fish. Its pulse control p95 was 81.5–88.6 ms, above budget. The motion mixture stays offline. No deployment change.

## 2026-12-28 · Stereo interception and optional first-contact timing

Trained RimNet, a motor response fit and a timing network, then resumed the world model for 900 moving and 860 timed steps. Candidate school-1798470333818295500 at 167016 remains opt-in. Reference school-1798466193983117700 remains unchanged. Unreal school build succeeded.

[Results and commands](STEREO_INTERCEPTION.md) · [Accuracy-preserving performance plan](CONTROL_PERFORMANCE_PLAN.md). In 30 new paired reefs moving catches changed from 10 to 11, with 5 gains and 4 losses. Each fish cleared all 76 ridges and had one obstacle-contact swim. Timed physical touches fell from 13 to 10 on the new reefs and neither fish made an exact timed first touch. Candidate p95 was 98.8 ms moving and 93.8 ms timed. The RTX 3070 reduced isolated detector p95 including transfers from 6.59 to 2.98 ms. No promotion.

## 2026-12-28 — Same-frame control verification

See [CPU control results and reproduction commands](CONTROL_PERFORMANCE_RESULTS.md). All 32 live condition and checkpoint combinations met the 80 ms control p95 goal. The current fish kept 10/30 unseen moving arrivals. The interceptor changed from 11 to 10. Keep the optimized path opt-in pending further live repeats and investigation of tail latency.

## 2026-12-28 — Live controller confirmation

[48 swims and reversal check](CONTROL_PERFORMANCE_RESULTS.md#2026-12-28-live-confirmation). Both modes cleared 24/24 without contact. Current moving catches matched at 2/8. Interceptor catches fell from 2/8 to 1/8. All 1,681 loop replay ticks matched on identical inputs. Keep the synchronous default and hold conditional training pending live accuracy verification.

## 2026-12-28 — Optimized default and continued interception training

[Validation, 48 live swims and reproduction](STABLE_TRAINING.md) · [Dragonfly research and proposed experiment](DRAGONFLY_RESEARCH.md). Optimized control is now automatic when built. School step 168776 reached 2/12 moving targets versus 3/12 for the established fish and made 7/12 pulse touches versus 5/12. No exact timed contacts. All passages cleared, one candidate collision. Later timing samples overlap the separate Unreal demo. The established model remains the baseline.

## Predictive attention and shape-aware stereo

[Matched 48-swim results and reproduction](DRAGONFLY_RESULTS.md). Resumed the stereo interceptor to step 170536. Torus touches improved from 2/6 to 4/6. Moving arrivals changed from 5/12 to 4/12, both had zero exact timed hits, and the new fish contacted obstacles in two swims. Control p95 was 55.92 ms. Keep the candidate separate. All 217 tests passed.

## Fixed-weight attention and stereo comparison

[Four-way experiment](FACTORIAL_RESULTS.md). All 96 matched swims scored, with 220 tests passing. All variants reached the same 4/12 moving targets and achieved zero exact timed touches. Stereo alone had zero obstacle contacts and 6/12 touches within 250 ms. Defaults unchanged.

## Timing from recorded swims

[72 paired swims](SWIM_TIMING_RESULTS.md) across six new reefs. Stereo with learned timing reached 3/12 moving targets, touched 4/12 pulsing targets and had two swims with obstacle contact. No controller achieved exact timing. Default unchanged. [Xbox demonstration proposal](HUMAN_PILOT_PLAN.md).

## Initial optional glide experiment

Use `--glide` with school.py or eval_fovea.py on joint stereo passage checkpoints. Use `--no-glide` to override a saved setting. Cruise, slow, brake and reverse remain available. Recovery takes precedence. Glide commands zero forward motor output while retaining adaptive steering, balance and lateral control. Existing motor force decays with the 90 ms actuator time constant.

For clearance the planner simulates residual motor output and linear plus quadratic drag. This short rollout approximates water-relative velocity with the pilot estimate. The world model still sees a speed proxy. The frozen timing head estimates glide cost by interpolating between actions with similar predicted displacement over 400 ms. No fifth timing output has been trained.

All 229 tests passed. Separate Unreal checks on two fresh reefs with the swim-timing checkpoint yielded one of two decelerating arrivals for each setting. Neither glide-enabled moving run selected glide. On medium pulsation the fish selected glide on 4 sphere and 13 torus ticks. Every one issued zero forward thrust. Glide enabled reached one of two physical touches compared with two of two disabled, with zero exact timed hits and zero obstacle contacts for both. Keep opt-in.

```powershell
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/timing-swims-1/latest.pt --tracker current --multi-reef --compare-routes --against python/runs/timing-swims-1/latest.pt --glide --targets mixed --first 1938000000 --count 2 --slot 8 --target-path decelerate
.venv\Scripts\python.exe -u python/eval_fovea.py python/runs/timing-swims-1/latest.pt --tracker current --multi-reef --compare-routes --against python/runs/timing-swims-1/latest.pt --glide --targets mixed --first 1938000000 --count 2 --slot 8 --target-path medium --objective timed-touch --size medium --pulse-offset .35
```

Run `python/score_tracker.py` with the printed folder for each pair to separate goal contacts from obstacle contacts.

## Glide enabled by default

[Glide training plan](GLIDE_PLAN.md). Supersedes the initial opt-in setting. All 230 tests passed. Two live swims selected glide on nine ticks without a flag. The earlier paired smoke commands above describe the original implementation at d953f17. Today both arms inherit the command-line option.

## Open-water joint interception

[Training and 40 paired test swims](OPEN_WATER_RESULTS.md). The 2.5-second joint planner reached 15/20 targets within 60 cm versus 10/20, including 4/4 decelerating cases. Gains were concentrated on toruses. New control p95 was 57.92 ms. All 235 tests passed. Keep the new head separate for physical-touch testing.

## Moving physical contact

[72 open-water evaluation swims](PHYSICAL_INTERCEPTION_RESULTS.md). Contact training scored 13/20 on the balanced set compared with 14/20 for the previous forecast and 8/20 for the original fish. On six looping spheres it scored 1/6 versus 3/6 and 0/6. Forecast error improved in replay. Default unchanged. All 240 tests passed.

## Four-way interception and learned motor rollout

[Motor dynamics and replay diagnostics](MOTOR_DYNAMICS_RESULTS.md). Trained a causal residual GRU on 56 recorded episodes split by swim. Held-out one-second error fell from 9.78 to 3.05 cm. All 96 matched swims scored. B and D tied at 13/20 balanced, D reached 3/6 looping spheres. The local replay is Local/cross-1/replay.html. No production default change. All 247 tests passed.

## Persistent stereo tracking

[Motion memory and Kalman replay](TRACK_MEMORY_RESULTS.md). On 84 open-water swims the original fish touched 10/28, D touched 17/28 and D with memory touched 16/28. Memory reduced mean gap error from 56.1 cm held to 29.9 cm. Both planners touched 2/6 looping spheres and 2/8 accelerating targets. Default unchanged. All 255 tests passed.

## Gap-only motion memory

[56 matched swims](GAP_MEMORY_RESULTS.md). Gap-only memory touched 15/28 versus 12/28 for D, including 3/6 versus 1/6 looping spheres and 1/8 versus 0/8 accelerating targets. Control p95 was 69.81 ms. All 257 tests passed.

## Acceleration-aware timing

[Paired live test and lead audit](LEAD_TIMING_RESULTS.md). Timing touched 16/28 versus 14/28 for gap-only memory, including 3/8 versus 0/8 accelerating and 3/6 versus 4/6 looping spheres. Control p95 86.32 ms versus 82.86 ms. Optional pending further testing. All 261 tests passed.

## Predicting motion through replanning

[56 live swims and command replay](REPLANNED_MOTION_RESULTS.md). Replanning touched 18/28 versus 13/28, including 5/8 accelerating and 4/6 looping spheres. Two-second self-position error fell from 102.0 to 21.2 cm in matched replay. Optional pending latency work (89.10 ms p95). All 264 tests passed.

## Parallel speed prediction

[104 live swims](OPTIMIZED_REPLAN_RESULTS.md). Candidate p95 62.41 ms versus 74.96 ms, 28/52 touches versus 29/52. Acceleration improved 3 to 7 and looping spheres fell 8 to 5 out of 12 each. Default unchanged. All 267 tests passed.

## Adaptive planner selection

[Phase 1 diagnostics and 156 live swims](ADAPTIVE_PLANNER_RESULTS.md). Adaptive 35/52, timing 34/52, replanning 33/52. Adaptive reached 9/12 accelerating and 9/12 looping spheres at p95 58.87 ms. Overall gain and confidence gates missed. Default unchanged. All 271 tests passed.

## Nine-second crossing planner

[72 live comparisons](STRATEGIC_RESULTS.md). Strategic 16/36 versus timing 13/36. Faster targets 7/24 versus 4/24, regular loops 9/12 each. Control p95 58.97 ms. Seven wait plans but only one verified brake and scheduled launch. Optional pending further validation. All 276 tests passed.

## Same-time crossing check

[72 new paired swims and launch audit](COMMITMENT_RESULTS.md). The revised nine-second planner reached 15/36 versus 17/36 for the original. It improved on faster loops (5/12 versus 4/12) and lost on fast acceleration (2/12 versus 4/12). Scheduled launches rose to 63/92 from 52/93. Both completed 22 full delays followed by thrust. Control p95 was 60.62 ms versus 61.03 ms. Checkpoints and default unchanged. All 281 tests passed.

## Continuous aim and reachability

[108 swims, resumed travel training and launch audit](RETARGET_RESULTS.md). The consistent travel predictor kept 82/88 scheduled launches, left early five times and replanned once. The revised controller reached 14/36 against 13/36 for the original, including 13/24 versus 11/24 looping spheres and 1/12 versus 2/12 accelerating targets. Control p95 was 68.66 ms. Default unchanged. All 288 tests passed.

## Predicting acceleration and deceleration

[96 matched interception swims, shared-history forecasts and six straight-course probes](SPEED_CHANGE_RESULTS.md). The new predictor reduced 2.5 s mean error from 69 to 38 cm and control p95 from 59.80 to 48.28 ms. Both fish reached 25/48. Acceleration improved 0 to 2 of 12, deceleration stayed 10/12, and looping spheres fell from 15 to 13 of 24. In the isolated straight-line probe, lateral fin feedback reduced four-second drift from 16-18 cm to 2-3 cm. Default unchanged. All 295 tests passed.

## Pectoral course control and motor capacity

[Body training, width comparison and 72 interception swims](COURSE_RESULTS.md). A separate 96-parameter fin network brought mean final drift down from 25.30 to 1.54 cm in 18 matched Unreal exercises. Increasing the complete motor controller from 604 to 2,404 parameters yielded 1.52 cm. The compact controller caught 18/36 against 17/36. Ordinary looping spheres stayed at 10/12, fast loops rose from 4 to 5 of 12, and both caught 3/12 accelerating targets. All accelerating contacts were toruses. Control p95 was 57.36 ms with the compact controller. The fin policy remains optional.

## Learning speed under changing resistance

[Unreal calibration, online estimation and planner integration](SPEED_CALIBRATION.md). Controlled swims used six fixed drag scales and two abrupt changes at each of two drive settings. The speed estimate adapted within 0.25 s in all four change tests. Both fish caught 1/3 in a separate high-drag planner check. Sensor-only replay reproduced the estimates and adaptive control p95 was 66.86 ms. The isolated SchoolV2 worker was rebuilt. Existing defaults and checkpoints are preserved. All 310 tests passed.

## Adaptive propulsion, arrival timing and rotating targets

[Body training, controlled navigation trials and replay](PROPULSION_RESULTS.md). The new tail controller used over 99.9% of the steady speed available on five full-effort profiles. The maximum-speed estimate settled within 5% in 250 to 350 ms during straight abrupt-change tests. On the 16 matched moving cases across open water and coral, the original continuous-aim fish with compact fins caught 2, adaptive propulsion caught 7, capability planning alone caught 4, and both together caught 7. Only the combined arm registered an obstacle collision. All p95 times were below 80 ms. No controller timed a first touch at the exact pulse size. The experimental components remain opt-in.

The follow-up fixed-center rotation test uses a visible dark cap and scores the actual collision point. On eight fresh pairs, stereo mark tracking hit the patch twice against zero without tracking. Both directions and two axes were tested. [Replay the stereo views](watch-propulsion.cmd) or read the [game and human demonstration proposal](GAME_TRAINING_IDEAS.md). The Unreal school worker compiled and all 329 tests passed.

## Learned first contact, longer rotation and detector sampling

[Training, comparison, camera replay and reproduction](ARRIVAL_RESULTS.md). We kept adaptive propulsion and trained the first-contact decision network for 32 epochs. The candidate caught 5/16 moving targets against 7/16 for the current fish. Both scored 1/8 rotating marks and 0/6 exact pulse contacts. Extending the rotation trials from 10.75 to 16.75 s allowed the candidate to score at 12.00 s. No obstacles were hit before first contact or timeout. Candidate p95 was 73.86 ms against 65.23 ms. The current fish remains the default.

In a separate detector replay, full 256 sampling increased small-target localization in open water from 173/971 stereo pairs to 898/971 with the original weights. Reef localization across all sizes fell from 225/260 to 183/260. A separate textured-background fine-tune at 128 localized 239/260 reef pairs. These detector variants are offline. The stereo viewer opens the late rotating hit with `watch-propulsion.cmd Local\arrival-spin-2 --replay`. All 348 tests passed.

## Full-resolution acquisition and learned target outlines

[Boundary training, resumed world model, paired tests and stereo replay](BOUNDARY_RESULTS.md). The new fish uses the full calibrated 256 × 256 view during acquisition and a learned stereo boundary on both detector scales. After 776 world-model updates the new fish caught 9/16 moving targets against 5/16 for the current fish. It scored 0/8 rotating marks against 1/8 and both scored 0/6 exact pulse contacts. Each hit coral in one swim. Combined p95 was 76.57 ms against 66.00 ms, though the separate vision-only pilot exceeded 80 ms. The geometric outline remained more accurate on rotating spheres. The experimental fish stays opt-in. All 360 tests passed. Use `watch-propulsion.cmd Local\boundary-spin-2 --replay` to inspect the two outlines.

## Hybrid stereo boundaries with full-resolution acquisition

[Confidence calibration, navigation training and paired results](HYBRID_RESULTS.md). The new detector selects a learned or geometric stereo outline and keeps the coarse estimate if neither is reliable. After 776 additional world updates, the hybrid caught 14/16 moving targets versus 11/16 for the previous full-resolution fish. Obstacle collisions occurred in zero versus one swim. Rotating mark hits fell from 1/8 to 0/8, and neither fish timed a first touch correctly on six pulses. Combined control p95 rose from 73.17 to 76.44 ms. Moving p95 reached 80.54 ms. The hybrid remains opt-in. All 370 tests passed. Replay `watch-propulsion.cmd Local\hybrid-spin-1 --replay` to see the selected outline and confidence.

## Rotating mark memory and first-contact planning

[Four-way results, replay and reproduction](ROTATION_RESULTS.md). Combined stereo mark memory and launch planning hit 5/8 marks on the original matched cases and 3/4 on fresh cases. The hybrid scored 0/8 and 0/4, memory alone 2/8 and 1/4, and planning alone 0/8 and 0/4. Three original hits followed a verified hold and a committed launch while the mark was still hidden. Two fresh hits followed a hold, but neither met the stricter same-return timing test. Combined control p95 was 81.88 ms and 85.90 ms, above budget. All 386 tests passed. We kept the weights and default unchanged. [Watch the 4.35 s hold](Local/rotation-study-1/replay/index.html) or run `watch-propulsion.cmd Local\rotation-study-1 --replay`.

## Default rotating controller and angled interception

The [combined memory and first-contact planner](ROTATION_RESULTS.md) is now the default for rotating marks. The p95 budget is 85 ms. The optimized schedule reproduced all 1,340 commands of the recorded combined controller on four trials and scored 3/4 at 84.55 ms. Physics still advances in 50 ms steps.

[Angled training, moving tests and exact commands](ANGLED_INTERCEPTION.md). We trained an arrival-time correction on 12 stationary spheres with tilted spin axes. On four new seeds, first touches on paint rose from 2/4 to 4/4 and mean absolute arrival error fell from 288 to 150 ms. The corrected controller reached 79.25 ms p95 against 82.92 ms for the default. The training swims reached 89.16 ms.

With both rotation and translation, the experimental controller touched all eight targets. It hit one of two horizontal and one of two vertical torus marks, and neither pair of sphere marks. There was no paired control on this moving panel. Control p95 reached 101.38 ms. The small timing model and moving planner stay experimental. Both Unreal builds and 400 Python tests passed. [Explore the interactive interception guide](https://ssullivan.github.io/colony/unreal/guide/interception/index.html) or [watch all eight moving trials locally](Local/rotation-translate-1/replay/index.html).

## Moving marks, first contact and steering

[Four-way results and exact commands](MOVING_MARK_RESULTS.md) · [Interactive comparison](Local/rotation-contact-1/replay/comparison.html). On eight matched moving and rotating targets, the baseline hit 2/8 marks, swept hull prediction 2/8, surface steering 1/8 and the combination 4/8. Combined control p95 was 80.15 ms against a fresh baseline of 78.99 ms. One combined swim exceeded 85 ms p95. The combined controller improved sphere hits from 0/4 to 2/4, kept two torus hits and timed out on one sphere. All 1,268 baseline commands matched the original moving pilot through first contact. The candidate remains experimental. No weights or defaults changed. Both Unreal builds, the control kernel and 411 Python tests passed. All eight four-way replays and the comparison dashboard were checked in a desktop browser, with an additional narrow-screen check.

## Phase 4 · Steering and first contact on moving marks

[Training and results](STEERING_FEEDBACK_RESULTS.md) · [Compare all 48 swims](Local/steer-held-1/replay/comparison.html) · [Saved predictor](python/runs/contact-feedback-1/model.json)

Trained a steering and contact predictor on 64 new combined-controller swims. In 16 separate matched cases, learned steering hit 7 marks versus 5 for the combined controller and 7 for timing alone. Sphere hits rose from 2/8 to 4/8. Torus hits stayed at 3/8. Physical touches rose from 13 to 15. Learned steering p95 was 79.17 ms versus 77.11 ms for combined, both within 85 ms on every swim. At launch on unchanged combined trajectories, mean predicted contact position error fell from 20.75 to 16.48 cm. The net gain depended on the last block. The predictor remains opt-in and the rotating default is unchanged. Both Unreal builds, the adaptive propulsion audit and 424 Python tests passed.

## Steering decisions and torus tracking

[Study results and commands](STEERING_DECISION_RESULTS.md) · [Compare all 96 live swims](Local/decision-compare-1/replay/comparison.html) · [Decision weights](python/runs/decision-1/rule.json)

After 128 paired training swims, the learned decision scored 6/16 on the separate test, the tracker 8/16 and both together 7/16. Phase 4 learned steering scored 6/16, combined 8/16 and timing only 7/16. The tracker reduced mean torus paint forecast error from 29.76° to 8.40° and gained two hits over learned steering. It tied combined and changed no sphere commands. All pooled control p95 values passed 85 ms. Tracking alone reached 79.76 ms with one swim over budget. No candidate cleared the screening rule. The 12 final validation blocks remain reserved and the rotating default is unchanged. The controlled 0.6 s gap replay, motor audit and 434 Python tests passed. The replay shows heading and first-contact forecasts side by side with measurements.

## First-contact prediction before launch

[Study and commands](PRECOMMIT_CONTACT_RESULTS.md) · [80 recorded swims](Local/window-test-1/replay/comparison.html) · [Model](python/runs/window-1/model.json)

16 shadow swims reproduced all 2,740 prior observations and commands. 192 training swims provided 64 matched launch, wait and glide cases. The learned choice retained the original launch on all 16 new test cases. It tied K at 11/16 overall and 5/8 on toruses. Earlier paint tracking scored 10/16. Removing switching costs in development replay produced 22 glides on 32 toruses without a net gain. Pooled control p95 was 77.53 ms for the learned decision. Its 16 launch checks reached 107.25 ms p95. No candidate qualified for the reserved panel and the default is unchanged. Verified adaptive propulsion, the desktop and mobile replay, and 444 Python tests.

## Learning relative launch advantage

[Study, training and reproduction](ADVANTAGE_RESULTS.md) · [56 paired live runs](Local/advantage-test-1/replay/comparison.html) · [Decision weights](python/runs/advantage-1/model.json)

The shared action network learned from 261 contrasts in 264 assigned swims, including 72 additional vertical torus swims. Development replay scored 19/40 on vertical toruses versus 16/40 for K. On fresh moving, rotating targets Q scored 5/16 versus 6/16 on vertical toruses and 10/28 versus 12/28 overall. On the vertical subset glides gained one net hit and waits cost two. Q's pooled p95 was 78.96 ms but initial decisions reached 124.03 ms p95. The default is unchanged. The propulsion audit, exposure and action replay checks, desktop and mobile replays and 449 Python tests passed.

## Motor forecasts during waits and glides

[Study and reproduction](DELAY_MOTION_RESULTS.md) · [84 live swims](Local/delay-test-1/replay/comparison.html) · [Checkpoint](python/runs/delay-1/model.json)

Fitted separate corrections to the adaptive propulsion forecast using 87 waits and 87 glides. Resumed the paired decision network with its old weights frozen. On 24 independent vertical torus scenarios, release-speed absolute error fell from 0.309 to 0.205 m/s for waits and from 0.120 to 0.061 m/s for glides. The separate live comparison scored 3/16 vertical torus hits in every arm. Overall K scored 11/28, Q 9/28 and Z 9/28. The improved forecast changed one decision. Pooled Z control p95 was 81.96 ms and initial choice ticks reached 133.45 ms p95. Kept the original default. Matched history and score replay, the motor audit, desktop and mobile playback and 454 tests passed.

## Recomputed first contact and Python 3.15 replay

[Study and reproduction](RESWEEP_RESULTS.md) · [Live comparison](Local/resweep-test-1/replay/comparison.html) · [Recomputed contact checkpoint](python/runs/resweep-1/model.json) · [Offline rim predictor](python/runs/resweep-1/rim.json)

The experimental controller recomputes hull contact and paint angle with corrected wait and glide dynamics. Trained eight new inputs from 88 matched scenarios. Over 84 live swims the current fish hit 17/28, the previous motor forecast 16/28 and the new controller 16/28. Vertical torus results were 8/16, 7/16 and 8/16. Kept the current fish as default. The new controller met 85 ms pooled at 80.82 ms p95, while initial decisions reached 127.22 ms p95. An offline predictor reduced hull azimuth error from 47.3° to 36.7° on 15 vertical torus contacts. It has no live steering authority.

Verified 7,878 exposure pairs, replayed adaptive propulsion and checked playback at desktop and mobile widths. All 462 tests passed on CPython 3.13.7 and a separate portable CPython 3.15.3 runtime. Replaying two vertical torus recordings twice per interpreter produced identical commands. Median timing improved by 1.46 ms on 3.15. Replay p95 was 70.13 ms on 3.13 and 70.52 ms on 3.15. Kept the project environment unchanged.

## Faster launch decisions

[Live results and reproduction](FAST_LAUNCH_RESULTS.md) · [Compare 56 swims](Local/fast-launch-test-3/replay/comparison.html)

Three passes on the same 28 open-water cases brought initial decision p95 from 97.12 ms with accelerated hull checks and motor reuse to 91.47 ms with parallel tracking and 83.74 ms with early stereo outline fitting. The vertical torus subset reached 84.41 ms p95. One of the 28 initial decisions took 85.65 ms. All-tick p95 was 69.83 ms versus 76.27 ms for the current fish.

Both fish scored 15/28 on the rotating paint, including 8/16 vertical toruses. One wait rescued a hit and another lost one. Left K as the default and kept the optimized comparison under `window-adv-fast`. No retraining. All 472 tests and the propulsion audits passed. Across the three passes each arm reproduced its own images and motor commands on every frame.
