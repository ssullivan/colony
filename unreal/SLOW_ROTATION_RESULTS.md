# Slow rotation experiments

**Experimental only.** Reachable windows raised moving hits from 13/24 to 15/24, with two additional timeouts. No ordinary launch or checkpoint was changed. [Interception time and model comparisons](INTERCEPTION_MODELS.md) cover the separate extended horizon.

The [plan](SLOW_ROTATION_PLAN.md) uses the opt-in `adaptive` controller as the comparator. None of the experiments changes the default launcher or trains on historical swims. The deadline remains 16.75 seconds. All hit counts include off-mark first contacts and timeouts in the denominator.

## Where the opportunity was lost

[One row for each historical approach](Local/slow-history-3/opportunities.csv) and [per-tick window estimates](Local/slow-history-3/windows.csv) reconcile the 12 hits, nine off-mark touches and three timeouts. Five misses already looked 0.12–0.38 s late at first sighting under the projected approach normal. One had an unreachable final normal. Three remain unresolved. All three timeouts passed the target and receded.

The [offline audit](python/autonomous/slow_audit.py) also projects 25 constant speed requests along the measured heading against the recorded moving sphere, stopping at the end of available observations. Two of the five apparently late approaches had at least one possible painted contact on that alternative geometry. The sweep uses 50 ms samples and a simplified motor model. It cannot establish a counterfactual live hit. No simulator labels enter control.

[One-second probes](Local/slow-approach-1/probes.csv) stayed inside the broad modeled travel envelope on all eight acceleration and eight braking runs. The acceleration point forecast overshot measured forward travel by 24 cm on average, versus 2.2 cm during braking. Treat the earliest arrival estimate as optimistic.

## Development

[Acquisition](Local/slow-approach-1/pairs.csv) and [control](Local/slow-control-1/pairs.csv) runs use the same eight new families with one balanced moving axis per family. Results are paired within a run. Positive time savings use only approaches where both controllers hit, measured at the physical contact substep. A change can save time on that subset and still lose hits.

| Experiment | Hits / 8 | Hits in common | Mean seconds saved on common hits |
|---|---:|---:|---:|
| Frozen adaptive | 6 | 6 | 0 |
| No acquisition slowdown | 5 | 4 | .279 |
| Higher approach speed before acquisition | 6 | 5 | .333 |
| Reachable contact windows | 7 | 5 | .197 |
| Approach plus windows | 6 | 4 | .604 |
| Slow down after losing the outline | 6 | 6 | .011 |
| Steer toward the propagated center | 6 | 6 | .003 |

[Window selection](python/autonomous/slow_control.py) intersects the projected travel interval with each uncertainty-adjusted painted window through the deadline. It keeps a prior feasible choice and scores alternative arrival times when there is no overlap. Two misses became hits and one hit became a miss. One new hit came at 16.65 seconds after three large changes of the selected arrival time. The paired gain of 12.5 points had a 95% family bootstrap interval of −25 to +50 points.

[Center tracking](python/autonomous/slow_pursuit.py) estimates relative range, range rate, closest approach and lateral miss. Its two recovery arms separately test slowing and steering during a short gap. Position uncertainty grows while the outline is absent. A sufficiently inconsistent returning observation resets the track.

## Swimming against the rotation

For a paint direction advancing at angular speed ω, meeting it at an angle a before the front can save a/ω seconds. Reaching that point also costs R sin(a) of transverse travel and R (1 − cos(a)) of additional forward travel relative to a centered hit. The [counter-rotation arms](python/autonomous/slow_control.py) use the measured signed arc, an uncertainty threshold and the remaining deadline to decide whether to try. [Pursuit](python/autonomous/pursuit.py) shifts its aim against the measured direction, keeping the original center estimate available to the timing module. This is an oblique approach to the near hemisphere. It does not attempt a full orbit around the target.

- [Wide approach](Local/slow-counter-1/pairs.csv). The planner engaged on four swims and initially requested about 54°. One successful shortcut saved 1.4 s. Two former hits became misses and the total fell from 6/8 to 4/8.
- [Shallow approach](Local/slow-shallow-1/pairs.csv). With a maximum angle of 21°, all six previous hits were preserved. The three activated approaches saved .267, .167 and .083 s. No additional hits. This was developed after seeing the wide results, so the comparison needs fresh cases.

## Hidden rate changes

[Four 32-second traces](Local/slow-watch-1/mask.csv) compare the same measured sightings, masked for 1, 3, 6, 8, 10 and 12 s after 16 detections. Each starts at 12.5 seconds per turn. The changed traces switch at 5 s. The [drift experiment](python/autonomous/slow_memory.py) maintains stable and faster/slower phase hypotheses and discounts conflicting returning observations. The table shows 12-second alignment error, lower is better.

| Final period | Adaptive | Drift |
|---|---:|---:|
| 12.5 s, stable | .193 | .383 |
| 6 s | .624 | .458 |
| 15 s | .071 | .329 |
| 10 s | .312 | .434 |

The nominal 95% angular interval averaged 42° for adaptive and 177° for drift. Higher coverage at that cost and worse error on three of four traces do not justify replacing the existing memory. The simulator changes rate in steps. [Separate synthetic ramps](Local/slow-watch-1/ramp.csv) integrate a four-second linear change of angular rate and add seeded observation noise. At 12 seconds of masking drift again helped only the largest speedup. These are filter tests, with no live hits inferred.

## Fresh slow confirmation

The [confirmation scores](Local/slow-confirm-1/scores.json) cover eight fresh families at 10.5–12 seconds per turn. Each family crosses all four paths. Candidate selection stopped after development. The two experimental arms remain separate.

| Approach | Adaptive | Windows | Shallow counter-rotation |
|---|---:|---:|---:|
| Fixed | 5/8 | 6/8 | 4/8 |
| Horizontal | 5/8 | 5/8 | 4/8 |
| Vertical | 4/8 | 5/8 | 5/8 |
| Diagonal | 4/8 | 5/8 | 5/8 |
| All moving | 13/24 | 15/24 | 14/24 |
| Moving late misses | 6 | 3 | 5 |
| Moving timeouts | 2 | 4 | 3 |

Using 10,000 paired family bootstrap draws, the moving gain was 8.3 points [0, 20.8] for windows and 4.2 points [0, 12.5] for shallow counter-rotation. Both are below the ten-point target. The window arm preserved all 18 adaptive hits across fixed and moving cases. Two additional diagonal swims timed out. One was a receding pass after 2.85 s without an outline. In the other, the outline was absent for 5 s and the fish was still near the sphere at the deadline.

The [shallow comparison](Local/slow-confirm-1/pairs.csv) engaged in 13/24 moving cases. In six of those, both controllers hit. Shallow was faster in all six by 0.13–0.97 s, averaging 0.50 s. Among the other activated cases it gained two hits and lost one. All three changed hits came from one family. A diagonal miss also became a timeout. On fixed paths shallow lost one hit. Across fixed and moving cases combined, it scored 18/32, matching adaptive. The speed advantage is conditional on a successful approach.

## Stress, masks and regressions

- [13–15 seconds per turn](Local/slow-stress-1/scores.json). Adaptive hit 4/8 with one timeout. Windows hit 5/8 with two timeouts. Shallow hit 5/8 with none.
- [Early-view paint masking](Local/slow-early-1/scores.json). All eight cases per assignment triggered. At 8 seconds both adaptive and windows scored 7/8 with all masks completed. At 12 seconds both scored 5/8. Only three adaptive swims and one windows swim lasted through the full 12-second mask. Drift scored 0/8 in each condition. Keep it out of the selected controller.
- [Fast regression](Local/slow-fast-1/scores.json). Both controllers scored 4/8 at 1.7–1.9 seconds. [Boundary regression](Local/slow-boundary-1/scores.json) scored 4/8 for adaptive and 6/8 for windows at 9.5–10.4 seconds.
- [Regression panel](Local/slow-reg-1/scores.json). Adaptive hit 25/32 with two timeouts. Windows hit 26/32 with no timeouts. Both passed command replay. The gain was one hit across 32 paired cases.

The [forensic breakdown](Local/slow-confirm-1/windows_forensics.csv) separates three receding passes, one deadline with no large separation, three stale paint misses and two narrow misses. The last two arrived within 5 ms of the forecast made three decisions earlier, yet the predicted paint-to-contact angles already lay outside the scoring cap. One stale miss had a contact normal outside the swept paint band. Correcting only arrival time cannot resolve these cases.

## Reproduction

Use PowerShell from the repository's `python` directory with the local Unreal worker and existing checkpoints. The [locked manifest](Local/slow-1.json) predates development. The [split builder](python/autonomous/outer_split.py) supports `--slow` for a fresh schedule. The original used seed 718211 and eight families per band. New schedules exclude already recorded families and have a different digest.

```powershell
$py = '..\.venv\Scripts\python.exe'
$m = '../Local/slow-1.json'
$sha = '9f2309b117f0b37f620aaed9bf597f5b6d285264e6706e4e96c37ddc109772cf'
& $py -m autonomous.slow_audit ../Local/outer-confirm-1 ../Local/new-history
& $py -m autonomous.outer_watch $m $sha ../Local/new-watch --slow-suite
& $py -m autonomous.outer_masks ../Local/new-watch --drift
& $py -m autonomous.slow_ramp ../Local/new-watch/ramp.csv
& $py -m autonomous.outer_trial $m $sha ../Local/new-approach-1 --panel dev --paths balanced --group slow --arms adaptive surge brake no_wait approach
& $py -m autonomous.outer_trial $m $sha ../Local/new-control-1 --panel dev --paths balanced --group slow --arms adaptive windows coordinated recover redirect
& $py -m autonomous.outer_trial $m $sha ../Local/new-counter-1 --panel dev --paths balanced --group slow --arms adaptive counter
& $py -m autonomous.outer_trial $m $sha ../Local/new-shallow-1 --panel dev --paths balanced --group slow --arms adaptive shallow
& $py -m autonomous.outer_trial $m $sha ../Local/new-confirm-1 --panel confirm --group slow --paths all --arms adaptive windows shallow
& $py -m autonomous.outer_trial $m $sha ../Local/new-stress-1 --panel stress --group slow --paths balanced --arms adaptive windows shallow
& $py -m autonomous.outer_trial $m $sha ../Local/new-early-1 --panel early --paths balanced --masks 8 12 --arms adaptive windows drift
& $py -m autonomous.outer_trial $m $sha ../Local/new-fast-1 --panel confirm --group fast --paths balanced --arms adaptive windows
& $py -m autonomous.outer_trial $m $sha ../Local/new-boundary-1 --panel boundary --paths balanced --arms adaptive windows
& $py -m autonomous.outer_trial $m $sha ../Local/new-reg-1 --panel regression --paths balanced --arms adaptive windows
& $py -m autonomous.outer_trial $m $sha ../Local/new-outline-1 --panel early --paths balanced --masks 3 --channel outline --arms adaptive windows
& $py -m autonomous.outer_trial $m $sha ../Local/new-image-1 --panel early --paths balanced --masks 3 --channel image --arms adaptive windows
& $py -m autonomous.outer_trial $m $sha ../Local/new-secondary-1 --panel confirm --group slow --paths balanced --arms reference adaptive
$runs = '../Local/new-approach-1','../Local/new-control-1','../Local/new-counter-1','../Local/new-shallow-1','../Local/new-confirm-1','../Local/new-stress-1','../Local/new-early-1','../Local/new-fast-1','../Local/new-boundary-1','../Local/new-reg-1','../Local/new-outline-1','../Local/new-image-1','../Local/new-secondary-1'
foreach ($run in $runs) {
    & $py -m autonomous.outer_report $run $m --check --jobs 2
    if ($LASTEXITCODE -ne 0) { throw "Replay failed for $run" }
    & $py -m autonomous.slow_pairs $run
}
& $py -m autonomous.slow_probes ../Local/new-approach-1
$review = $runs[1,4,5,6,7,8,9,10,11]
& $py -m autonomous.slow_review windows @review
```

Every trial creates a fresh output directory. For repeat runs choose new directory names. The ordinary launcher is unaffected. Use `--arms adaptive windows` to isolate timing or `--arms adaptive shallow` to isolate shallow counter-rotation. Use only `adaptive` to return to the unchanged comparator.
