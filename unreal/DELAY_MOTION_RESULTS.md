# Predicting motion through waits and glides

[Compare 84 live swims](Local/delay-test-1/replay/comparison.html) · [Scored results](Local/delay-test-1/delay_report.json) · [Independent motor check](python/runs/delay-1/validation.json) · [Trained checkpoint](python/runs/delay-1/model.json) · [Earlier decision network](ADVANTAGE_RESULTS.md)

**Release-speed estimates improved. Painted first touch did not.** In 24 new vertical torus scenarios, mean absolute release-speed error fell 34% during waits and 49% during glides. On the separate live panel, the new motor inputs changed only one of the previous network's 28 decisions. The original controller remains the default.

## Fresh live comparison

Each fish had 16.75 s to make first physical contact within 25.71° of the rotating paint center. Unpainted contacts and timeouts counted as failures. K is the current fish, Q uses the previous relative-advantage network, and Z adds the new motor forecasts to that network. The three controllers alternated across all six orders on a single worker.

| Target | K · Current | Q · Previous decision | Z · Motor forecast |
|---|---:|---:|---:|
| Vertical torus | 3/16 | 3/16 | 3/16 |
| Horizontal torus | 4/4 | 2/4 | 2/4 |
| Vertical sphere | 3/4 | 3/4 | 3/4 |
| Horizontal sphere | 1/4 | 1/4 | 1/4 |
| Painted first touch | **11/28** | 9/28 | 9/28 |
| Any physical touch | **28/28** | 26/28 | 26/28 |
| Pooled control p95 | 79.98 ms | 80.45 ms | 81.96 ms |
| Individual swims over 85 ms p95 | 3 | 6 | 7 |

The first 16 scenarios contained four of each type. The final 12 were additional vertical toruses. They were separate from the 24 motor checks, training and earlier comparison blocks. All three fish hit 2/8 on vertical toruses in standard conditions and 1/8 under varied settings. K made physical contact on 16/16 vertical toruses. Q and Z made contact on 15/16. Both learned variants missed the same two horizontal hits that K made. The motor correction introduced no further loss of painted hits or contacts.

### The decisions behind the totals

On the 16 vertical toruses Z kept five scheduled launches, chose seven extra waits and selected four glides. All seven waits included a zero-speed request. Four brought the measured forward speed below 0.12 m/s. All four glides included actual coasting. Neither a premature touch nor a safety override caused a failure during these delays.

* [The only changed choice](Local/delay-test-1/replay/1546800708.html#Z) · [Snapshot](Local/delay-test-1/replay/1546800708.png). Three of five previous networks favored a 1.75 s delay. The new inputs brought the vote to four and triggered a wait. The paint error increased from 8.31° to 18.96°. Both still scored. Here the original speed estimate was closer. The fish stopped, while the correction expected another 0.21 m/s.
* [A useful wait forecast](Local/delay-test-1/replay/973692361.html#Z) · [Snapshot](Local/delay-test-1/replay/973692361.png). After a 1.15 s wait the original model expected virtually zero speed. The new model predicted 0.32 m/s. The recorded speed was 0.44 m/s. Both networks chose the same action.
* [A glide ending in a timeout](Local/delay-test-1/replay/1600006759.html#Z) · [Snapshot](Local/delay-test-1/replay/1600006759.png). The speed prediction improved from 0.18 to 0.41 m/s against 0.55 m/s measured. Both learned controllers still glided and missed the target entirely. K touched an unpainted part of the torus.

Across Z's 15 live delays, mean absolute release-speed error fell from 0.237 to 0.118 m/s. The 11 waits improved from 0.248 to 0.137 m/s and the four glides from 0.207 to 0.066 m/s. These were chosen actions, so the independently assigned check below is the better estimate across different situations.

The motor network changes the ranking but leaves the candidate trajectories fixed. Nine of the 16 vertical steering forecasts failed the initial surface check. On the 15 scored vertical contacts, median initial paint error was 29.0° and median 3D contact-point error was 31.6 cm. A worthwhile next experiment is to use the corrected travel trajectory to recompute the first hull intersection and the paint phase at that new time. This would isolate the effect of updating the geometry.

### Timing and verification

The pooled timing met the 85 ms target. Decision ticks remain expensive. For Z, 22 of 28 initial choice ticks exceeded 85 ms and their p95 was 133.45 ms. Q's initial choice p95 was 114.17 ms. The 15 deferred release checks in Z reached 92.53 ms p95. These are complete control-loop timings on those frames. No promotion was made.

The replay audit verified eye images, pose, sensors and previous actions on 6,900 paired exposures, including full swims when no delay was added. It reconstructed the adaptive motor state from K's sensor history and reproduced the network choices and scores. See the [adaptive propulsion audit](Local/delay-test-1/audit.json). Use **Motor forecast** and then **Forecast** in the recordings. Gray shows the adaptive model, teal shows the corrected prediction and gold shows the observed speed of the selected action.

## What changed

The existing [adaptive propulsion model](python/envelope.py) rolls forward measured tail state, queued commands, motor lag, thrust, drag and current for the requested control. It assumes that the pilot keeps the requested mode throughout the delay. Steering and other controls can change what the motor actually receives.

The [new predictor](python/delay_motion.py) forecasts the response to an active hold and passive coast separately. It starts with the same adaptive force model. A regularized residual fit uses the available command history, speed, current, actuator state, target motion and proposed approach to correct forward speed at 50 ms intervals through the delay and half a second after the planned launch. A second output estimates what fraction of delay ticks the pilot will spend in the requested mode. Corrections stay zero while commands already in the queue determine the response. An acceleration bound limits the adjustment. The distance estimate integrates forward speed. It measures travel along the body axis.

The [decision network](python/delay_choice.py) uses seven additional inputs per delayed action. They describe release speed, travel, the change from the original estimates, expected shortfall in executing the requested mode, and recovery speed and travel. The original swept-hull planner still produces the same candidate lanes and times. The corrected trajectory informs the choice between those candidates. It does not regenerate candidates or change the motor commands after commitment. Stereo, steering, body control and adaptive propulsion weights remain frozen.

[Training](python/train_delay.py) used the 264 assigned swims from the [relative advantage experiment](ADVANTAGE_RESULTS.md). Each delayed mode contributed 87 usable trajectories. One three-swim scenario had a forced launch at the deadline. For each of four splits, all three actions and any related targets stayed together. Each example received predictions from a motor model fitted without that block. This kept the example's actual future commands out of the decision inputs. A final motor model fit the full training set. Each of the five trained decision networks resumed for 32 steps with seven new input columns starting at zero. Only those columns could change. The controller loader verifies the frozen weights and normalization against the previous checkpoint.

## Independent motor check

Each of 24 new vertical toruses ran with the original launch, a wait and a glide. All 48 comparisons matched the sensor and command history up to the intervention, covering 3,860 exposure pairs. Measurements use the fish's recorded inertial speed estimate. They test whether the model predicts the pilot's actual response, including interruptions. They do not independently verify absolute speed against a motion capture system. The table gives mean absolute errors. Recovery is 0.50 s after the intended release, and recovery travel is cumulative from the start of the delay.

| Measurement | Wait original | Wait corrected | Glide original | Glide corrected |
|---|---:|---:|---:|---:|
| Speed throughout delay, m/s | 0.156 | 0.110 | 0.061 | 0.049 |
| Release speed, m/s | 0.309 | 0.205 | 0.120 | 0.061 |
| Travel by release, cm | 7.66 | 7.35 | 2.49 | 1.95 |
| Fraction of requested mode delivered, percentage points | 35.5 | 21.3 | 13.0 | 10.0 |
| Recovery speed, m/s | 0.153 | 0.120 | 0.043 | 0.036 |
| Cumulative recovery travel, cm | 20.39 | 15.11 | 6.17 | 3.88 |

In a separate replay check on these same 24 cases the current fish would have scored 9/24, while both decision networks scored 11/24. The corrected network selected a different action from the previous network three times without changing the painted-hit result. Each branch actually ran during collection. None of these cases contributed to training or the live test.

## Reproduction

Use the [prior collection and checkpoint prerequisites](ADVANTAGE_RESULTS.md#reproduction). These commands give the original paths. For an identical panel, retain [the saved manifest](Local/delay-1.json), skip generation and use new output paths. The generator excludes existing runs, so running it again creates fresh scenarios. The two motor-check collectors can run in parallel. Finish both before timing the three-controller test on one worker. The motor model and decision weights are frozen before scoring either evaluation set.

~~~powershell
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe python/advantage_panel.py Local/window-1.json Local/delay-1.json --seed 224307
.venv\Scripts\python.exe python/delay_data.py Local/delay-original-1.json python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt Local/window-1.json Local/window-pilot-a-1 Local/window-pilot-b-1 Local/window-extra-a-1 Local/window-extra-b-1
.venv\Scripts\python.exe python/delay_data.py Local/delay-more-1.json python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt Local/advantage-1.json Local/advantage-a-1 Local/advantage-b-1
.venv\Scripts\python.exe python/train_delay.py Local/delay-original-1.json Local/delay-more-1.json python/runs/advantage-1/model.json Local/delay-1.json python/runs/delay-1
.venv\Scripts\python.exe python/delay_choice.py python/runs/advantage-1/model.json python/runs/delay-1/model.json python/runs/delay-1/comparison.json
.\rotate.cmd Local\delay-a-1 --first 224307 --repeats 3 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/delay-1.json --decision-part window-adv-a
.\rotate.cmd Local\delay-b-1 --first 224307 --repeats 3 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/delay-1.json --decision-part window-adv-b
.venv\Scripts\python.exe python/delay_data.py Local/delay-check-1.json python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt Local/delay-1.json Local/delay-a-1 Local/delay-b-1
.venv\Scripts\python.exe python/delay_report.py Local/delay-1.json python/runs/delay-1/comparison.json --check Local/delay-check-1.json
.\rotate.cmd Local\delay-test-1 --first 224307 --repeats 7 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/delay-1.json --decision-part window-adv-motor --decision-rule python/runs/delay-1/comparison.json
.venv\Scripts\python.exe python/delay_report.py Local/delay-1.json python/runs/delay-1/comparison.json --live Local/delay-test-1 --body python/runs/school-1798485901454086700/latest.pt --surge python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/audit_propulsion.py Local/delay-test-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/delay-test-1 Local/delay-test-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
