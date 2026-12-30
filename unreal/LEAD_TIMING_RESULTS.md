# Acceleration-aware interception

The gap-only fish touched 14/28 and the timing fish touched 16/28 on 28 fresh paired open-water trajectories. Four gains, two losses, twelve shared hits. Keep the experiment optional. Six discordant pairs give limited evidence, both arms exceeded the 80 ms p95 budget and one looping sphere was lost.

| Physical contact | Gap-only | Timing |
|---|---:|---:|
| Balanced | 12/20 | 15/20 |
| Accelerating | 0/8 | 3/8 |
| Looping spheres | 4/6 | 3/6 |
| All loops | 6/8 | 5/8 |
| Decelerating | 2/4 | 2/4 |
| Wandering | 2/4 | 2/4 |
| Zigzag | 4/4 | 4/4 |
| Spheres | 8/16 | 8/16 |
| Toruses | 6/12 | 8/12 |
| Control p95 | 82.86 ms | 86.32 ms |
| Decisions over 80 ms | 352/5689 | 458/5621 |

Balanced trials include two of each shape per path. Four extra looping spheres and four extra accelerating targets are included in the full sample. Rows overlap. All three accelerating successes were in the balanced set. Each pair alternated order across cases, with 215 steps per swim. The scorer verifies identical trajectories within 1 mm and zero memory intervention on measured frames. The two arms share gap-only memory, the pilot, learned motor rollout, surface scoring and the existing world model. Physical touches are scored from Unreal events. Open water cannot establish coral safety.

## Is the fish aiming ahead?

Yes. The previous planner already predicted ten future target positions, evaluated 50 possible swims over 2.5 seconds and steered toward a selected future point. The new residual network uses up to two seconds of odometry-compensated position and velocity vectors, half-second changes in velocity, observation age, relative position and relative velocity. The vector directions encode apparent motion heading. The rollout uses fish orientation to transform the forecast into the body frame, then projects pilot motion back into the odometry frame. The planner interpolates closest approach within each 50 ms interval and mildly penalizes narrow timing windows. The ring metric uses radial and axial offsets. The world model still selects each next command and can deviate from that proposal.

Mean target center errors in cm on the baseline fish's sensor history at its own selected meeting times. Holding means using the current estimated position. The residual is replayed at the same timestamp without changing the fish's motion.

| Visible decisions | Hold | Original forecast | Corrected forecast |
|---|---:|---:|---:|
| All 3,479 | 137.9 | 41.0 | 38.7 |
| Accelerating 1,017 | 160.3 | 40.0 | 33.6 |
| Looping spheres 624 | 155.9 | 23.6 | 25.7 |

In the timing fish's own 991 eligible accelerating decisions, mean horizon was 2.25 s, forecast error 32.9 cm and held error 160.6 cm. The final steering goal averaged 42.5 cm from the future center, including intentional ring offsets. The planned fish position differed from the eventual fish position by 1.11 m on average. That includes later replanning, so it does not isolate motor model error. For the lost looping sphere (case 23), the new fish had gone 1.4 s without a fix by closest approach, longer than the 1.2 s memory limit. This observation alone cannot establish cause.

The audit includes visible observations with enough history and at least 250 ms to the chosen encounter, ending by first contact or timeout. Early, unreachable plans can choose the horizon boundary. Frames are correlated. Actual trajectories are only labels for training or scoring.

## Training and reproduction

The original networks were frozen. A new bounded correction head trained for 36 epochs on 20,304 prior decisions, weighting near encounters more heavily. Epoch 18 reduced weighted mean validation error on 7,225 frames from 31.6 to 26.1 cm. Split by case across prior swim archives. The experiment combines corrected forecasts and finer timing, so it does not isolate their individual effects.

Run in D:\Colony with prior archives and checkpoints. Use fresh output paths when rerunning.

```powershell
.venv\Scripts\python -u python/lead_timing.py python/runs/lead-1/latest.pt python/runs/physical-1/latest.pt Local/cross-1 Local/memory-test-1 Local/gap-test-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/lead-test-1 --network python/runs/joint-1/latest.pt --first 8127 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/lead-test-1
.venv\Scripts\python python/audit_lead.py Local/lead-test-1 python/runs/lead-1/latest.pt python/runs/physical-1/latest.pt
```

See cases.csv, summary.json and lead.json in the trial directory. All 261 tests passed.
