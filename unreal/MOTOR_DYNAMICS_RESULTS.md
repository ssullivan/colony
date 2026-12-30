# Interception diagnostics and motor dynamics

The contact-trained predictor won or tied within each planner on the 20 balanced cases. On looping spheres, D led at 3/6. It missed every accelerating case. Keep these configurations experimental. The previous study's best forecast controller with the earlier motor rollout scored 14/20 balanced and 3/6 looping spheres. This comparison did not repeat that motor baseline concurrently, so it cannot isolate a causal effect of the motor change on touch rates.

| Arm | Predictor | Planner | Balanced | Six looping spheres | All cases | Control p95 | Over 80 ms |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| A | Previous | Previous | 12/20 | 1/6 | 13/24 | 66.52 ms | 57/4823 |
| B | Contact | Previous | 13/20 | 1/6 | 14/24 | 65.30 ms | 44/4822 |
| C | Previous | Contact | 9/20 | 2/6 | 11/24 | 65.17 ms | 34/4869 |
| D | Contact | Contact | 13/20 | 3/6 | 14/24 | 68.40 ms | 68/4858 |

| Physical touches | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| Wander | 2/4 | 4/4 | 1/4 | 3/4 |
| Loop, balanced set | 2/4 | 1/4 | 1/4 | 3/4 |
| Accelerate | 1/4 | 1/4 | 1/4 | 0/4 |
| Decelerate | 3/4 | 3/4 | 2/4 | 3/4 |
| Zigzag | 4/4 | 4/4 | 4/4 | 4/4 |
| Four extra looping spheres | 1/4 | 1/4 | 2/4 | 1/4 |

No obstacle contacts were recorded in open water. These trials do not test coral avoidance. On the matched looping spheres D alone touched cases 3 and 13. All four touched case 21. C alone touched case 22. All four missed 23 and 24.

### Replay findings

Across 44 misses, the diagnostic flagged limited tracking 18 times, target prediction error 11 times, along-track timing and short reach six times each, the end of the trial twice and cross-track steering once. Seven of 13 accelerating misses were flagged for target prediction error. On the last two looping spheres seven of eight misses had limited tracking. Inspect cases 23 and 24 for late track loss and compare D against A in cases 3 and 13. A useful next test would vary stale-track handling during turns, holding motor dynamics and target prediction fixed.

### Position error under recorded controls

Mean Euclidean position error, in centimetres. Both columns within each dataset use identical request sequences.

| Horizon | Held-out original | Held-out learned | Live replay original | Live replay learned |
| --- | ---: | ---: | ---: | ---: |
| 0.5 s | 5.01 | 1.45 | 3.17 | 0.74 |
| 1.0 s | 9.78 | 3.05 | 6.14 | 1.28 |
| 2.0 s | 17.60 | 7.59 | 11.79 | 2.59 |
| 2.5 s | 21.41 | 10.66 | 14.59 | 3.37 |

The live replay contains 7,325 windows before impact in these 96 tests. On the 1,903 looping-sphere windows alone, 2.5-second error fell from 12.92 to 3.62 cm. The independent randomized-maneuver subset was harder at 2.5 seconds, falling from 31.37 to 20.47 cm. Small replay errors on familiar maneuvers cannot establish reliability under unfamiliar acceleration or hardware delays.

## Method

The starting fish is step 170536. Both target networks and both scoring heads were frozen. A and D preserve the original pairings. B and C exchange just the weights of the target-motion predictor. The contact planner includes tube-aware aiming and a separately trained surface scorer. All four use identical adaptive motor control, gliding, gaze, visual tracking, short-horizon control and the newly trained long-horizon motor model. Neither labels nor true target coordinates enter the planner.

The four controllers ran the previous 24 target seeds, for 96 complete Unreal swims. Each controller went first, second, third and fourth six times apiece. The first 20 cases include two spheres and two toruses per motion family. The remaining four are extra looping spheres. The report checks the 215-step target trajectory of each arm against its paired cases within 1 mm, validates motor commands during glide and counts only the first Unreal goal collision. Latencies include decisions up to first touch or the trial limit. This is a repeat benchmark on known scenarios, with no new proof of generalization to reefs.

### Motor system identification

The dataset joins 32 new swims of 120 randomized commands each with 24 previous physical approach swims. The random sequences mix thrust, coast, braking, reverse, pitch, yaw and lateral fins under weak current. The pilot adapts throughout. Training uses every second starting observation with 50 future steps available, discarding target impacts and subsequent motion. Whole swims were split within each source into training, validation and test by index modulo six, reserving remainders one and zero for validation and test respectively. This left 1,890 training windows, 511 validation and 492 test windows. Adjacent windows overlap. They are not independent trials.

A 32-unit GRU models velocity corrections to the existing motor and drag rollout. Initial inputs include inertial velocity, reference angular and fin states, measured thrust, estimated lateral motor state and steering delay. Each recurrent step uses the proposed velocity request, glide flag, pitch, yaw, lateral demand and nominal velocity. It never reads future observations. The loss measures both displacement and velocity errors. Validation selected epoch 43 of 45. Corrected trajectories guide the 50 candidate paths evaluated over 2.5 seconds. Existing short-horizon collision scoring is unchanged.

The offline comparison replays the same recorded high-level motor requests from the same initial body state through both models. Positions are scored against Unreal body displacement in the estimated initial body frame. This separates prediction error under known commands from changes caused by replanning. The original comparison model uses the original forward-speed and angular response, with per-step glide and lateral demand support for recorded sequences.

### Reading the replays

Select a case and a predictor / planner pairing. Switching arms preserves the simulation time. Use **Decision** to jump to that arm's diagnostic frame and **Encounter** to jump to first touch or closest approach. Circles show projected fish and target positions at the chosen horizon. The plus sign is the steering aim. The separate arrival estimates measure closest passes of the interpolated plans to that aim.

Miss categories summarize symptoms. They are not proven causes. In the last second before closest approach, fewer than ten usable forecasts is flagged as limited tracking. Among observable plans the diagnostic selects an intended encounter close to the actual pass, preferring a decision about 750 ms before the pass. A projected surface clearance beyond the 14 cm half-hull suggests limited reach on that chosen path. Otherwise the largest deviation identifies target prediction error, along-track timing or cross-track steering. Deviations below 8 cm are left unresolved. Plans extending past the observation limit are marked separately. The separation between a planned fish position and the eventual position includes later changes of plan.

### Commands

From D:\Colony with the open-water worker and earlier checkpoints installed. Use new output paths for collection, fitting and live trials. The second training root is the previous 24-swim collection.

```powershell
.venv\Scripts\python -u python/collect_dynamics.py python/runs/school-1798485901454086700/latest.pt Local/dynamics-1
.venv\Scripts\python -u python/train_dynamics.py python/runs/school-1798485901454086700/latest.pt python/runs/motor-dynamics-1/latest.pt Local/dynamics-1 Local/touch-swims-1
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/cross-1 --network python/runs/joint-1/latest.pt --first 2847 --physical --contact-network python/runs/physical-1/latest.pt --extra-loops 4 --dynamics python/runs/motor-dynamics-1/latest.pt
.venv\Scripts\python python/report_cross.py Local/cross-1
.venv\Scripts\python python/audit_dynamics.py Local/cross-1 python/runs/school-1798485901454086700/latest.pt python/runs/motor-dynamics-1/latest.pt
```

Local artifacts include the checkpoint and split metadata under `python/runs/motor-dynamics-1` and `cases.csv`, `summary.json`, `fixed_commands.json` and the self-contained `replay.html` under `Local/cross-1`.
