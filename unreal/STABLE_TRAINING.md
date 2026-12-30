# Visual stability and resumed interception training

## Controller default

On December 28, 2026, the optimized CPU path became the default when Local/control_kernels.dll is present at Python startup. Build it with .\build-control.cmd in D:\Colony and restart the process after rebuilding. Without the DLL the synchronous reference remains available automatically. The control budget is 80 ms p95 from observation to command. Simulator exchange and gradient updates are outside that budget.

* Leave COLONY_FAST unset for automatic selection. Use $env:COLONY_FAST='reference' to reproduce the original controller and $env:COLONY_FAST=$null to restore automatic selection in PowerShell.
* The optimized selection is map,reuse,overlap,detector,encode,drive,gaze. For the older fast configuration set that list without gaze. The live trial manifest and new school checkpoints record the selected configuration. Parallel inference features require inference mode. The training loop uses the native map and gaze stabilization while keeping gradient-dependent operations on their original path.
* Existing checkpoints are preserved. Using a particular model still requires specifying its checkpoint. This default changes how control runs, independently of which fish is loaded.

## Sensitivity investigation

On seed 1611453918 we used the same 19 recorded sensor observations, initial state and measured poses. Three single-count differences appeared in the stereo images at zero-based frames 9, 15 and 18. Injecting each independently isolated frame 18, left eye, row 204, column 26, intensity 109 to 108. Only that change shifted a gaze command, by up to 0.0000002384 degrees. The paired perturbation had the same effect. No motor or fin commands changed over this short fixed-input prefix.

Rounding only the final gaze request to the nearest 1/4096 degree eliminated the recorded command difference. Measured eye pose, input intensities, motion estimates and steering retain full precision. The additional test changing a random pixel by one code on each frame had no command changes in either mode. This protects against some very small changes. Rounding has boundaries, and it can change the trajectory from the first step. It does not guarantee invariant navigation.

## Live validation before training

The first 32 swims compared original CPU control against optimized control with stabilized gaze. All 32 cleared the passage without collision. Current fish moving arrivals held at 1/4 and pulse touches at 3/4. Interceptor moving arrivals fell from 1/4 to 0/4 and touches rose from 1/4 to 2/4. Strict timing remained zero. The no-loss check failed on the interceptor loop catch. The optimized p95 was 44.84 ms current and 46.86 ms interceptor.

The final eight loop swims used the same stabilization on both CPU paths, fast first. All 808 motor actions matched across the four paired swims despite differences in the rendered streams. Both controllers cleared every passage with zero collisions, current 0/2 and interceptor 1/2 arrivals. The optimized p95 was 46.05 ms and 47.41 ms respectively. This comparison passed. These small trials support CPU equivalence on this sample and leave uncertainty about the effect of gaze rounding across reefs.

## Continued training

The previous stereo interceptor at step 167016 resumed for 900 moving-target steps. The optimizer state for the world model was retained. The timing policy then trained for 750 additional batches from its existing weights, using a fresh AdamW optimizer at 0.0006. On 8,192 fixed synthetic calibration examples its mean absolute first-contact time error decreased from 330.4 to 299.8 ms. That calibration used randomized motor rollouts. Actual first contact is evaluated separately in Unreal.

The fish then trained on 430 minimum and 430 medium pulse steps. The final checkpoint is python/runs/school-1798483780896427400/latest.pt at 168,776 steps and 43,175 world-model updates. All three stages advanced the optimizer and produced finite, changed world weights. The timing head is frozen during Unreal swims. Its training signal comes from the separate motor simulations. The test suite passed 212 tests.

## Paired live results

Two shapes on six paths, 12 fresh reef seeds, then reversed shapes on the same reefs for stationary pulsing targets. Each fish ran 24 swims using the optimized default. The established current fish is school-1798466193983117700. This compares complete fish including the stereo interceptor and continued learning. It cannot attribute differences to training alone.

| Outcome | Current fish | Retrained interceptor |
|---|---:|---:|
| Moving spheres within 60 cm | 2/6 | 1/6 |
| Moving toruses within 60 cm | 1/6 | 1/6 |
| Physical touches on pulsing spheres | 5/6 | 5/6 |
| Physical touches on pulsing toruses | 0/6 | 2/6 |
| First touch at requested size | 0/12 | 0/12 |
| First touch within 100 ms | 3/12 | 1/12 |
| Mean absolute timing error on touches only | 200 ms | 286 ms |
| Reef passages | 24/24 | 24/24 |
| Swims with obstacle contact | 0/24 | 1/24 |

The retrained fish gained both decelerating catches and lost one each on zigzag, loop and wander. The paired bootstrap interval for the moving clean-success difference was −41.7 to +25.0 percentage points. The stronger synthetic timing score did not translate to better first-touch timing in this trial. Retain the established checkpoint as the performance baseline.

Moving arrivals use distance to center. A torus can satisfy that criterion without rim contact. Physical tests require a collision with the target and apply the existing 0.001 cm first-touch tolerance. On timed swims the interceptor reported a ring on 309 of 396 measured updates in torus trials and 2 of 608 in sphere trials. On moving trials those counts were 244/370 and 0/252. These are correlated measurement flags, not independently verified detections. The two shapes were assigned different reefs within each objective. A shape-swap repeat on the same reefs is needed to isolate shape effects.

### Control time

| Pooled p95 in ms | Current fish | Retrained interceptor |
|---|---:|---:|
| First nine blocks before visible demo | 53.7 | 54.7 |
| Moving, full run | 73.9 | 85.1 |
| Timed, full run | 106.9 | 116.3 |

The visible zigzag demonstration ran alongside the later benchmark blocks. Timings rose during that period. The 80 ms target was missed in the full run. A separate timing run without display contention would be needed to attribute the increase. All scores include those later blocks. The additional eight display swims are excluded.

### Watch zigzag

Close any earlier slot 0 Colony window first. Run .\watch-zigzag.cmd to display the paired fish on four zigzag reefs. The first fish is the established checkpoint, then the new interceptor. Order alternates by reef. C changes the camera and P pauses. The live training overlay is shared with training but these weights are frozen. To use different local weights, pass the candidate and reference paths in that order.

## Reproducing the experiment

Use the existing Unreal school worker and original checkpoint files in D:\Colony. Start a fresh Python process after building. Each training command prints a new run folder on its first line. Substitute the matching checkpoint paths from that run when repeating locally. The output directory for the paired trial should be new.

~~~powershell
.\build-control.cmd
$env:COLONY_FAST=$null
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$python='.venv\Scripts\python.exe'
& $python -m unittest discover -s python -p 'test_*.py'
$current='python/runs/school-1798466193983117700/latest.pt'
$previous='python/runs/school-1798470333818295500/latest.pt'
$a=Get-Content Local/live-confirm/06-new-loop-reference/scored.txt
$b=Get-Content Local/live-confirm/06-new-loop-fast/scored.txt
& $python python/probe_gaze.py "$a/gaze-1-directional.json" --other "$b/gaze-1-directional.json"
& $python -u python/confirm_control.py Local/stable-repeat --stable --run $previous $current
& $python -u python/confirm_control.py Local/matched-repeat --matched-loop --run $previous $current

$common=@('--multi-reef','--tracker','current','--fish','1','--first-slot','7','--headless')
& $python -u python/school.py --resume $previous @common --frames 900 --experiment-seed 2485 --objective pursuit
$moving='python/runs/school-1798483454563503800/latest.pt'
& $python python/train_timing.py $moving Local/timing-repeat.pt --resume
& $python -u python/school.py --resume $moving @common --frames 430 --experiment-seed 2486 --objective timed-touch --size minimum --interceptor Local/timing-repeat.pt
$minimum='python/runs/school-1798483674897927100/latest.pt'
& $python -u python/school.py --resume $minimum @common --frames 430 --experiment-seed 2487 --objective timed-touch --size medium
$medium='python/runs/school-1798483780896427400/latest.pt'
& $python -u python/trial_interceptor.py $medium $current Local/eval-repeat --fresh-first 1723000000
& $python python/report_interceptor.py Local/eval-repeat
~~~

The first confirmation intentionally returns a nonzero status when any paired success count declines. The matched loop is an independent check. The live renderer can vary between runs. The local evidence is in Local/live-stable, Local/live-same-gaze, Local/resume-stable and Local/eval-stable.
