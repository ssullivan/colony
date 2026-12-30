# Waiting for a rotating mark

**The fish can slow down, let the mark pass out of sight, and launch before it returns.** The combined controller did this on three of the eight matched development cases. It hit the mark on the first touch in all three. Across all eight cases it hit five. The frozen hybrid hit none. The combined controller is now the default for rotating targets. The current p95 target is 85 ms. The original timing table below retains the 80 ms threshold in effect when the experiment ran.

## Default controller and p95 verification

The combined controller now runs by itself on rotating marks with the same 16.75 s allowance and frozen hybrid weights. The reference hybrid, memory alone, planner alone and both together remain available with `--rotation-study`. The older paired comparison is available with `--legacy-rotation`. These choices leave the ordinary moving and pulsating controller paths in place.

The p95 budget is **85 ms**, inclusive. The scorer compares the unrounded 95th percentile of control times through first touch or timeout. Physics still advances 50 ms per step. New reports use `budget_ms`, `p95_within_budget`, `over_budget` and `over_budget_pct`. Historical fields explicitly named for 80 ms still mean 80 ms.

| Combined controller | Marks | p95 | Decisions over 85 ms |
|---|---:|---:|---:|
| Original comparison | 5/8 | 81.88 ms | 2.82% |
| Additional four targets | 3/4 | 85.90 ms | 5.72% |
| First standalone repeat | 3/4 | 93.11 ms | 13.04% |
| [After removing repeated computation](Local/rotation-default-3/replay/index.html) | 3/4 | 84.55 ms | 4.93% |

The scheduler now simulates duplicate prefixes once, integrates saturated thrust without evaluating discarded gain outputs, and computes the three coordinates at the selected first crossing. Both standalone repeats reproduced all 1,340 motor commands of the four recorded combined swims. The performance comparison uses 629 pre-contact decisions. System load varies and this result leaves little headroom.

~~~powershell
.\rotate.cmd Local\rotation-default-3 --first 10734203 --repeats 1
.venv\Scripts\python.exe python/audit_propulsion.py Local/rotation-default-3 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/rotation-default-3 Local/rotation-default-3/replay --reference Local/rotation-holdout-1
~~~

## Watch one approach

Open [the recorded comparison](Local/rotation-study-1/replay/index.html) locally and press **Play**. The four buttons select different swims on the same target at the same simulated time. Use the event buttons or the arrow keys to move between eye exposures. The teal trace is the fish's estimate. Gold is measured offline in Unreal. The lower trace shows the angle from the sphere-to-fish direction to the center of the mark. Above 90° that center is on the far hemisphere. The actual impact point decides the score.

In case 1405673725 the combined fish entered a sustained brake at 3.75 s. Its last accepted mark direction before launch came at 5.35 s. The center turned away at 5.85 s. The motor requested full thrust at 8.10 s, after 4.35 s of braking and holding. Both estimated forward speed and measured 3D speed were at most 0.20 m/s for 3.95 s of that hold. The mark returned to the near side at 8.90 s. The fish got its next stereo fix at 9.40 s and touched at 10.15 s, 12.08° from the center of the mark. Its launch forecast was 10.30 s. On this same seed the hybrid timed out. Memory alone missed by 108.60° and planning alone by 38.20° from mark center.

| Case | Sustained brake begins | Hold duration | Power resumes | Final launch | Near side | Stereo fix | First touch | Error |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [1641726197](Local/rotation-study-1/replay/1641726197.html) | 2.95 | 1.05 | 4.30 | 5.50 | 5.70 | 6.15 | 7.35 | 11.85° |
| [1405673725](Local/rotation-study-1/replay/index.html) | 3.75 | 4.35 | 8.10 | 8.10 | 8.90 | 9.40 | 10.15 | 12.08° |
| [1405674685](Local/rotation-study-1/replay/1405674685.html) | 2.85 | 2.10 | 4.95 | 5.40 | 6.10 | 6.50 | 8.05 | 14.97° |

Times are simulation seconds. A hold requires at least eight consecutive 50 ms frames with a wait plan, zero requested speed and no glide or escape. At least three must be slow by both speed measurements. Power must resume within ten frames with three consecutive high-speed requests and positive tail commands above 0.25. An anticipatory hit also requires a prior visual fix, a powered commitment with a predicted arrival while the mark is still on the far side, a return and a new stereo fix before the scored hit. A forced launch at the timeout does not qualify.

## Four controllers, identical targets

Each seed ran once per controller. The 16.75 s trials used the same sphere, water, initial conditions, visible markings and spin sequence within each set. The four orders HRBW, RWHB, WBRH and BHWR balance position and preceding controller. The scorer verifies worker records, action settings, positions, orientations, angular steps and impact labels. Later contacts are ignored. Each result requires a physical first touch inside a cap of half-angle π/7 (25.71°). Counts use all cases, including timeouts. Median impact errors use touches only.

| Controller | Touches | Mark hits | Verified holds | Anticipatory hits | Median error | Control p95 | Over 80 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| H · current hybrid | 4/8 | 0/8 | 0 | 0 | 102.52° | 73.11 ms | 1.28% |
| R · rotation memory | 8/8 | 2/8 | 0 | 0 | 106.41° | 78.71 ms | 3.92% |
| W · contact planner | 8/8 | 0/8 | 5 | 0 | 155.86° | 76.47 ms | 3.12% |
| B · both | 8/8 | 5/8 | 3 | 3 | 13.53° | 81.88 ms | 6.26% |

| Spin in Unreal | H | R | W | B |
|---|---:|---:|---:|---:|
| Z axis, positive, 6 s | 0/2 | 0/2 | 0/2 | 2/2 |
| Z axis, negative, 6 s | 0/2 | 0/2 | 0/2 | 1/2 |
| Y axis, positive, 3 s | 0/2 | 1/2 | 0/2 | 0/2 |
| Y axis, negative, 3 s | 0/2 | 1/2 | 0/2 | 2/2 |

**Where it missed.** On [1641727221](Local/rotation-study-1/replay/1641727221.html) and [1405674749](Local/rotation-study-1/replay/1405674749.html), B arrived 0.75 s and 0.65 s later than forecast at commitment. During those delays the mark rotated 90° and 78°. First-touch errors were 91.68° and 94.26°. The final pre-impact mark forecasts were off by 0.96° and 16.47°. The third miss was 0.30 s late with 44.46° of error. Improving the arrival estimate during the committed approach is a higher priority than further increasing the visual timeout. One of the fast positive turns was a hit for memory alone.

## Separate fresh-seed check

The separate [four-case live check](Local/rotation-holdout-1/replay/index.html) used a new seed per spin direction with frozen parameters. H scored 0/4, R 1/4, W 0/4 and B 3/4. B touched all four, with a median impact error of 22.97°. Control p95 was 78.06, 86.87, 83.45 and 85.90 ms respectively. B exceeded 80 ms on 11.13% of decisions. The initial study kept the default unchanged. The subsequent promotion and performance check are described above.

**Two fresh hits followed a verified hold and return. None repeated the strict same-return anticipation sequence.** On 1165209668 the mark turned toward the fish at 7.00 s, commitment came at 7.30 s and the first new fix came at 7.50 s. On 1165210692 the fish held through one return, then committed ahead of a later revolution. On 1165210756 it hit without a qualifying hold. The sole miss, 1165210628, was 0.70 s late at 52.20° from the mark. Both the ability to stop and the ability to predict a return are visible. Their coordination still varies.

## Implementation and diagnostics

* **Replay.** [Offline timelines](python/rotation_view.py) reconstruct camera exposure, command, estimated actuator delay and the following 50 ms step by worker acknowledgment. The original [rotation](Local/rotation-before/spin/index.html), [pulse](Local/rotation-before/pulse/index.html), [open-water](Local/rotation-before/open/index.html) and [reef](Local/rotation-before/reef/index.html) panels have a shortcut to the last four seconds before contact or closest approach. Original stereo frames exist for rotation and dedicated pulse recordings. Other blocks have telemetry only. In those final windows the old H rotation traces labeled 161 frames as waiting but only 12 requested a stop. That distinction motivated independent motion checks.
* **Memory.** [Binocular tracking](python/rotation_memory.py) compares intensity across a projected circular cap in each calibrated eye. It rejects inconsistent or weak pairs and estimates a plane, signed angular rate and phase from timestamped inertial-frame normals. It retains plausible whole-turn alternatives across gaps, grows uncertainty, supports a stationary mark and resets after repeated surprises. Search can refit the rim near the last estimated sphere center. This assumes an equatorial circular mark with known angular size on a stationary sphere. It does not read spin speed, axis, phase, seed, true position or collision labels.
* **Contact.** [The planner](python/rotating_contact.py) scores first hull crossings over a horizon of at most nine seconds. It compares immediate power, reduced speed, braking, waiting, gliding and reversing with center, lateral and vertical entries. It uses adaptive speed, lag, current, turn-in, stopping travel and approximate drift. It rechecks windows every three ticks until commitment, retains competitive launches, then steers toward updated entry points. Low confidence can trigger a hold, with time and stopping-distance overrides. The score is a heuristic. The short-range navigation controller retains obstacle and escape penalties. The long forecast approximates the trajectory and does not simulate every subsequent control decision.
* **Control time.** The 95th percentiles for observation processing including guidance, route planning, and command preparation were 57.50 / 14.93 / 2.20 ms for H, 63.10 / 15.49 / 2.17 for R, 60.73 / 16.64 / 2.58 for W and 66.87 / 15.93 / 2.41 for B. Stage percentiles do not add. Total time covers observation receipt to command preparation through first touch or timeout. Rendering, waiting for Unreal and offline scoring are excluded.
* **Regression scope.** The experiment uses the frozen hybrid world and selector, full acquisition, adaptive propulsion, learned motor dynamics, course holding and gliding in every arm. The ordinary moving path is unchanged. Motor reconstruction and physical rescoring on archived open and reef traces reproduced 14/16 hybrid moving catches without obstacle impacts. This check used recorded actions. The rotating panels ran live in open water, so zero obstacle hits there provide no evidence of better coral avoidance. The next phases of the [plan](TIMED_INTERCEPTION_PLAN.md) cover live pulse control and selective training. No weights were trained or promoted here.

## Forecast through masked arcs

[Replay](python/rotation_replay.py) withheld future fixes from each pre-contact prefix and scored the predicted mark direction against the later worker label. An isolated mark loss keeps the center valid at the start. The original estimator expires after at most 2.5 s and can lose center guidance sooner. The fixed extension permits up to five seconds of mark age. The table compares paired prefixes for which both the extension and memory produced an estimate. Longer horizons can extend beyond contact because the target continues spinning on its fixed schedule. These overlapping forecasts are correlated.

| Gap | Historical hybrid samples | Fixed extension → memory, median error | Other recordings, samples | Fixed extension → memory, median error |
|---|---:|---:|---:|---:|
| 0.25 s | 520 | 66.42° → 5.35° | 573 | 85.20° → 3.23° |
| 1.00 s | 488 | 77.35° → 8.06° | 535 | 82.30° → 4.39° |
| 2.50 s | 412 | 75.31° → 13.38° | 535 | 101.93° → 7.20° |
| 3.50 s | 309 | 68.56° → 16.58° | 534 | 108.14° → 9.22° |
| 5.00 s | 70 | 108.56° → 17.83° | 120 | 127.27° → 12.19° |

Across the historical H frames, 97 of 127 old stereo fixes and 246 of 246 new fixes were within the cap. After 24 geometric returns to the near hemisphere, the original estimator obtained a correct fix on 4 passes and memory on 7. Median recovery among those successes was 0.425 s and 0.25 s respectively. A geometric return can occur outside the view. In the second archive the counts were 7/12 and 9/12, with medians of 0.50 s and 0.25 s. The memory's uncertainty needs calibration. At 3.5 s, 136 of 599 nominally confident forecasts on H and 118 of 517 on V were outside the cap even with angular spread at or below 0.22 rad. Those totals include forecasts without a corresponding extended-baseline prediction.

The historical hybrid images helped tune the tracker. The second archive is the earlier V fish from `boundary-spin-2`, with different recordings and boundary choices. It had been used in earlier hybrid calibration. Its role here is to stress-test tracking on recorded paths. The independent live check above provides the fresh swimming evidence.

## Reproduce locally

Run from `D:\Colony` with the existing Unreal worker and saved parent checkpoints. Use new output directories on a rerun. The commands identify this run's local artifacts. Checkpoints, worker logs, HTML with embedded stereo recordings and per-frame reports stay out of Git.

~~~powershell
.venv\Scripts\python.exe python/rotation_replay.py Local/hybrid-spin-1 Local/rotation-replay.json
.venv\Scripts\python.exe python/rotation_replay.py Local/boundary-spin-2 Local/rotation-holdout.json --arm V
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/rotation-study-1 --network python/runs/joint-1/latest.pt --first 9920731 --physical --contact-network python/runs/physical-1/latest.pt --repeats 2 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt --boundary python/runs/boundary-2/latest.pt --rotating --rotation-seconds 16.75 --boundary-world python/runs/school-1798554763054310800/latest.pt --hybrid-world python/runs/school-1798556952534389800/latest.pt --rotation-study
.venv\Scripts\python.exe python/rotation_report.py Local/rotation-study-1 --reference Local/hybrid-spin-1
.venv\Scripts\python.exe python/audit_propulsion.py Local/rotation-study-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/rotation-study-1 Local/rotation-study-1/replay --reference Local/hybrid-spin-1
.\rotate.cmd Local\rotation-holdout-1 --first 10734203 --repeats 1 --rotation-study
.venv\Scripts\python.exe python/audit_propulsion.py Local/rotation-holdout-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/rotation-holdout-1 Local/rotation-holdout-1/replay
foreach ($name in 'spin','pulse','open','reef') {
    .venv\Scripts\python.exe python/rotation_view.py "Local/hybrid-$name-1" "Local/rotation-before/$name"
}
.\watch-propulsion.cmd Local\rotation-study-1 --replay
$env:COLONY_EYE_TEST='Local/optics2'
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~

All 386 tests passed. Verification covers the four-way schedule, paired worker paths and first-touch geometry, independent sensor-to-actuator replay on both panels, the two-eye viewer and the offline timelines. The [rotation tests](python/test_rotation_study.py) include sparse observations, a direction reversal, a stationary mark, deceptive stereo evidence, forecast expiry, recomputing delayed arrival, early crossing with a growing surface and evidence requirements for a wait.
