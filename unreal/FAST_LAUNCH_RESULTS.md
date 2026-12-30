# First-touch accuracy and launch latency

[Compare the 56 final swims](Local/fast-launch-test-3/replay/comparison.html) · [Final measurements](Local/fast-launch-test-3/launch_report.json) · [Motor audit](Local/fast-launch-test-3/audit.json)

**The optimized controller met the 85 ms p95 budget and tied the current fish on first-touch accuracy.** One initial decision exceeded 85 ms. The current fish remains the default. The accelerated comparison is available with `--decision-part window-adv-fast`.

## Final Unreal comparison

| Measurement | Current fish K | Optimized contact Y |
|---|---:|---:|
| Painted first touch | 15/28 | 15/28 |
| Vertical rotating torus | 8/16 | 8/16 |
| Vertical torus, any touch | 16/16 | 15/16 |
| Horizontal rotating torus | 2/4 | 2/4 |
| Vertical rotating sphere | 4/4 | 4/4 |
| Horizontal rotating sphere | 1/4 | 1/4 |
| Any physical touch | 27/28 | 27/28 |
| Median time on first decision exposures | 65.64 ms | 65.97 ms |
| p95 on first decision exposures | 87.22 ms | **83.74 ms** |
| Vertical torus p95 on those exposures | 80.93 ms | **84.41 ms** |
| First decision exposures over 85 ms | 2/28 | 1/28 |
| Worst time on those exposures | 107.51 ms | 85.65 ms |
| All control ticks p95 | 76.27 ms | 69.83 ms |
| All control ticks over 85 ms | 47/3,862 | 12/3,906 |

The final version was faster overall. On the vertical torus initial exposures it was 3.48 ms slower at p95. The margin to the threshold there was only 0.59 ms. The [85.65 ms case](Local/fast-launch-test-3/replay/911497653.html#Y) was a vertical torus timeout. K reached that ring but missed the paint.

One Unreal worker ran both fish in counterbalanced order on each open-water case. The fish had 16.75 seconds to make first physical contact within 25.71° of the moving paint center. A timeout or an off-mark first touch counted as a miss. The first 16 scenarios balanced shape and direction. The last 12 were dedicated to vertically moving, rotating toruses.

## Optimization passes

Each row uses the same 28 scenarios. The change in current-fish timing across runs illustrates the effect of system load. The timing differences between runs are estimates.

| Live pass | K matched p95 | Y initial p95 | Y vertical initial p95 | Y launch comparison alone p95 | Y late initial ticks |
|---|---:|---:|---:|---:|---:|
| [Native hull checks and motor reuse](Local/fast-launch-test-1/launch_report.json) | 89.19 ms | 97.12 ms | 90.54 ms | 17.79 ms | 3 |
| [Also overlap tracking with map updates](Local/fast-launch-test-2/launch_report.json) | 86.15 ms | 91.47 ms | 83.19 ms | 17.60 ms | 3 |
| [Also fit the leading stereo pair early](Local/fast-launch-test-3/launch_report.json) | 87.22 ms | 83.74 ms | 84.41 ms | 16.43 ms | 1 |

The final controller reused 13 complete motor schedules, 52 individual speed curves and 26 early stereo outline fits across 28 launch comparisons. The 14 delayed releases took 72.78 ms p95, with none over 85 ms. The [earlier unoptimized controller](RESWEEP_RESULTS.md) measured 127.22 ms p95 on a different set of scenarios. Its timing is historical context.

## The two vertical torus decisions that changed the score

* [Recovered hit](Local/fast-launch-test-3/replay/1495405542.html#Y). The fish delayed launch by 0.10 s. Its first contact moved from 29.9° to 18.3° from the paint center, inside the 25.71° boundary.
* [Lost hit](Local/fast-launch-test-3/replay/904870538.html#Y). A 0.25 s delay moved the first touch from 7.8° to 133.2° away. A promising predicted contact can still be badly wrong on the other side of the ring.
* [Glide](Local/fast-launch-test-3/replay/1753545684.html#Y). The controller chose a 0.40 s glide. Both hit, with angular error changing from 18.8° to 12.8°.

The optimized fish kept six original vertical torus launches, chose seven additional waits and chose three glides. The two outcomes that changed were both waits. It scored 4/8 on regular and 4/8 on varied vertical toruses, matching the current fish in both groups. All 16 counted, including a timeout for the optimized fish.

## What the timing measures

The clock starts as the controller takes the stereo image and sensor sample and stops when it issues a motor command. It includes perception, planning and actuation. Rendering, the simulator's physics step and offline scoring are outside this interval. The 85 ms threshold applies to the 95th percentile. An individual overrun still matters and is counted separately.

For each case I used the first launch decision, including decisions that kept the original launch. The current fish does its usual work on the **same camera exposure**. It does not run the extra decision network. The timing for evaluating launch, wait and glide is part of the full control time. Overlapping stages cannot be summed.

The [frozen comparison bundle](python/runs/resweep-1/comparison.json) and [target list](Local/fast-launch-1.json) were fixed before the first swim. No network weights changed. This is a speed and accuracy check on the existing decision model. Repeating the same panel tests scheduling and reproducibility. Those repetitions do not add independent accuracy samples.

## How the controller saves time

- The [swept hull calculation](python/swept_hull.h) rules out whole motion segments that cannot touch. The oriented box fits inside a sphere of radius 0.152 m, including contact tolerance. A segment entirely outside the expanded axial extent is clear. For a torus, if the initial distance to its centerline exceeds the tube radius plus the hull bound and the full translation distance, the segment is clear even if the fish turns. All other segments keep the original continuous collision search. A pass through the hole can still be a miss.
- The [native code](python/launch_kernels.cpp) builds the same trajectories and evaluates independent hull paths in parallel. It retains all five approach lanes, five uncertainty samples and the original horizon. Each trajectory stops at the first physical touch, including one between samples.
- [Motor forecasts](python/launch_physics.py) use the same learned gains, delayed command queue, tail response, drag and estimated current. The cache lives for one observation and is cleared on both a sensor update and a new motor command. The controller can share a schedule when the horizon and locked action match. It reuses only directly simulated wait and glide curves that cover the delay and recovery. A shifted long wait needs a fresh forecast.
- [Surface planning](python/launch_window.py) runs beside the center planner. It writes to a private command until both have finished. [Target tracking](python/school.py) can run beside map updates after odometry has produced the current pose. The final variant also fits the strongest stereo outline while computing odometry. The [tracker](python/interceptor.py) still evaluates the complete set of stereo associations. A different box in either eye forces the regular fit. No previous-frame fit or simulator truth goes into a decision.

## Verification

[Reference replay](Local/fast-launch-parity-1.json) checked the 28 earlier decisions and 84 finalists from the [previous experiment](RESWEEP_RESULTS.md) against the new physics. The selected action, score, feasibility, contact point, arrival time and predicted mark agreed. The largest speed difference was under 0.000000000000001 m/s. In a separate instrumented replay of three recordings, the original and accelerated versions issued identical commands on all 423 frames. Those [original](Local/launch-probe-orig/timing.json) and [accelerated](Local/launch-probe-fast-2/timing.json) timings exclude the live simulator and use the first scheduling variant.

The final live audit verified identical stereo images, poses, sensor readings and previous actions across 2,974 matched exposures before intervention. It reproduced all 28 action selections and the 84 finalist scores from the recorded state. Repeating the panel preserved each arm’s own images and motor commands across all 3,862 K frames and 3,906 Y frames. All 472 Python tests and all three adaptive motor audits passed. The comparison page and playback controls were checked at 1,250 px and 390 px widths.

## Reproduce on Windows

Use PowerShell in the Colony project with the Unreal school worker, checkpoints and project environment available. The build needs the Visual Studio x64 C++ tools. The panel generator excludes previous experiments on disk. Reuse the saved panel for the exact scenarios. New output directories preserve the original recordings.

~~~powershell
.\build-control.cmd
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
$py='.venv\Scripts\python.exe'
$body='python/runs/school-1798485901454086700/latest.pt'
$surge='python/runs/surge-1/latest.pt'
$dest='python/runs/resweep-1'
$panel='Local/fast-launch-1.json'
if (!(Test-Path $panel)) {
    & $py python/advantage_panel.py Local/window-1.json $panel --seed 226748 --frozen "$dest/comparison.json"
}
& $py python/launch_parity.py Local/resweep-test-1 $body $surge Local/fast-launch-parity-repeat.json
foreach ($level in 0,1,2) {
    $env:COLONY_LAUNCH_OVERLAP="$level"
    $live="Local/fast-launch-repeat-$level"
    .\rotate.cmd $live --first 226748 --repeats 7 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest $panel --decision-part window-adv-fast --decision-rule "$dest/comparison.json"
    if ($LASTEXITCODE -ne 0) { throw 'Live trial failed' }
    $extra=@()
    if ($level -gt 0) { $extra=@('--reference','Local/fast-launch-repeat-0') }
    & $py python/launch_report.py $live $panel "$dest/comparison.json" $body $surge @extra
    if ($LASTEXITCODE -ne 0) { throw 'Replay check failed' }
    & $py python/audit_propulsion.py $live $body $surge
}
& $py python/rotation_view.py $live "$live/replay"
$env:COLONY_EYE_TEST='Local/optics2'
& $py -m unittest discover -s python -p 'test_*.py'
~~~

The final scheduling level is the default for `window-adv-fast` only. Level 0 runs the new hull and motor code with parallel surface planning. Level 1 adds parallel target tracking. Level 2 adds the early outline fit. The standard controller and the earlier `window-adv-sweep` experiment remain available unchanged.
