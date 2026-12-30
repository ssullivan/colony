# Using motion memory during stereo losses

On 28 fresh matched paths in open water the fish made 15 physical contacts with gap-only memory versus 12 with the existing contact planner (D). The same ten cases succeeded in both arms. Memory gained cases 3, 13, 18, 24 and 27 and lost cases 11 and 22. Seven discordant pairs are too few to establish a reliable advantage.

| Cases | Contact planner | Gap-only memory |
|---|---:|---:|
| Balanced set | 11/20 | 13/20 |
| Looping spheres | 1/6 | 3/6 |
| Accelerating targets | 0/8 | 1/8 |
| All loops | 3/8 | 5/8 |
| Decelerating | 2/4 | 3/4 |
| Wandering | 3/4 | 2/4 |
| Zigzag | 4/4 | 4/4 |
| All spheres | 6/16 | 8/16 |
| All toruses | 6/12 | 7/12 |

Rows overlap. Two replicates of five paths and two shapes plus four more looping spheres and four more accelerating cases. Both arms ran 215 steps per case, alternating order across pairs. Unreal target positions matched within 1 mm. The only accelerating success was a sphere on tick 206. No coral avoidance claims follow from open-water tests.

## Method

Fine-tuned the [prior GRU](TRACK_MEMORY_RESULTS.md) for 25 epochs with a fresh AdamW optimizer at 0.0005. Supervised loss covered missing frames only. Visible measurements still update state. Added all 84 swims from the previous test to the earlier archive, grouping by seed (156 fitting and 48 validation swims). Selected epoch 9 with validation gap error 25.8 cm versus 49.4 cm holding the last stereo fix. Only the memory weights changed. The comparison tests the combined effect of the gate and the new checkpoint.

An accepted stereo position shuts off memory steering and gaze assistance immediately. A missing fix can also mean a stereo match failed while the target was partly visible. Assistance requires six prior fixes and expires after 1.2 s. The checkpoint retains this gate on reload. The older experiment remains reproducible. No OpenCV or simulator coordinates enter the live predictor.

The gate passed on 3,903 measured frames across 6,020 total frames, including 409 immediate returns after a gap. Through first touch or timeout there were 884 blended forecasts and 104 plans using tracks older than 450 ms. For interruptions of at least five frames with a full 24-frame recovery window, stereo returned in 32/44 versus 44/55 for D. Different swims yield different gaps, so this does not show improved reacquisition.

| Wall-clock control | D | Gap-only |
|---|---:|---:|
| p95 | 69.56 ms | 69.81 ms |
| Above 80 ms | 87/5769 | 99/5705 |

On identical D recordings, mean position error over 447 missing frames (5 to 24 ticks after a fix) fell from 65.1 cm holding the last observation to 41.8 cm with memory. For looping spheres it fell from 49.6 to 24.5 cm and for accelerating targets from 85.1 to 43.3 cm. Better estimates still left seven accelerating misses.

## Reproduce

Use the earlier recordings and checkpoints from D:\Colony. Use fresh output paths for another run. The trial directory contains cases.csv, summary.json and gap_errors.json.

```powershell
.venv\Scripts\python -u python/train_track_memory.py python/runs/gap-memory-1/latest.pt Local/cross-1 Local/touch-swims-1 Local/memory-test-1 --resume python/runs/motion-memory-1/latest.pt --epochs 25
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/gap-test-1 --network python/runs/joint-1/latest.pt --first 6383 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only
.venv\Scripts\python python/report_track_memory.py Local/gap-test-1
.venv\Scripts\python python/audit_track_memory.py Local/gap-test-1 python/runs/gap-memory-1/latest.pt Local/touch-swims-1
```
