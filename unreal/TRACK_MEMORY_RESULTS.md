# Stereo motion memory and physical interception

The original controller uses the step 170536 checkpoint. D adds the contact planner with the learned motor rollout from the [previous comparison](MOTOR_DYNAMICS_RESULTS.md). The memory controller adds a separate target GRU and gaze adjustment to D. All three use adaptive control and can glide. The live test used 28 new seeds, rotating the order of the three controllers. The scorer checks target paths agree within 1 mm. A hit requires a physical touch during 215 control steps.

| First touches | Original | D | D with memory |
|---|---:|---:|---:|
| Balanced | 10/20 | 16/20 | 14/20 |
| All | 10/28 | 17/28 | 16/28 |
| Looping spheres | 0/6 | 2/6 | 2/6 |
| Accelerating | 0/8 | 2/8 | 2/8 |
| Wandering | 3/4 | 4/4 | 3/4 |
| Looping | 0/8 | 3/8 | 3/8 |
| Decelerating | 3/4 | 4/4 | 4/4 |
| Zigzag | 4/4 | 4/4 | 4/4 |
| All spheres | 5/16 | 8/16 | 9/16 |
| All toruses | 5/12 | 9/12 | 7/12 |

The balanced set has two trials per combination of five paths and two shapes. Four additional looping spheres and four accelerating targets increase the weight of difficult cases. Rows overlap. Relative to D, memory gained 1 contacts and lost 2 on the same seeds. These small open-water samples cannot establish reef collision avoidance.

| Before or at first contact | Original | D | D with memory |
|---|---:|---:|---:|
| Control p95 (ms) | 52.72 | 73.22 | 74.56 |
| Over 80 ms / decisions | 15/5829 | 168/5650 | 171/5650 |
| Stereo returns / eligible gaps | 36/50 | 39/50 | 34/44 |

A gap starts after a measured frame and at least five misses. Only gaps with a full recovery window count. A return requires another stereo measurement within the following 24 frames after the gap starts. These are separate swims with different viewpoints. The memory planner made 231 decisions with track age above 450 ms.

## What the fish learned

The 64-unit GRU consumes stereo XYZ in the odometry frame, confidence and a measurement flag. It estimates the present and ten future points at 250 ms intervals, plus expected current error. Training used 90 previous swims with mirrored trajectories and simulated missed observations. The remaining 30 swims were held out by seed for checkpoint selection. Epoch 79 of 85 reduced mean current error on 352 validation gap frames from 50.7 cm for a held observation to 29.4 cm. The network only gets estimated measurements at runtime. Simulator positions supply offline labels.

After six fixes the controller can blend forecasts. Estimates can steer through short gaps and shift gaze by up to six degrees per axis. Memory expires after 1.2 seconds without a fix. Predicted points never become measurements. Training and inference use PyTorch and NumPy without OpenCV.

## Same-input replay

Mean current position error in cm on unmodified D recordings, during 5 to 24 missing ticks after six observations. Frames from a swim are correlated.

| Subset | Frames | Swims | Hold last | Fitted velocity | Kalman | Tuned Kalman | GRU |
|---|---:|---:|---:|---:|---:|---:|---:|
| all | 412 | 24 | 56.1 | 56.2 | 98.9 | 66.0 | 29.9 |
| short | 184 | 24 | 38.9 | 37.9 | 55.1 | 40.9 | 26.2 |
| long | 228 | 16 | 70.0 | 70.9 | 134.3 | 86.2 | 32.9 |
| loops | 101 | 6 | 50.4 | 47.6 | 82.4 | 55.0 | 23.1 |
| accelerating | 145 | 8 | 74.1 | 78.0 | 148.0 | 103.3 | 41.9 |

Short gaps cover 5 to 9 ticks. Loops here are spheres only. The Kalman filter estimates 3D position, velocity and acceleration with 12 cm measurement noise. The default uses jerk 6 with full acceleration retention. A grid search using only fitting swims chose jerk 3 and retention 0. Neither Kalman variant controlled a live fish.

Mean future position error in cm on the same D frames with a logged plan and six measurements, including visible targets. Each forecast ends by first touch or episode end. This compares raw forecasts before any blending or steering changes.

| Subset | Horizon (s) | Frames | D | Tuned Kalman | GRU |
|---|---:|---:|---:|---:|---:|
| all | 0.5 | 4549 | 19.4 | 45.6 | 19.9 |
| all | 1.0 | 4384 | 24.8 | 83.1 | 27.0 |
| all | 2.0 | 3934 | 37.0 | 187.8 | 42.6 |
| loops | 0.5 | 885 | 18.0 | 48.9 | 17.2 |
| loops | 1.0 | 852 | 19.2 | 88.1 | 18.0 |
| loops | 2.0 | 772 | 24.3 | 206.1 | 23.3 |
| accelerating | 0.5 | 1332 | 17.8 | 46.1 | 19.0 |
| accelerating | 1.0 | 1309 | 23.0 | 83.3 | 28.9 |
| accelerating | 2.0 | 1211 | 37.7 | 181.7 | 54.7 |

## Interpretation

Keep memory experimental. Current-position estimates improved during gaps, but the blended controller lost two torus contacts and gained one sphere contact relative to D. The two-second forecast was particularly weak on accelerating targets. A follow-up should isolate gaze assistance and restrict memory to missed observations, leaving ordinary visible-track predictions unchanged.

## Reproduction

Run from D:\Colony with the Unreal worker, checkpoints and previous swim recordings available. Use fresh paths for the model and trial when rerunning. The scorers write cases.csv, summary.json and gap_errors.json in the trial directory.

```powershell
.venv\Scripts\python -u python/train_track_memory.py python/runs/motion-memory-1/latest.pt Local/cross-1 Local/touch-swims-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/memory-test-1 --network python/runs/joint-1/latest.pt --first 4909 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/motion-memory-1/latest.pt
.venv\Scripts\python python/report_track_memory.py Local/memory-test-1
.venv\Scripts\python python/audit_track_memory.py Local/memory-test-1 python/runs/motion-memory-1/latest.pt Local/touch-swims-1
```

255 automated tests passed.
