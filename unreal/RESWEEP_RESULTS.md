# First contact after waiting or gliding

[Compare all 84 live swims](Local/resweep-test-1/replay/comparison.html) · [Scores and timings](Local/resweep-test-1/resweep_report.json) · [Checkpoint](python/runs/resweep-1/model.json) · [Previous study](DELAY_MOTION_RESULTS.md) · [Python replay benchmark](#python-version-and-control-speed)

**The new calculation tied the current fish on vertical toruses and lost one hit overall.** It reached 15 of 16 vertical toruses. One extra touch was off the mark. The current controller remains the default.

## Fresh Unreal swims

All three controllers ran the same [28 cases](Local/resweep-1.json), rotating through the six controller orders on one worker. The first 16 covered the four shape and motion combinations. The last 12 were additional vertical toruses. The vertical toruses included eight standard and eight varied conditions. This was open water. Each fish had 16.75 seconds. Only a first physical touch within 25.71° of the rotating painted center counted. Timeouts counted as misses.

| Outcome | Current fish K | Motor forecast Z | Recomputed contact Y |
|---|---:|---:|---:|
| Vertical torus | **8/16** | 7/16 | **8/16** |
| Vertical torus, any touch | 14/16 | 13/16 | 15/16 |
| Horizontal torus | 2/4 | 3/4 | 3/4 |
| Vertical sphere | 4/4 | 4/4 | 3/4 |
| Horizontal sphere | 3/4 | 2/4 | 2/4 |
| Painted first touch | **17/28** | 16/28 | 16/28 |
| Any physical touch | 26/28 | 25/28 | 26/28 |
| Pooled control p95 | 81.74 ms | 80.36 ms | 80.82 ms |
| Swims above 85 ms p95 | 5 | 4 | 4 |
| Initial extra decision p95 | — | 116.65 ms | 127.22 ms |
| Initial extra decisions above 85 ms | — | 22/28 | 24/28 |

K and Y both hit 4/8 vertical toruses in each condition. On the vertical toruses Y kept ten scheduled launches, added three waits and glided three times. The two delayed hits were one wait and one glide. The individual choices reflect how challenging the cases appeared to the fish. The totals alone cannot establish which action was best.

Y changed four of Z’s 28 decisions. Those changes prevented two timeouts but yielded no additional painted hits. Two other swims changed scoring outcome despite keeping the same delay. Updating the estimated contact direction changes what the steering network sees at release. On the nine physical contacts after a Y delay across both shapes, average absolute timing error **increased** from 182 to 224 ms. These selected cases are a different sample from the assigned-action validation below.

### Watch the decisions

Choose **Recomputed contact** and **Forecast**. White crosses show predicted or actual hull contact. The third torus shows the steering tracker's estimate at the same arrival time when available. That comparison is displayed offline.

* [Vertical torus recovered by Y](Local/resweep-test-1/replay/1447682750.html#Y) · [Snapshot](Local/resweep-test-1/replay/1447682750.png). Z and Y both waited 0.25 s. Their steering commands diverged at release. Y hit 11.7° from the center, compared with 38.5° for Z and 47.3° for K.
* [Wait that lost a hit](Local/resweep-test-1/replay/1436692486.html#Y). K hit at 14.2°. Both experimental controllers waited 0.25 s and struck the opposite side of the ring.
* [Glide with a large error](Local/resweep-test-1/replay/1580761698.html#Y). The 0.80 s glide produced a predicted gap of 4.5°. The measured gap was 112.0°. Z glided for the same duration and missed by 53.5°.
* [Extra contact outside the paint](Local/resweep-test-1/replay/792067864.html#Y). Y waited 2.05 s and touched 33.4° off center. K and Z timed out.
* [Lost vertical sphere](Local/resweep-test-1/replay/index.html#Y). Z hit at 19.7° and Y timed out after the same 0.10 s wait.

The paired replay verified 7,878 exposure pairs across the two comparisons with K, including images, poses, sensors and prior commands. It reproduced the choices, relative scores and new contact geometry. The [adaptive motor audit](Local/resweep-test-1/audit.json) also passed. Timing uses control ticks from exposure through command generation. Some offline checks ran while the worker was active. Small timing differences between controllers can reflect host load.

## What changed

Previously the controller used the improved motor predictions to rank choices while keeping the original contact forecasts. [The new calculation](python/resweep.py) keeps each proposed release time, aim deadline and approach lane fixed. For the leading wait and glide it recomputes when and where the hull will first touch. This keeps the alternatives aligned with the actions actually executed in the paired training runs.

* Integrate the difference between the adaptive forecast and the corrected speed curve through launch and half a second of recovery. Preserve travel already accumulated. Decay the remaining speed difference under the same drag model as the longer simulations.
* Move each predicted hull center along its delayed steering direction. Preserve the five original combinations of heading, target movement, drift and speed uncertainty. Run the same [native first-contact test](python/window_rollout.py) again and rotate the paint to each new intersection time.
* Disallow an option when the central path misses, the turn cannot finish, or any variant touches during the delay. A rejected choice cannot promote another delay the network has never seen.
* Supply revised geometry to the previous scorer along with eight new inputs describing the changes in time, contact location, mark, angular gap, score, support, feasibility and vertical offset. The winning contact direction also informs terminal steering. A controller can make the same wait decision and subsequently steer differently.

[Decision training](python/train_resweep.py) reused 88 matched scenarios, each with three recorded swims. One forced launch left 87 full sets of choices. [Replay](python/resweep_replay.py) reconstructed launch geometry using inertial readings, stereo center observations, the rotation estimate and motor history. It checked every candidate against the original recording before changing its travel forecast. The motor fit for each training example excluded its scenario group. Of 174 recalculated alternatives, one became ineligible. The five decision networks each resumed for 32 updates with only the eight new input columns trainable. The earlier decision parameters, motor weights, body, vision and steering weights remained fixed.

## How accurate were the forecasts?

Before grading the new live results, I checked the assigned waits and glides from the earlier [independent vertical-torus study](python/runs/resweep-1/geometry.json). These 24 scenarios were separate from training and the new live panel. The 48 delayed swims included 47 physical contacts and one timeout. The table compares mean absolute errors against the same recorded contact in each pair. This checks forecasts on the original maneuvers. Choosing a different maneuver or changing the steering target can change the result.

| Error | Before | Recomputed |
|---|---:|---:|
| Time after a wait, 23 contacts | 318.2 ms | 290.6 ms |
| Time after a glide, 24 contacts | 172.0 ms | 134.6 ms |
| Time across both actions | 243.6 ms | 210.9 ms |
| First point on the target | 30.06 cm | 30.21 cm |
| Paint orientation | 64.95° | 65.02° |
| Angular distance from paint center | 59.69° | 60.72° |

### Separating arrival time, paint and body position

The planner and the steering controller have different estimates of the rotating mark. To isolate timing, I projected each estimate to the recorded instant of contact. On those 47 contacts, mean angular error was 61.4° for the planner and 7.5° for the steering tracker. At the recomputed arrival time, the same comparison was 65.0° and 15.7°. All 47 tracker estimates came from the same initial exposure, before the maneuver.

The error in the predicted **gap between hull and mark** remained 49.1° using the steering tracker. Replacing its paint estimate with the measured paint position gave 49.6°. Replacing the predicted hull contact with the measured hull contact and keeping the tracker estimate gave 11.9°. These offline substitutions help identify where the forecast fails. Measured angles and contact points are never policy inputs.

### Separate offline contact predictor

I fitted a [small regression model](python/rim_forecast.py) to the direction around the ring where the body contacts it. Two coordinates represent direction continuously across the ±180° boundary. Fourteen coefficients are shared between the horizontal and vertical axes. Inputs include the original and updated sweeps, steering estimate, predicted paint motion, center motion and the proposed action. The fit used 152 earlier contacts from 56 torus scenarios. It predicts direction conditional on touching and cannot predict timeouts.

In the [assigned validation swims](python/runs/resweep-1/rim_validation.json), average error around the rim fell from 67.0° to 53.8° on 47 delayed contacts. Combining this model with the steering tracker reduced gap error from 49.1° to 45.5°. Including scheduled launches, the rim error fell from 59.7° to 51.9° over 70 contacts. These estimates are exploratory because the model design followed diagnosis of this panel. No swim used this additional predictor for control.

For the [new controller’s 15 live vertical-torus touches](Local/resweep-test-1/rim_report.json), the separate predictor reduced mean error around the rim from 47.3° to 36.7° in replay. With the steering tracker’s paint forecast, mean absolute gap error fell from 35.6° to 24.2°. The diagnostic was designed while the live runs were in progress. A prospective test would need fresh scenarios and explicit handling of timeouts before the fish uses it to steer.

## Python version and control speed

**Python 3.15.3 works for the tested headless control loop.** The baseline remains CPython 3.13.7. I verified the [official Windows x64 embedded archive](https://www.python.org/downloads/release/python-3153/) against its published SHA-256 and used it locally under [the benchmark directory](Local/python315-bench-1). The existing virtual environment and system Python are unchanged. The embedded distribution omits Tkinter. The desktop instrument window still requires a Tk-enabled Python. The camera overlay and HTML replay now import independently of the desktop viewer.

Both builds ran PyTorch 2.16.0+cpu and NumPy 2.5.5, with [matching package versions](Local/python315-bench-1/versions.txt). [PyTorch](https://pypi.org/project/torch/2.16.0/) and [NumPy](https://pypi.org/project/numpy/2.5.5/) both publish matching 64-bit Windows wheels. Both test runs passed all 462 tests.

[Full control replay](python/replay_resweep.py) fed the same recorded stereo images, gaze poses and sensors to the visual, planning and motor networks. The two vertical torus swims include a successful wait and an unsuccessful glide. Each pass used a fresh process. The sequence was 3.13, 3.15, 3.15, 3.13. Every pass reproduced the recorded motor and fin commands across all 241 ticks, and both interpreters produced identical gaze commands. Dropping the first 10 ticks of each swim left 442 measured ticks per version.

| [Replay results](Local/python315-bench-1/summary.json) | 3.13.7 | 3.15.3 |
|---|---:|---:|
| Median | 54.28 ms | 52.82 ms |
| Mean | 55.70 ms | 55.02 ms |
| p95 | 70.13 ms | 70.52 ms |
| Ticks above 85 ms | 4 | 6 |
| Four launch decisions | 89.72–91.25 ms | 87.51–89.87 ms |

The 3.15 median was 1.46 ms faster. Its p95 was 0.38 ms slower. All eight launch decisions exceeded 85 ms. This small sample provides evidence of compatibility with the controller. It cannot establish a sustained p95 improvement. The replay excluded a running Unreal worker, live publishing, and physics feedback into the next observation. Its latency should only be compared between these two replay configurations.

During the live Y run the time spent in the launch window calculation alone was 29.58 ms median and 39.57 ms p95. A separate profile of repeated launch calculations attributed roughly a third of measured time to the native hull sweep wrapper. That profile included instrumentation overhead. Reusing matching motor forecasts and reducing redundant hull checks are more promising for the slow frames than switching Python alone.

## Reproduction

Use the saved [motor study](DELAY_MOTION_RESULTS.md#reproduction) collections and trained model. The first command that generates a panel excludes all existing runs. For these exact cases reuse [the saved panel](Local/resweep-1.json) and skip the generation step. Use fresh output directories to preserve earlier results. Run the live comparison on a single worker.

~~~powershell
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
$py='.venv\Scripts\python.exe'
$body='python/runs/school-1798485901454086700/latest.pt'
$surge='python/runs/surge-1/latest.pt'
$panel='Local/resweep-1.json'
$dest='python/runs/resweep-1'
$live='Local/resweep-test-1'
& $py python/advantage_panel.py Local/window-1.json $panel --seed 225631
& $py python/train_resweep.py Local/delay-original-1.json Local/delay-more-1.json python/runs/delay-1/model.json $body $surge $panel $dest Local/window-pilot-a-1 Local/window-pilot-b-1 Local/window-extra-a-1 Local/window-extra-b-1 Local/advantage-a-1 Local/advantage-b-1
.\rotate.cmd $live --first 225631 --repeats 7 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest $panel --decision-part window-adv-sweep --decision-rule "$dest/comparison.json"
& $py python/resweep_report.py $panel "$dest/comparison.json" $body $surge --check Local/delay-check-1.json --roots Local/delay-a-1 Local/delay-b-1
& $py python/rim_forecast.py "$dest/comparison.json" --body $body --surge $surge --original Local/delay-original-1.json --more Local/delay-more-1.json --check Local/delay-check-1.json --roots Local/window-pilot-a-1 Local/window-pilot-b-1 Local/window-extra-a-1 Local/window-extra-b-1 Local/advantage-a-1 Local/advantage-b-1 --validation Local/delay-a-1 Local/delay-b-1
& $py python/resweep_report.py $panel "$dest/comparison.json" $body $surge --live $live
& $py python/rim_forecast.py "$dest/comparison.json" --live $live
& $py python/audit_propulsion.py $live $body $surge
& $py python/rotation_view.py $live "$live/replay"
$env:COLONY_EYE_TEST='Local/optics2'
& $py -m unittest discover -s python -p 'test_*.py'
~~~

The portable runtime and packages are local artifacts. For an independent comparison, point $next at a second Python with the same libraries. Reuse the recorded data and model paths above and choose unused names for the output folders.

~~~powershell
$folder='Local/python315-bench-1'
$next="$folder/runtime/python.exe"
function Invoke-ColonyReplay($Exe,$Name) {
    & $Exe python/replay_resweep.py $live "$folder/$Name" $panel "$dest/comparison.json" 1447682750 1580761698
    if ($LASTEXITCODE -ne 0){exit $LASTEXITCODE}
}
Invoke-ColonyReplay $py 'A1'
Invoke-ColonyReplay $next 'B1'
Invoke-ColonyReplay $next 'B2'
Invoke-ColonyReplay $py 'A2'
& $next -m unittest discover -s python -p 'test_*.py'
~~~

Each output folder includes timing.json. Pool each version’s two runs after dropping ten initial ticks per case. Check every recorded command, including warmup. The [first baseline](Local/python315-bench-1/A1/timing.json), [first 3.15 pass](Local/python315-bench-1/B1/timing.json), [second 3.15 pass](Local/python315-bench-1/B2/timing.json) and [final baseline](Local/python315-bench-1/A2/timing.json) are saved separately.
