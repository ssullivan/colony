# Learning usable speed from body sensors

The planner can now estimate two different limits while swimming. Full-thrust speed is the equilibrium speed at maximum applied tail force. Usable cruise speed is the equilibrium with the existing body network requesting its fastest cruise of 1.6 m/s. The planner uses the latter because the learned motor network can reduce thrust before the body reaches its physical limit.

## Simulation

Unreal's `-DragScale` multiplies the existing linear and quadratic translational drag terms on all three axes. The default is 1. Accepted values range from 0.5 through 2.5. This is a proxy for changes in fluid resistance. It does not simulate a measured fluid viscosity, density or Reynolds number. Rotational damping, actuator response, mass, weak current, buoyancy and target motion remain unchanged. In the separate batch-only `-DragStudy` probe on school slot 8, the last outbound display counter lets the test harness change the scale between commands. Unreal logs those changes for offline verification. The COL1 observation interface stays the same.

## Online system identification

Every 50 ms the fish integrates gyro and magnetic orientation, removes gravity from its measured acceleration and updates its forward velocity estimate. It infers the drag force from the measured change in velocity and the current and preceding tail motor readings. The fit uses a calibrated mass, thrust constant and drag curve shape. It retains the latest 24 accepted samples with an exponential age weight. It skips reverse, near-zero speeds, fast rotations and unusually large accelerations. A regularized fit considers a range of along-track current components from −9 to +9 cm/s. The resulting speed estimate is relative to the ground along the current heading.

The estimate starts with the nominal hull model on each reset. It first needs five usable samples and holds its last estimate during a gap. The more responsive version drops stale samples after four consecutive large force errors with the same sign. This limits the effect of an isolated bump. The algorithm is online parameter fitting with frozen networks. It receives no resistance label, episode seed, track, target position or simulator speed.

The physical limit comes from solving for the speed where estimated drag balances full thrust. The usable limit comes from querying the frozen speed network along the same equilibrium curve. The long-range planner adjusts travel time beyond the first half metre by the change in reciprocal cruise speed. It uses the same correction to recheck the launch and to assess the cost of coasting. The powered and gliding forecasts use estimated drag and current in the short-range and 2.5-second rollouts. The learned motor residual and the original arrival predictor stay frozen. For a changed resistance estimate the drive forecaster uses the tensor implementation, since the existing native kernel assumes nominal drag.

## Unreal calibration

Six fixed drag settings were tested twice each with the compact fin policy. The first drive used the ordinary 1.6 m/s cruise request. The second commanded full tail thrust directly to measure the physical ceiling. The table compares the forecast one second after starting against actual forward travel per second over the last second of each five-second exercise. Speeds are in metres per second.

| Drag scale | Cruise predicted | Cruise measured | Full predicted | Full measured |
|---:|---:|---:|---:|---:|
| 0.65 | 1.427 | 1.427 | 1.835 | 1.831 |
| 0.85 | 1.407 | 1.407 | 1.570 | 1.566 |
| 1.00 | 1.389 | 1.389 | 1.425 | 1.423 |
| 1.40 | 1.164 | 1.163 | 1.164 | 1.163 |
| 1.65 | 1.052 | 1.052 | 1.052 | 1.052 |
| 2.00 | 0.934 | 0.933 | 0.934 | 0.933 |

At 0.65× the high cruise request left about 0.40 m/s of physical speed unused. At 1.40× and above the body already ran at full thrust. These results include the weak following current. The largest one-second forecast error across these runs was 0.0045 m/s or less. This is a calibrated numerical simulation with idealized sensors and straight-line motion.

In four more swims, resistance changed after five seconds without a reset. Two increased from 0.65× to 1.75× and two decreased from 1.85× to 0.75×, each pair covering both drive types. The initial sliding-window fit took 0.85–1.15 seconds to get within 0.05 m/s of the new measured speed for ten consecutive samples. Discarding inconsistent old samples reduced the time to the first of those ten samples to 0.25 seconds in all four cases. This measures how soon the prediction became accurate. Actual speed changes over a longer interval. The test harness checked each resistance change in the worker log and obtained measured travel from Unreal only after shutdown.

The first run is in `Local/speed-probe-1` and the corrected run in `Local/speed-probe-2`. They used identical commanded swims. The estimator does not choose the motor actions in this calibration test.

## Live planner check

At 1.65× drag, we paired fixed and adaptive forecasts on one accelerating sphere, one ordinary loop and one faster loop. Both arms used the compact pectoral controller and the same continuous-aim planner. The adaptive arm's median recent estimates were 1.028, 1.034 and 1.036 m/s respectively. The nominal estimate was 1.383 m/s. The measured 1.052 m/s in the straight calibration exercise is a reference because the current direction relative to the body varies on curved swims. Replaying only the sensor histories reproduced the online estimates. Forty-seven strategic searches used estimates updated within 0.5 seconds.

Both controllers caught the ordinary loop and missed the other two. The adaptive planner scheduled one glide compared with six for the fixed planner. The shared catch was 150 ms earlier. End-to-end control p95 was 66.86 ms with speed learning and 56.23 ms with fixed resistance. Five of 631 adaptive ticks and one of 634 fixed ticks exceeded 80 ms. This six-swim check validates integration. It is too small to establish an interception benefit. Keep the new mode opt-in pending broader testing.

## Reproduction

From D:\Colony with the checkpoints from the [motor experiment](COURSE_RESULTS.md). Use unused output paths for new runs.

```powershell
.\build-school.ps1
.venv\Scripts\python -u python/speed_probe.py python/runs/school-1798485901454086700/latest.pt python/runs/course-2/latest.pt Local/speed-probe-2
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/speed-live-1 --network python/runs/joint-1/latest.pt --first 676123 --physical --contact-network python/runs/physical-1/latest.pt --repeats 1 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt --course python/runs/course-2/latest.pt --learn-speed --drag-scale 1.65
.venv\Scripts\python python/report_track_memory.py Local/speed-live-1
.venv\Scripts\python python/audit_crossings.py Local/speed-live-1 python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt
.venv\Scripts\python python/audit_speed.py Local/speed-live-1 python/runs/school-1798485901454086700/latest.pt Local/speed-probe-2
```

For school training with passage planning, `--learn-speed` enables online identification and `--drag-scale 1.65` selects the simulated environment. A resumed school inherits the learning option and starts with a fresh estimate per fish. Pass the intended drag scale for each new training run. The actual setting is kept in training metadata. Existing checkpoints and defaults are unchanged.
