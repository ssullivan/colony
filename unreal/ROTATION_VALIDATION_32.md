# Unseen rotation speeds across 32 fresh scenario families

The [follow-up plan](ROTATION_EXTRAPOLATION_PLAN.md) separates fast contact timing, long-gap memory and first acquisition.

**The combined controller hit 41 of 96 moving marks, up from 20 of 96. The improvement came from new rotation speeds inside the training range.** On moving targets beyond the range, the combined controller scored 10/48 against 11/48. Keep the current default. These runs tested the frozen models from the [earlier pilot](ROTATION_GENERALIZATION_RESULTS.md).

[Review the 128 matched approaches](Local/general-validation-32/review.html) · [Summary by period and path](Local/general-validation-32/summary.csv) · [Per-swim results](Local/general-validation-32/general.json)

## Where the gain came from

The interval column gives a paired 95% bootstrap interval for the change in hit rate in percentage points. Each resample keeps all paths from a scenario family together. The paths share a starting pose, water and phase.

| Rotation periods | Target | Previous | Combined | Change | 95% interval |
|---|---|---:|---:|---:|---:|
| Inside 2–10 s | Fixed | 2/16 | 12/16 | +62.5 | +37.5 to +87.5 |
| Inside 2–10 s | Moving | 9/48 | 31/48 | +45.8 | +22.9 to +68.8 |
| Outside 2–10 s | Fixed | 5/16 | 4/16 | −6.3 | −31.3 to +18.8 |
| Outside 2–10 s | Moving | 11/48 | 10/48 | −2.1 | −25.0 to +18.8 |
| All | Fixed | 7/32 | 16/32 | +28.1 | +6.3 to +50.0 |
| All | Moving | 20/96 | 41/96 | +21.9 | +3.1 to +39.6 |
| All | All | 27/128 | 57/128 | +23.4 | +5.5 to +41.4 |

Of 128 paired cases, the combined controller gained 44 hits and lost 14. The two controllers had the same hit outcome in the other 70. The prior 13/16 pilot used four independent families. Its hit rate was substantially higher than this larger estimate of 44.5%. The panels differ in speeds and motion, so this comparison does not measure a change in the weights.

## Moving targets

| Path | Previous | Combined | Gained | Lost | Timeouts, previous → combined |
|---|---:|---:|---:|---:|---:|
| Horizontal | 7/32 | 11/32 | 8 | 4 | 2 → 1 |
| Vertical | 5/32 | 14/32 | 12 | 3 | 0 → 1 |
| Diagonal | 8/32 | 16/32 | 12 | 4 | 1 → 3 |

The horizontal result is uncertain. Its interval runs from −9.4 to +34.4 points. Treat individual axes and periods as exploratory. There are only eight families in each of the following four bands.

| Seconds per revolution | Previous moving hits | Combined moving hits | Combined timeouts |
|---|---:|---:|---:|
| 1.8–1.9 | 7/24 | 5/24 | 2 |
| 3.5–3.8 | 5/24 | 15/24 | 0 |
| 7.7–8.1 | 4/24 | 16/24 | 1 |
| 10.8–11.9 | 4/24 | 5/24 | 2 |

The [contact diagnostics](Local/general-validation-32/contact.csv) suggest two different problems. On fast moving targets, the new fish had usable paint sightings in all 24 swims. Median contact error was 35.3° among those reaching the target, outside the 25.71° mark. On the slowest moving targets, five swims had no usable paint measurement. Among swims with a measurement, the median gap from the final sighting to the end was 8.4 seconds. The signed memory expires after eight seconds. Longer memory alone cannot help a swim that never acquired the mark. The [last three seconds of each approach](Local/general-validation-32/approach.csv) are available for diagnosis.

## Decision and limits

The new controller passed the proposed minimum gain of ten percentage points with a positive lower bound for fixed and moving targets inside the training range. Neither outside-range comparison passed. The intervals there include both benefit and harm. Familiar-speed regression was outside this evaluation. No controller or checkpoint was promoted.

Control latency at the 95th percentile was 31.2 ms for combined and 30.5 ms for previous, below the 50 ms target. The combined controller exceeded 50 ms on 69 decisions and reached 300.7 ms at worst. The previous controller exceeded 50 ms on nine decisions. Neither used an emergency override.

## Design and reproducibility

All 256 swims completed. Replay reproduced 46,081 decisions from the original camera frames and body readings, including timing curves, pursuit forecasts and executed commands. The [validation script](Local/validate32.py) used four disjoint replay batches and verified complete coverage against the original recordings. The timing figures above come from live control.

The [locked manifest](Local/g-validation-32.json) contains 18 periods. It excludes all four pilot periods and uses 32 new families with eight per band. Each family supplies one fixed, horizontal, vertical and diagonal case. The two controllers alternate order within the schedule. Translation varies independently of spin. Each swim begins with empty memory. A hit requires the first physical touch within 25.71° of the mark by 16.75 seconds. Timeouts count as misses. No training or checkpoint changes occurred. The speed exclusions apply to the new training stage. The full exposure history of inherited components is unknown.

The [worker and source fingerprints](Local/general-validation-32/experiment.json) and [controller hashes](Local/general-validation-32/design.json) identify the run. The Unreal worker and both controller checkpoints match the earlier pilot. The scorer checks target paths, rotation, continuity of exposures and physical contact. The bootstrap uses 10,000 draws. Results are specific to this balanced mix of four bands.

To repeat on the same cases, run these commands from the repository root with a fresh output folder and one isolated worker.

~~~powershell
Push-Location python
$py = '..\.venv\Scripts\python.exe'
$digest = 'de67813bd0735b141ef326c8505ba1b97a5700f3b7961ea4f935f79c61067465'
$out = '../Local/general-validation-repeat'
& $py -m autonomous.general_trial ../Local/g-validation-32.json $digest ../Local/general-1 $out --arms baseline combined
& $py -m autonomous.general_report $out ../Local/general-1 --check
& $py -m autonomous.approach_view $out
Pop-Location
~~~
