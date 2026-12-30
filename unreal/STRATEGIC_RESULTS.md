# Nine-second crossing experiment

The timing controller reached 13/36 and the strategic controller reached 16/36 in 72 open-water swims. Six cases changed to hits and three to misses. On ten shared contacts the median strategic arrival was 350 ms later. Keep the experiment opt-in. This is a small comparison of combined changes, with no evidence isolating the effect of waiting.

| Physical touches | Timing | Strategic |
|---|---:|---:|
| Ordinary looping spheres | 9/12 | 9/12 |
| 1.6x looping spheres | 4/12 | 5/12 |
| 1.6x accelerating spheres | 0/6 | 2/6 |
| 1.6x accelerating toruses | 0/6 | 0/6 |
| All faster cases | 4/24 | 7/24 |
| All looping spheres | 13/24 | 14/24 |
| Control p95 | 56.42 ms | 58.97 ms |
| Over 80 ms | 8/7435 | 8/7488 |

Both controllers used the timing checkpoint, motor prediction, gap-only memory, parallel speed computation and equal priority. Each pair used identical target paths verified within 1 mm. The extra Unreal mode scales phase progression. Ordinary and faster loops share initial phase, direction and radius. The first observation is one step after reset, so the audit removes the measured first angular step before comparing starting phases. Average observed loop speeds were 0.82 and 1.30 m/s. The faster accelerating paths averaged 0.34 m/s initially and 2.29 m/s at the end. No reef avoidance claims follow.

## Model and limits

The new network estimates travel time from displacement, bearing features, measured velocity and thrust. The fit added 12 new timing swims to the earlier timing recordings. Of the 106,517 fitting segments and 30,982 held-out segments many overlap. Whole swims were split, keeping matched speed variants together. Mean absolute time error was 216 ms versus 223 ms with a fitted constant speed. The travel times describe recorded behavior, not minimum feasible times. Existing neural networks stayed frozen.

Every 250 simulated ms a transverse circular fit compares constant and changing angular velocities from up to six seconds of accepted stereo estimates. It predicts 36 points out to nine seconds and only considers deadlines within the remaining trial. Measured position labels are for training and scoring only. A poor fit falls back to normal interception. The existing 2.5 s planner and 50 ms control updates remain. A bounded preference applies to short paths before clearance checks. A scheduled wait or glide lasts 0.2, 0.4 or 0.8 s with a fixed launch deadline. The planner can cancel a stale forecast. Cutting across means steering toward the future crossing. It does not guarantee the realized swim traverses the orbit's interior. The model assumes transverse loops and does not cover arbitrary 3D paths.

Across 917 searches the mean target center error reached 37 cm at one second (890 forecasts), 63 cm at 2.5 s (756), 84 cm at four seconds (561), 116 cm at six seconds (279) and 111 cm at nine seconds (only eight). These are absolute errors in the fish's estimated navigation frame after translating the origin, measured through first touch or timeout. Late plans cannot be scored beyond the recording.

## Waiting and gliding

The strategy requested 87 glide sequences and seven brake-and-wait sequences. The motor layer followed 647/866 glide ticks and 47/79 wait ticks. Forty-two glide sequences and one wait had at least one corresponding executed command, an active launch at the deadline and positive thrust within four ticks. The wait in case 7 moved about 10 cm during the 0.2 s delay and missed. In case 22 the fish moved only 8 cm over the scheduled interval and eventually caught the faster sphere, but the launch was no longer active at the deadline. No causal credit is assigned. No full-loop waiting behavior was established.

## Reproduction

From D:\Colony with the prior archives, compiled control kernels and checkpoints. Use new paths for collection, training and evaluation.

```powershell
.\build-school.ps1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/strategic-training-1 --network python/runs/joint-1/latest.pt --first 18741 --physical --contact-network python/runs/physical-1/latest.pt --repeats 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --collect-crossings
.venv\Scripts\python -u python/strategic.py python/runs/strategic-1/latest.pt Local/replan-test-1 Local/optimized-test-2 Local/selector-test-1 Local/strategic-training-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/strategic-test-1 --network python/runs/joint-1/latest.pt --first 20192 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/strategic-test-1
.venv\Scripts\python python/audit_crossings.py Local/strategic-test-1 python/runs/strategic-1/latest.pt
```

Outputs include cases.csv, summary.json, delays.csv and strategy.json. The Unreal worker compiled and 276 automated tests passed.
