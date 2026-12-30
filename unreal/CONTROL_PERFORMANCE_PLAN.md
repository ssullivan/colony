# Colony control performance plan

## Objective

Meet the 80 ms p95 observation-to-command budget on each test condition while preserving the fish's sensory inputs, behavior and safety. Keep the existing implementation available as a synchronous CPU reference. This is an implementation plan. The measurements below describe the existing controller and an isolated detector benchmark.

## Where the time goes

The sample covers the first seven completed unseen-reef blocks in `Local/intercept-results/results.json`, indices 04 through 10, on December 28, 2026. These are 35 pairs across zigzag, minimum-size pulse, loop, medium pulse, acceleration, slower medium pulse and deceleration. The same reef can appear under more than one objective. This subset is a performance diagnostic. Use the complete paired trial for final behavioral comparisons.

| Arm | Actions | Control p95 | Actions over 80 ms | Refresh p95 | Other p95 |
|---|---:|---:|---:|---:|---:|
| Current fish | 7,125 | 91.2 ms | 889 | 106.4 ms | 65.0 ms |
| Interceptor candidate | 6,914 | 99.8 ms | 1,530 | 113.3 ms | 74.6 ms |

The candidate missed **1,413 of its 1,530 deadlines on refresh ticks** (92.4%). Every third tick runs full stereo odometry and multiresolution spatial fusion together. The refresh group contains 2,316 actions and the ordinary group contains 4,598. All ticks still have stereo images.

| Candidate stage, mean ms | Refresh | Ordinary |
|---|---:|---:|
| Mapping timer | 19.2 | 0.3 |
| Odometry timer | 18.5 | 8.3 |
| Planning timer | 22.4 | 22.3 |
| Remaining control work | 25.1 | 23.9 |
| Total control | 85.1 | 54.8 |
| Additional cycle time outside control | 28.2 | 27.4 |

The mapping timer includes reef processing where enabled. Planning includes orientation, trajectory prediction and clearance scoring. The residual includes perception, timing, motor control and instrumentation. Profile these components separately before attributing the totals to a neural network. Timings are rounded independently. Compute percentiles over the individual actions, never by adding stage percentiles.

The deployed Python environment used CPU PyTorch. Unreal rendered and warped the eyes on the RTX 3070. In the separate PyTorch 2.11.0+cu128 benchmark, the detector processed one stereo pair at a time for 300 iterations across recorded frames after 40 warm-ups per case. The maximum absolute output difference was 0.00000382 and peak allocated CUDA tensor memory was 63.1 MiB. Those numbers apply to the detector bench only.

| Detector p95 | CPU | RTX 3070 |
|---|---:|---:|
| Prepared inputs resident, model forward | 5.89 ms | 1.70 ms |
| Rectified eyes through peak extraction, including transfers | 6.59 ms | 2.98 ms |

An optimistic sensitivity calculation on the candidate traces subtracts 3.6 ms on every tick with detector peaks, giving 96.4 ms p95. Removing all recorded mapping time gives 80.5 ms. Doing both gives 77.3 ms. These estimates assume zero overlap overhead and no contention, and are **not measured outcomes**. There is little margin. Optimize both the critical path and the underlying work.

## Reproduce measurements

Run from the repository root in PowerShell after active trials finish. Existing traces can be inspected without starting Unreal. The script prints action counts, missed deadlines, inclusive p95 in ms and mean stage times. Python's exclusive percentile convention can differ slightly near a rounding boundary.

```powershell
@'
import json
from pathlib import Path
import numpy as np
runs = json.loads(Path("Local/intercept-results/results.json").read_text())["trials"]
blocks = [v for k,v in sorted(runs.items()) if 4 <= int(k.split("-")[0]) <= 10]
assert len(blocks) == 7
for arm in ("current","directional"):
    rows = []
    for block in blocks:
        for i in range(len(block[arm])):
            path = Path(block["folder"]) / f"gaze-{i}-{arm}.json"
            for tick,r in enumerate(json.loads(path.read_text())["diagnostic"]):
                t = r["tracking"]
                c,m,o,p = r["control_ms"],t["mapping_ms"],t["odometry_ms"],r["planning_ms"]
                rows.append([tick%3 == 0,c,m,o,p,c-m-o-p,r["cycle_ms"]-c])
    a = np.array(rows)
    for label,group in (("all",a),("refresh",a[a[:,0]==1]),("other",a[a[:,0]==0])):
        print(arm,label,len(group),int((group[:,1]>80).sum()),
              round(float(np.percentile(group[:,1],95)),1),
              group[:,1:].mean(0).round(1))
'@ | .venv\Scripts\python.exe -
```

Reproduce the isolated CPU and CUDA benchmark in the existing separate wheel directory. Restore the normal import path afterward. Confirm that the result actually names the GPU and includes both CUDA rows.

```powershell
$oldPath = $env:PYTHONPATH
try {
    $env:PYTHONPATH = (Resolve-Path Local/gpu-torch).Path
    .venv\Scripts\python.exe python/benchmark_rim.py python/runs/rim-timed-1.pt python/runs/fovea-eval-1798466437320453700/gaze-0-directional.npy
} finally {
    $env:PYTHONPATH = $oldPath
}
```

Run regression tests and repeat the existing validation matrix in a fresh folder. Use an available slot 8 and the already built school worker. Keep the viewer flag consistent. The suite compares two fish. To isolate an optimization, run the **same** matrix once on each code revision with identical weights, seeds, objectives and worker binary, then compare each arm with itself across revisions. Preserve the original trial data.

```powershell
$env:COLONY_EYE_TEST = 'Local/optics2'
$env:OMP_NUM_THREADS = '1'
.venv\Scripts\python.exe -m unittest discover -s python -p "test_*.py"
$out = "Local/performance-" + (Get-Date -Format "yyyyMMdd-HHmmss")
.venv\Scripts\python.exe -u python/trial_interceptor.py python/runs/school-1798470333818295500/latest.pt python/runs/school-1798466193983117700/latest.pt $out
if ($LASTEXITCODE -ne 0) { throw 'Incomplete paired evaluation' }
.venv\Scripts\python.exe python/report_interceptor.py $out
```

## Stage 1. Measure work and sensor age

1. Freeze checkpoint hashes, worker build, projection calibration, seeds, tracker, objective and onset phases. Record OS, CPU, GPU, driver, PyTorch versions, thread counts, active agents, viewer, temperatures, clocks and power settings. Repeat warm and sustained workloads on an idle machine. Report first-run initialization separately.
2. Add spans in `school.py`, `odometry.py`, `spatial.py`, `interceptor.py`, `world.py` and `passage.py`. Separate rectification, gaze and recognition, matching, descriptor refinement, each grid's fusion/read, reliability, inspection, detector, association, phase fitting, model encoding, GRU rollout, geometric penalties, motor adaptation and diagnostics. Record queue wait, dropped samples, per-frame allocation and bytes copied. Sample profiling sparingly and retest with profiling disabled.
3. Assign an episode ID and frame sequence to the synchronized pair, retinal calibration, gaze, IMU and pose. Record exposure midpoint, image readiness, controller start, action issue, actuator receipt and simulator reply. Use synchronized clocks or measured offsets. Distinguish simulation time from host wall time. The 50 ms simulation tick and 80 ms processing target are different quantities. Report sensor-to-actuator delay alongside control and full cycle latency.
4. For GPU timings use CUDA events on the relevant stream and a final benchmark synchronization. Avoid synchronizing the production loop for logging. Check end-to-end time with the renderer active. Measure p50, p95, p99, worst case, deadline misses, consecutive misses, power, VRAM and throughput by objective and refresh cadence.

## Stage 2. Preserve synchronous behavior and reduce CPU work

* Reuse sampling grids, camera constants, ray steps, decay vectors and trajectory offsets by shape, projection, device and dtype. Invalidate all dependent buffers on reconfiguration. Reuse contiguous workspaces and avoid redundant copies, Python object creation and repeated array conversions. Keep mutable data isolated across fish.
* In `Grid.fuse` and `Grid.read`, benchmark compact active-index arrays and occupancy masks against the current Python set conversions. Retain tagged wraparound, distinct evidence per scan, surface priority, confidence decay, all three resolutions and all free rays. Check memory after long swims.
* Measure `Reliability.correct` neighborhood construction and `Inspect.scan` separately. Reuse buffers and vectorize lookups. Preserve every neighbor and confidence value used by exploration, displays and collision avoidance. Only prune a computation after proving equality for all consumers.
* Profile the existing batched 36 trajectories over 24 steps. `World.imagine` already batches independent drive and output projections. Test compiled fixed-shape recurrence and shared distance computation for hull and stopping-tip queries. Keep the learned recurrence, body adaptation, reverse, simultaneous turns and depth, stopping margin, obstacle classifier and spatial penalties. Compare every candidate score and chosen action against the reference.

## Stage 3. Overlap independent work

* Start stereo rim detection immediately after rectification, concurrent with odometry and mapping. Consume only the same pair's peaks after the matching pose is ready. Use bounded, preallocated buffers with explicit completion events. Keep temporal updates, identity association, phase estimation and action selection ordered. Clear jobs on reset and forbid reuse across frame or eye IDs.
* First parallelize the independent resolution grids within one scan, using one immutable input snapshot and a barrier before their combined decision. Keep the original scan cadence. Compare the whole map and decisions at each barrier. Limit CPU thread oversubscription and measure contention with Unreal.
* If necessary, separately test pipelining slower map maintenance across ticks. This is a behavioral change. Give the safety layer current raw stereo points, odometry, stopping checks and escape logic on schedule. Publish complete, timestamped world-frame snapshots atomically, transform them into the current body frame, and decay confidence using actual age. Never mix grid generations. Do not allow the map to be more than one extra control tick old. On timeout, queue overflow or missing data, synchronously refresh or enter the existing conservative stop behavior. Do not silently steer using stale estimates.
* Use measurement timestamps to advance the tracked target and its covariance to expected actuation. Include sensor and actuator delay exactly once. Maintain measured control delay separately from the learned motor response. Re-evaluate braking distance and timed contact under delay, jitter and lost observations.

## Stage 4. CPU and GPU deployment

Keep the CPU path fully functional. Benchmark thread affinity and bounded worker pools for one fish and multiple agents. Validate single-thread numerical parity before enabling parallelism.

On CUDA, first move the detector's preparation, inference and top-three peak extraction together. Compare a pinned, nonblocking copy of the stereo pair against device-resident inputs. Keep the shared stereo contract unchanged and never download the high-resolution source images. Test additional kernels only if the measured transfer and synchronization cost is favorable. Use FP32 first. Treat reduced precision, graph capture and quantization as separate optional experiments with explicit accuracy gates. Test the same precision settings on CPU and GPU where supported.

For a robot, rerun the same recordings on the intended hardware, then repeat with the actual cameras, synchronized IMU, controller, actuator bus and sustained thermal envelope. Measure capture-to-actuation latency, average power in watts, energy per action in joules, memory, throttling and missed deadlines. Desktop RTX results cannot establish a robot's control rate.

## Verification and rollback

* Add deterministic replay tests for the same synchronized raw pair and sensor history. Compare rectified images, measured gaze, peaks, disparity, range, velocity, phase, timing windows, voxel evidence, route scores, contact predictions, motor commands and hidden state. For exact CPU refactors require identical discrete decisions. For numeric variants record per-stage FP32 tolerances before testing, require identical safety decisions and inspect any near-threshold change before promotion.
* Inject swapped eyes, mismatched pose, stale frames, GPU stalls, delayed map completion, reset during a pending job, descriptor failures and worker shutdown. Verify recovery, bounded queues, no cross-episode state and no privileged simulator labels. Test peripheral and occluded targets, narrow openings, braking, reverse, weak currents, adaptive steering and response delay.
* Use the eight original and 30 unseen reefs, both shapes, full moving and timing schedules and matched starts. Track clearance, obstacle impacts, clean catches, physical touches, exact first-touch timing, early/late error, missed observations, false locks and prediction errors. Keep the existing 0.001 cm contact tolerance. Require no new unsafe event, no decline in any paired success count and no degradation of sensor accuracy or calibration. Report uncertainty by paired reef and repeat boundary cases.
* Require control p95 at or below 80 ms per condition and publish separate refresh p95, p99, deadline-miss rates and end-to-end latency. Investigate tail regressions before enabling the new default. Do not claim a win from fewer rays, fewer rollouts, lower resolution, shorter horizons, skipped observations, weaker collision checks, disabled capabilities or moving work outside the timer.
* Keep each optimization independently switchable and disabled until verified. On a failed check revert that stage to the last validated implementation, preserve the active checkpoint and save a minimal failing trace. On-device stale input or missed safety deadlines require a safe fallback even when the average budget passes.

## Measured outcome

See [CPU control results and reproduction commands](CONTROL_PERFORMANCE_RESULTS.md). All 32 live condition and checkpoint combinations met the 80 ms control p95 goal. The current fish kept 10/30 unseen moving arrivals. The interceptor changed from 11 to 10. Keep the optimized path opt-in pending further live repeats and investigation of tail latency.
