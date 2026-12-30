# Parallel drive prediction and larger open-water comparison

Keep the current controller. The optimized replanning fish met the 80 ms p95 budget, but the [earlier interception gain](REPLANNED_MOTION_RESULTS.md) did not hold. Across 52 fresh paired seeds the candidate gained nine touches and lost ten, sharing 19 with the timing fish. The 40 balanced pairs tied. The extra eight looping spheres and four accelerating cases changed the aggregate.

| Measure | Timing | Optimized replanning |
|---|---:|---:|
| Physical touches | 29/52 | 28/52 |
| Balanced | 22/40 | 22/40 |
| Accelerating | 3/12 | 7/12 |
| Looping spheres | 8/12 | 5/12 |
| All loops | 10/16 | 8/16 |
| Zigzag | 8/8 | 5/8 |
| Decelerating | 5/8 | 4/8 |
| Wandering | 3/8 | 4/8 |
| All spheres | 20/30 | 12/30 |
| All toruses | 9/22 | 16/22 |
| Control p95 | 74.96 ms | 62.41 ms |
| Commands above 80 ms | 237/10,396 | 26/10,473 |

Both arms used the same acceleration predictor, gap-only memory and 215-step limit. Order varied across pairs. The scorer checked target positions within 1 mm and memory gating, and counted controls through first physical contact or timeout. Metrics exclude Unreal exchange time. The 104 swims covered 46 distinct center trajectories at millimeter precision because zigzag repeats two mirrored paths. Subsets overlap. These are open-water results only.

On the timing recordings, correcting the two-second self forecast reduced mean error from 100.1 to 21.5 cm across 7,355 overlapping decisions. Better prediction did not guarantee better contact. The shape split warrants further investigation before deployment.

## Implementation

The candidate evaluates the 50-step and 24-step speed schedules while processing vision from the same frame. A native ATen loop releases the Python interpreter lock and preserves float32 operator order. Missing DLLs use the Python version. Changed motor state or drive schedules trigger synchronous recomputation. Rebuild the DLL after changing PyTorch. Both arms used above-normal scheduling for the Windows controller process only. Desktop CPU load varied, so comparisons with earlier runs cannot isolate implementation cost.

A 215-frame frozen replay of the replanning fish matched all commands, gaze, fins and prediction records with and without the native parallel path. Replay p95 measured 62.24 ms serial and 57.38 ms parallel. The initial Python-only parallel pilot was stopped above budget and excluded from the fresh trial. All 267 tests passed.

## Reproduction

From D:\Colony with the fitted checkpoints and Unreal worker. Use a fresh trial directory when repeating.

```powershell
.\build-drive.cmd
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/optimized-test-2 --network python/runs/joint-1/latest.pt --first 11273 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 8 --repeats 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --replan python/runs/replan-1/latest.pt --parallel-drives --control-priority
.venv\Scripts\python python/report_track_memory.py Local/optimized-test-2
.venv\Scripts\python python/audit_replan.py Local/optimized-test-2 python/runs/replan-1/latest.pt
```

Artifacts include cases.csv, summary.json and self_motion.json under Local/optimized-test-2.
