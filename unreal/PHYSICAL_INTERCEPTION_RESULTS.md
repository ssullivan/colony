# Physical interception in open water

The contact-trained controller touched 13/20 targets on the balanced set. The original fish reached 8/20 and the previous forecast network reached 14/20. Keep the new checkpoint experimental. The forecast network remains the stronger candidate for further physical-contact trials.

| First physical touches | Original fish | Forecast | Contact |
| --- | ---: | ---: | ---: |
| Wander | 2/4 | 1/4 | 2/4 |
| Loop | 0/4 | 3/4 | 2/4 |
| Accelerate | 0/4 | 3/4 | 2/4 |
| Decelerate | 2/4 | 3/4 | 3/4 |
| Zigzag | 4/4 | 4/4 | 4/4 |
| Balanced | 8/20 | 14/20 | 13/20 |
| Four extra looping spheres | 0/4 | 2/4 | 0/4 |
| All cases | 8/24 | 16/24 | 13/24 |
| All spheres | 3/14 | 7/14 | 5/14 |
| All toruses | 5/10 | 9/10 | 8/10 |

Across all cases the contact-trained fish gained two touches and lost five relative to the forecast fish. Median paired time difference was zero on their 11 shared hits. Relative to the original fish it gained five and lost none. Four contact-trained misses came within 60 cm. All controllers recorded zero obstacle impacts in open water.

| Control performance | Original fish | Forecast | Contact |
| --- | ---: | ---: | ---: |
| p95 | 47.91 ms | 57.89 ms | 61.01 ms |
| Ticks above 80 ms | 6/4,962 | 18/4,733 | 50/4,845 |
| Glide ticks | 11 | 4 | 12 |

## Looping spheres

The original fish touched 0/6, the forecast fish 3/6 and the contact fish 1/6. Their combined spread makes the individual pairs useful. Miss distances are closest center separations. Times are the end of the first hit interval in simulation seconds.

| Seed | Original fish | Forecast | Contact |
| --- | ---: | ---: | ---: |
| 491833689 | Miss 129 cm | Miss 86 cm | Hit 10.60 s |
| 321648079 | Miss 107 cm | Hit 9.70 s | Miss 86 cm |
| 219351153 | Miss 76 cm | Hit 9.10 s | Miss 58 cm |
| 222691326 | Miss 59 cm | Hit 9.45 s | Miss 63 cm |
| 1505271789 | Miss 102 cm | Miss 83 cm | Miss 86 cm |
| 614644898 | Miss 89 cm | Miss 70 cm | Miss 65 cm |

On identical recorded observations from the forecast arm, mean target-position error fell from 26.4 to 23.3 cm on these six cases and from 33.8 to 31.7 cm overall. These are equally weighted swim means across valid pre-contact forecast knots from 0.25 to 2.5 seconds. Improved average prediction did not translate into more hits. This does not isolate the cause. A useful next comparison freezes the heading and speed planner and crosses old and new target forecasts with old and new trajectory scoring.

## Study design

- **Current** uses the original step 170536 fish with combined predictive attention and shape-aware stereo.
- **Forecast** adds the previous 2.5-second interception network trained to reach the 60 cm vicinity.
- **Contact** starts with the forecast weights and fine-tunes the target predictor together with a new surface contact scorer. It also changes trajectory ranking and torus aiming. The comparison measures that whole intervention.

The same gliding-enabled, sensor-only controller stack, automatic gaze, adaptive pilot and 50-path search for the two learned planners were used throughout. All arms ran for 215 steps of 50 ms each. A hit requires Unreal's first MULTI_TOUCH event for the goal, including contacts inside the 200 ms counter debounce. Passing through a torus hole without touching its mesh earns no credit. The proximity termination rule was disabled. We used synchronized frame IDs to associate contacts with actions and verified the target trajectories against the Unreal log. Control latency includes decisions through the first hit or the full swim on a miss.

### Training

The forecast controller collected 24 full approaches on training seeds, with 19 physical contacts. Five swims were held out for validation. The remaining 19 swims supplied 3,203 usable frames, and validation supplied 841. Epoch 10 minimized validation loss. The last three decision intervals up to first touch provide positive windows, and misses supply negatives. Training excludes all subsequent motion after first touch. The scorer uses class weighting, so its output is a ranking score rather than a calibrated probability.

Live inputs are stereo estimates, odometry, tracked motion, time ahead, shape, radius and uncertainty. The controller evaluates surface separation for spheres and the nearest tube for toruses using the visually estimated shape. Offline labels include actual future fish and goal positions. The true path, seed, shape code, distance and collision labels never enter the network. All other controller weights are frozen.

The test used new seeds with two examples per shape and motion family plus four extra looping spheres. The loop is a constant-speed vertical circle. Acceleration and deceleration use circular speed ramps. Wander uses a seeded 3D spline. Zigzag reverses laterally every three seconds. Different seeds can produce identical zigzags. This pilot cannot establish generalization to arbitrary paths, occlusion or coral.

### Reproduction

Use PowerShell in D:\Colony with the open-water Unreal worker, base controller and previous forecast network. Choose fresh output paths to repeat the runs.

```powershell
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/touch-swims-1 --network python/runs/joint-1/latest.pt --first 1603 --physical --solo --extra-loops 4
.venv\Scripts\python -u python/train_physical_intercept.py Local/touch-swims-1 python/runs/joint-1/latest.pt python/runs/physical-1/latest.pt
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/touch-test-2 --network python/runs/joint-1/latest.pt --first 2847 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4
.venv\Scripts\python python/report_physical_intercept.py Local/touch-test-2
.venv\Scripts\python python/audit_physical_forecast.py Local/touch-test-2 python/runs/joint-1/latest.pt python/runs/physical-1/latest.pt
```

The first launch of the evaluation stopped before the first full triplet due to a radius dtype mismatch. The corrected run restarted with the same seed schedule in a fresh directory. Only the complete second run contributes to these results.
