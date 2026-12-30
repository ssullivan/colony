# Predicting the fish's motion through later course changes

On 28 new matched paths the new fish touched 18 targets and the [timing controller](LEAD_TIMING_RESULTS.md) touched 13. Seven gains and two losses, with 11 shared catches. For those 11 the median contact was 150 ms earlier. Keep the new model optional. Nine discordant pairs give limited evidence, and p95 control time exceeded 80 ms.

| First physical contact | Timing | Replanning |
|---|---:|---:|
| Balanced | 12/20 | 14/20 |
| Accelerating | 3/8 | 5/8 |
| Looping spheres | 1/6 | 4/6 |
| All loops | 1/8 | 5/8 |
| Decelerating | 2/4 | 2/4 |
| Wandering | 3/4 | 3/4 |
| Zigzag | 4/4 | 3/4 |
| Spheres | 6/16 | 7/16 |
| Toruses | 7/12 | 11/12 |
| p95 control time | 84.44 ms | 89.10 ms |
| Above 80 ms | 446/5673 | 542/5515 |

Two replicates per shape and path, then four additional looping spheres and four accelerating cases. Rows overlap. Each of the 56 swims ran 215 steps with order varied across pairs. The scorer checked agreement of Unreal target positions within 1 mm and verified gap-only memory in both arms. This open-water test does not measure coral avoidance.

## Where the error came from

Mean fish position error in cm, comparing the original proposed path to the learned correction on identical decisions in the timing controller's recordings. The last column is a separate offline check on 4,215 overlapping full-length windows across both arms. It supplies the motor predictor with the commands actually executed, including later course changes. These future commands are never inputs to live prediction.

| Horizon | Original proposal | With correction | Motor model given executed requests |
|---|---:|---:|---:|
| 0.5 s | 11.4 | 3.7 | 0.7 |
| 1 s | 36.4 | 8.8 | 1.2 |
| 2 s | 102.0 | 21.2 | 2.4 |
| 2.5 s | 137.4 | 27.8 | 3.2 |

At the timing controller's chosen meeting times, error fell from 113.6 cm to 23.4 cm in replay (4,306 forecasts, mean 2.21 s ahead). On the new fish's own decisions the uncorrected and corrected errors were 134.7 and 31.3 cm (3,789 forecasts, mean 2.43 s). The scorer verified live corrections against offline reconstruction. Only horizons ending by first touch or timeout count. The large difference from known-command replay is consistent with the original hypothetical maneuvers diverging from eventual control. The error also includes sensing and state-estimation effects.

## Model and training

The existing motor GRU, acceleration forecaster, gap-only memory and low-level pilot remain frozen. A 95-input network with hidden layers of 96 and 64 predicts offsets at ten quarter-second intervals from body displacements and prior goals over the last second, target velocity, track age and confidence, the current target forecast and a proposed fish path. It learns from eventual displacement after normal replanning. Neither future commands nor target truth enter its inputs. Each decision evaluates all 50 paths in one batch, applies 80% of the bounded offset interpolated from zero and rescores timed contact. This blend is a design choice to preserve differences between proposals. Only selected paths have outcome labels, so generalization to alternative actions is uncertain.

Trained for 40 epochs on 21,317 decisions from earlier trials, with 7,270 validation decisions grouped by seed. Epoch 15 reduced mean validation error across eligible horizons from 60.4 to 13.4 cm. The test used previously unseen seeds. The new fish often selects times near the end of the 2.5-second horizon, particularly on looping spheres (mean 2.48 s). Evaluate reachability and latency before promotion.

## Reproduction

Run in D:\Colony with prior swim archives, checkpoints and Unreal worker. Choose fresh output paths for another run.

```powershell
.venv\Scripts\python -u python/replanned_motion.py python/runs/replan-1/latest.pt Local/memory-test-1 Local/gap-test-1 Local/lead-test-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/replan-test-1 --network python/runs/joint-1/latest.pt --first 9241 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --replan python/runs/replan-1/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/replan-test-1
.venv\Scripts\python python/audit_replan.py Local/replan-test-1 python/runs/replan-1/latest.pt
.venv\Scripts\python python/audit_dynamics.py Local/replan-test-1 python/runs/school-1798485901454086700/latest.pt python/runs/motor-dynamics-1/latest.pt
```

The trial directory holds cases.csv, summary.json, self_motion.json and fixed_commands.json. All 264 automated tests passed.
