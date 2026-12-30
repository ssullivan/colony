# Predicting first contact before launch

[Plan](PRECOMMIT_CONTACT_PLAN.md) · [Watch all 80 test swims](Local/window-test-1/replay/comparison.html) · [Assigned actions in the pilot](Local/window-pilot-a-1/replay/comparison.html) · [Test measurements](Local/window-test-1/window_report.json) · [Training report](python/runs/window-1/report.json) · [Weights](python/runs/window-1/model.json)

**The learned choice kept all 16 proposed launches.** The current fish K and the new controller U both scored **5/8 on moving, rotating toruses** and **6/8 on spheres**. The first-touch gain was zero. The predictor learned some timing and hit-probability information during development. It did not learn a reliable advantage for changing launch time. No variant cleared the promotion rule. The default stays unchanged and the reserved 12 validation blocks remain unused.

## Live comparison on new scenarios

The same 16 moving and rotating targets appeared in all five arms. Two blocks used standard settings and two varied the water, motor response and motion. Each block included all four combinations of shape and direction. The controller order changed between cases on one Unreal worker. C provides an independent benchmark. K is the current experimental fish with the newer tracker applied to corrections after launch. E moves that tracker earlier. U and X use the new decision before committing. K, E, U and X share the same post-launch controller.

| Controller | Sphere horizontal | Sphere vertical | Torus horizontal | Torus vertical | Hits | Touches | Pooled p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| C · Combined baseline | 1/4 | 4/4 | 2/4 | 1/4 | 8/16 | 16/16 | 76.81 ms |
| K · Current fish | 2/4 | 4/4 | 4/4 | 1/4 | **11/16** | 15/16 | 76.14 ms |
| E · Earlier tracking | 2/4 | 4/4 | 3/4 | 1/4 | 10/16 | 14/16 | 75.63 ms |
| U · Learned contact choice | 2/4 | 4/4 | 4/4 | 1/4 | **11/16** | 15/16 | 77.53 ms |
| X · Earlier tracking and choice | 2/4 | 4/4 | 3/4 | 1/4 | 10/16 | 14/16 | 75.01 ms |

All eight torus attempts count. K and U had five painted touches, two unpainted touches and one timeout. Their seven shared touches had a median paint error of 20.49°. The largest weakness was vertical movement. One hit in four is a small sample, but it is the clearest place to collect more experience.

* K and U produced identical stereo images, eye poses, sensor values and commands across all 2,453 frames. E and X also matched across 2,639 frames. The original planner already requested a wait or glide in 11 of K's 16 swims. The new decision added zero delays. No safety override was needed at release.
* K and U both scored 5/8 on standard and 6/8 on varied cases. E and X scored 6/8 and 4/8. Earlier tracking rescued [one vertical miss](Local/window-test-1/replay/1108647566.html#X) and spoiled a [horizontal hit](Local/window-test-1/replay/1147337583.html#X) and [vertical hit](Local/window-test-1/replay/1403190127.html#X). The change came from tracking.
* In [a horizontal success](Local/window-test-1/replay/1147337583.html#U), choose **Forecast**. The fish estimated roughly 46% for launch and 50% for a 0.40 s glide. The small estimated advantage did not cover the uncertainty and delay penalty. Launch scored a 16.07° hit. The alternative here is an estimate. Only the selected action ran on that case.
* U's torus probability error, measured by mean squared probability error or Brier score, improved slightly from 0.261 to 0.251. Its mean absolute arrival error on seven touches worsened from 182 to 203 ms. Median physical point error was 18.4 cm. Two of eight steering estimates failed the surface check. Timing gains during training did not transfer to this small panel.
* All per-swim control p95 values were within 85 ms. U's slowest swim reached 84.12 ms. **The release ticks are expensive.** U spent 30.75 ms p95 on the extra check itself. The complete control cycle on those ticks reached 107.25 ms p95, with 10 of 16 over budget. X reached 115.73 ms with 7 of 16 over. Full-loop p95 includes these ticks. U exceeded 85 ms on 1.67% of all frames. See the [motor audit](Local/window-test-1/audit.json).

## What the fish learned from 192 development swims

Each of 64 scenarios ran three times. A followed the existing schedule. W and F executed the best feasible active wait or passive glide offered at that same decision. The two branches matched A through the exposure in all 128 comparisons, totaling 14,330 matched exposure pairs. One sphere case reached its deadline override in all three arms. The model used the other 189 action outcomes. All 32 torus glide trials included real coasting. No torus was touched before the deferred launch.

| Assigned action | All hits | Sphere hits | Torus hits | Torus touches | Torus rescues / spoiled hits vs A |
|---|---:|---:|---:|---:|---:|
| A · Scheduled launch | 30/64 | 17/32 | 13/32 | 28/32 | — |
| W · Wait | 27/64 | 17/32 | 10/32 | 30/32 | 3 / 6 |
| F · Glide | 32/64 | 19/32 | 13/32 | 30/32 | 2 / 2 |

For example, [both delays rescued a timeout](Local/window-pilot-a-1/replay/1200859488.html#F), while [only waiting saved another horizontal case](Local/window-pilot-a-1/replay/1287673963.html#W). The three actions differed on only 10 of 32 toruses. Choosing after seeing the outcome would yield at most 17/32 among the recorded options. This hindsight bound is unavailable to the fish.

The original 48-swim pilot had poor probability calibration. The expanded fit compared a regularized residual model with a more conservative version that reduced reliance on the raw sweep probability and shrank the learned coefficients. Four-fold splits kept entire scenario blocks together. Across both shapes the raw, residual and conservative models scored 0.293, 0.273 and 0.256 Brier respectively. Lower is better. Mean arrival error fell from 206 to 164 ms. Mean 3D point error rose from 19.0 to 19.4 cm, so that correction stayed off. On toruses, the development Brier score improved from 0.282 to 0.255 and mean arrival error fell from 179 to 131 ms on 87 scorable impacts. All reported arrival errors are absolute.

### Does the cost of changing plans prevent useful delays?

A [nested replay check](python/runs/window-1/nested.json) trained on 12 blocks and held out four at a time. Each training split chose its corrections internally. The check looked up the actual swim for the selected action after verifying that its lane, delay and predicted contact matched. These are reuses of the 192 development swims. They do not add new live trials.

| Torus decision | Keep launch | Wait | Glide | Painted first touches |
|---|---:|---:|---:|---:|
| Current schedule | 32 | 0 | 0 | 13/32 |
| Physical forecast alone | 25 | 2 | 5 | 13/32 |
| Learned forecast with costs | 31 | 0 | 1 | 13/32 |
| Learned probability alone | 10 | 0 | 22 | 13/32 |

Removing switching costs in this diagnostic rescued one hit and spoiled another. Across both shapes it reduced hits from 30 to 28. Simply lowering the threshold did not fix the ranking. The next experiment should train directly on the **difference** between each delay and launching from the same exposure. Prioritize diverse vertical toruses and cases where the actions produce different outcomes, with a separate representative test set. Profile the cost of sweeping the many losing lanes before any deployment.

## How the experiment works

A hit requires the **first physical touch** to land within 25.71° of the rotating paint center. Timeouts and unpainted touches count as failures. Sphere errors use the 3D angle between surface directions. Torus errors use azimuth around the ring. The 16.75 s limit includes all waiting. One physics tick is 50 ms.

1. The [release check](python/launch_window.py) runs before thrust, including launches between the usual three-tick scheduling updates. A detached command uses the same observation builder and frozen steering predictor as the live controller. In the [shadow check](Local/window-shadow-1/parity.json), all 16 forecasts agreed with the subsequent launch forecasts. All 2,740 exposures matched the prior K runs byte for byte in both eyes, with identical proprioception, eye pose, fin and motor commands. The original 8 hits and 15 physical touches were reproduced.
2. The [physical forecast](python/window_rollout.py) tests up to nine seconds of motion with the calibrated propulsion response, drift, steering lag, moving target center and rotation. It evaluates multiple approach lanes and five variations of speed and lateral displacement. The hull sweep starts at the decision exposure. A target crossing the fish during a delay can invalidate it. The torus hole is open. A steering estimate in the hole widens uncertainty. The planner never moves this estimate onto the tube to manufacture a hit.
3. The fish compares the current scheduled launch with the highest scoring feasible active wait and passive glide. The [model](python/window_model.py) uses the proposed delay, forecast launch speed, heading, predicted steering correction, contact geometry and confidence. A wait requests a stop. A glide requests passive motion. Actual braking, coasting and thrust can differ because motor and safety controls still apply.
4. The [fitting code](python/window_train.py) learns regularized corrections to the chance of painted first touch, expected contact time and 3D position. The probability head includes misses. Time and position require both an actual touch and a predicted point. Time and position means never replace a physical intersection. The chance of a hit determines the main ranking, with adjustments for uncertainty, expected delay and effort. The current plan wins close decisions. One extra delay is permitted, followed by a check on the release tick. A shrinking stopping margin and the deadline override the delay.
5. No seed, simulator pose, true target motion, shape ID or collision label is an input to this decision. These are used for scenario generation and [offline scoring](python/window_audit.py). Stereo tracking, inertial estimates, previous commands and adaptive propulsion remain active. Body control and post-launch steering weights are frozen.

## Reproduction

Use the [local prerequisites](STEERING_FEEDBACK_RESULTS.md#reproduction) and [prior manifest and controller K recordings](STEERING_DECISION_RESULTS.md#reproduction). These are the original paths on D drive. Preserve the [saved manifest](Local/window-1.json) for identical scenarios and use fresh output folders on repeat runs. Recreating the manifest excludes prior experiments in the local directory, so a new manifest after these runs will give different cases. Only run the manifest generator to start a new panel. Use slots 7 and 8 in parallel for collection if desired. Finish collection before timing the single-worker comparison.

~~~powershell
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe python/window_panel.py Local/decision-1.json Local/window-1.json --seed 222036
.\rotate.cmd Local\window-shadow-1 --first 222036 --repeats 4 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-shadow
.venv\Scripts\python.exe python/window_audit.py Local/window-shadow-1 Local/decision-compare-1
.\rotate.cmd Local\window-pilot-a-1 --first 222036 --repeats 2 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-pilot-a
.\rotate.cmd Local\window-pilot-b-1 --first 222036 --repeats 2 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-pilot-b
.venv\Scripts\python.exe python/window_train.py Local/window-1.json python/runs/window-pilot-1 Local/window-pilot-a-1 Local/window-pilot-b-1
.\rotate.cmd Local\window-extra-a-1 --first 222036 --repeats 6 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-extra-a
.\rotate.cmd Local\window-extra-b-1 --first 222036 --repeats 6 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-extra-b
.venv\Scripts\python.exe python/window_train.py Local/window-1.json python/runs/window-1 Local/window-pilot-a-1 Local/window-pilot-b-1 Local/window-extra-a-1 Local/window-extra-b-1
.venv\Scripts\python.exe python/window_validation.py python/runs/window-1
.\rotate.cmd Local\window-test-1 --first 222036 --repeats 4 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/window-1.json --decision-part window-test --decision-rule python/runs/window-1/model.json
.venv\Scripts\python.exe python/window_report.py Local/window-test-1 Local/window-1.json
.venv\Scripts\python.exe python/audit_propulsion.py Local/window-test-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/window-test-1 Local/window-test-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
