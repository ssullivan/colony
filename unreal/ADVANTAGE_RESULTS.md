# Learning the relative value of a launch, wait or glide

[Compare 56 live swims](Local/advantage-test-1/replay/comparison.html) · [Matched results](Local/advantage-test-1/advantage_report.json) · [Training report](python/runs/advantage-1/report.json) · [Frozen model](python/runs/advantage-1/model.json) · [Previous study](PRECOMMIT_CONTACT_RESULTS.md)

**The new fish changed its plan in 13 of 28 live cases. It lost two hits overall and one on vertical toruses.** The original controller remains the default. The paired network is experimental. The live test used new scenarios and frozen parameters. The previous 12-block validation panel remains unused.

## Painted first touch

| Moving, rotating target | Current fish K | Relative advantage Q | Paired rescues | Spoiled hits |
|---|---:|---:|---:|---:|
| Vertical torus | 6/16 | 5/16 | 2 | 3 |
| Horizontal torus | 1/4 | 1/4 | 0 | 0 |
| Vertical sphere | 4/4 | 2/4 | 0 | 2 |
| Horizontal sphere | 1/4 | 2/4 | 1 | 0 |
| All attempts | 12/28 | 10/28 | 3 | 5 |

The first balanced 16 cases scored 10/16 for K and 7/16 for Q. On the 12 additional vertical toruses, K scored 2/12 and Q scored 3/12. The combined total weights vertical toruses more heavily than the other target types. K touched 27 targets and Q touched 25. On the 16 vertical toruses K touched all 16 and Q touched 15. The vertical results were tied at 2/8 under standard conditions and favored K by 4/8 to 3/8 under varied conditions.

### What changed on the vertical toruses?

| Q's decision | Cases | K hits on those cases | Q hits | Net change |
|---|---:|---:|---:|---:|
| Keep launch | 7 | 1 | 1 | 0 |
| Wait | 4 | 3 | 1 | −2 |
| Glide | 5 | 2 | 3 | +1 |

Compare K and Q within each row. The network chose the rows based on its observations, so comparing the action hit rates across rows would mix different situations. Only five vertical outcomes changed. This is too little evidence to claim that gliding generally works better.

* [Glide for 0.80 s](Local/advantage-test-1/replay/1028310662.html#Q) · [Decision snapshot](Local/advantage-test-1/replay/1028310662.png). The error fell from 34.8° to 6.2°. All five networks expected a gain. A [0.40 s glide](Local/advantage-test-1/replay/1176796383.html#Q) rescued another miss, from 35.5° to 7.1°.
* [Wait for 0.85 s](Local/advantage-test-1/replay/1142962420.html#Q) · [Decision snapshot](Local/advantage-test-1/replay/1142962420.png). All five networks also endorsed this delay. The error rose from 12.7° to 62.4°. A [1.45 s wait](Local/advantage-test-1/replay/913190915.html#Q) changed a 3.2° hit to a timeout. A [0.40 s glide](Local/advantage-test-1/replay/972837193.html#Q) spoiled the third hit.
* The requested action and motor response can differ. All five vertical glide requests produced coasting, ranging from two to eight of eight ticks for the 0.40 s requests. Three of four waits produced a zero-speed request. Only one reached a measured forward speed below 0.12 m/s while not gliding. Neither an early touch during a delay nor a safety override explained the losses.

### Control and verification

The paired audit verified identical binocular frames, eye poses and sensors through each decision and identical commands through the preceding tick. Unchanged launches were checked for the full swim. All 3,298 paired exposures passed. The audit also reproduced the selected action and neural scores from logged inputs. See the [results](Local/advantage-test-1/advantage_report.json) and [adaptive propulsion audit](Local/advantage-test-1/audit.json).

Pooled p95 control time was 80.71 ms for K and 78.96 ms for Q. Two swims per controller exceeded 85 ms p95. The 28 initial decision ticks were expensive at 124.03 ms p95, with 20 over budget. The 13 deferred release ticks measured 81.73 ms p95. The pooled timings cover different trajectories and lengths, so they do not establish a speedup.

The most useful next test is to learn the actual motor response during the proposed delay, including whether a requested hold can take effect in time. Include the matched glides and waits that spoiled hits. A second priority is profiling the full first-contact sweep on the decision ticks.

## How the fish made its choice

The current fish K chooses a launch time with its normal scheduler. The experimental fish Q uses that same approach, binocular tracker and post-launch steering. At the proposed launch exposure it compares launching now with the best feasible extra hold and passive glide from the [existing swept-hull forecast](PRECOMMIT_CONTACT_RESULTS.md). A hold requests zero speed. A glide cuts thrust and allows passive motion. Scheduled delays can be shortened by stopping-distance and deadline checks. Q may add one delay. A second delay is prohibited to avoid indefinite postponement.

The [network](python/launch_advantage.py) sees only estimates available at that exposure. Inputs include predicted vertical and lateral target motion, fish speed and heading, stopping margin, expected delay, uncertainty and forecast changes in the contact point, paint and steering. Target shape comes from perception. Seeds, simulator poses, true motion labels and collision outcomes are excluded from the inputs. Each of five small networks has 35 input features, 12 tanh units and three outputs, with 468 trainable parameters. The candidate actions share weights. Launch is the zero reference.

[Training](python/train_advantage.py) subtracts the results for each pair of actions from the same observation. Saving a missed painted touch is worth +1, spoiling one is −1, and unchanged success is zero. Two auxiliary outputs learn differences in physical contact and angular closeness to the paint. Only the estimated difference in painted first-touch success drives the decision. The fish chooses the largest positive mean gain if at least four of five networks agree on its sign and the delay has training support. The scores express relative value. They are uncalibrated.

## Training evidence

* Reused 192 recorded swims and collected 72 more on vertical toruses. The 88 scenarios included 40 vertical toruses. The three assigned actions shared the same approach in all 176 paired history checks, covering 18,238 exposure pairs. Images, sensor readings and eye pose had to agree through the release observation. Commands and fin outputs had to agree up to that observation.
* One prior deadline override supplied no free choice. There were 261 usable within-scenario contrasts across 87 decisions. Only 60 contrasts changed painted first-touch success. The three comparisons within one scenario are correlated.
* Four-fold replay kept every action and every related target from a scenario block together. For each fold, the models were fitted to the other blocks. The selected action was scored using its actual recorded swim. This yielded 43/88 versus 39/88 overall and 19/40 versus 16/40 on vertical toruses. The vertical subset had four rescues and one spoiled hit, with 18 scheduled launches, 17 waits and five glides. Always choosing the assigned glide also scored 19/40. This was a development check.
* The final ensemble was fitted to all eligible training contrasts. The [test schedule](Local/advantage-1.json) excluded earlier training, comparison and reserved validation blocks. The first 16 test cases balanced the four types of target, followed by 12 additional vertical toruses. Both fish ran on every case, with order reversed between cases on a single worker. Each trial allowed 16.75 seconds. Only the first physical touch within 25.71° of the moving paint center scored. Timeouts and contacts elsewhere counted as misses.

## Reproduction

Use the [previous controller and collection prerequisites](PRECOMMIT_CONTACT_RESULTS.md#reproduction) and the original recorded histories on D drive. The commands give the original paths. For identical test cases keep the saved manifest, skip the generator and use fresh output folders. Regenerating the manifest excludes all previously recorded blocks and creates new cases. Collection can run concurrently on slots 7 and 8. Both workers must finish before fitting and the single-worker timing test.

~~~powershell
$env:OMP_NUM_THREADS='1'
$env:COLONY_FAST=$null
.venv\Scripts\python.exe python/advantage_panel.py Local/window-1.json Local/advantage-1.json --seed 223091
.venv\Scripts\python.exe python/train_advantage.py Local/window-1.json Local/advantage-original-1.json Local/window-pilot-a-1 Local/window-pilot-b-1 Local/window-extra-a-1 Local/window-extra-b-1
.\rotate.cmd Local\advantage-a-1 --first 223091 --repeats 3 --slot 7 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/advantage-1.json --decision-part window-adv-a
.\rotate.cmd Local\advantage-b-1 --first 223091 --repeats 3 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/advantage-1.json --decision-part window-adv-b
.venv\Scripts\python.exe python/train_advantage.py Local/advantage-1.json python/runs/advantage-1 Local/advantage-a-1 Local/advantage-b-1 --prior Local/advantage-original-1.json
.\rotate.cmd Local\advantage-test-1 --first 223091 --repeats 7 --slot 8 --rotation-panel steering --rotation-timing python/runs/tilted-contact-1/arrival.json --steering-model python/runs/contact-feedback-1/model.json --decision-manifest Local/advantage-1.json --decision-part window-adv-test --decision-rule python/runs/advantage-1/model.json
.venv\Scripts\python.exe python/advantage_report.py Local/advantage-test-1 Local/advantage-1.json
.venv\Scripts\python.exe python/audit_propulsion.py Local/advantage-test-1 python/runs/school-1798485901454086700/latest.pt python/runs/surge-1/latest.pt
.venv\Scripts\python.exe python/rotation_view.py Local/advantage-test-1 Local/advantage-test-1/replay
$env:COLONY_EYE_TEST='Local/optics2'
.venv\Scripts\python.exe -m unittest discover -s python -p 'test_*.py'
~~~
