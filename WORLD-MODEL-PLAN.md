# A world model for Colony

**The first question is whether a swimmer can tell when sweeping will be worth the effort.** Predicting the effects of its actions on the reef gives it a reason to remember earlier visits and anticipate other animals. The longer goal is to plan a route, change the environment and revise the plan when conditions change.

## What is already running

[v41 · The Personal World Model](PERSONAL-WORLD.md) adds per-animal forecasts over eight strokes, a shared change model with movement-specific corrections, and a separate delayed gut prediction. Its danger window stays open after a reflex. New Combined worlds collect forecasts without changing the existing steering policy. The [recorded comparisons](https://ssullivan.github.io/colony/#future) include 24 disagreements from eight fresh seas. Prediction improved on carrying the present sensation forward. Eighteen steering comparisons tied. In twelve of those ties, the fish felt a different pressure. Longer follow-up and actions with lasting consequences remain priorities.

[v31](https://ssullivan.github.io/colony/#imagine) compares the effects of continuing, easing off and rising. A grazer can also sweep loose grains from the seabed or a kelp canopy. In [the first study](README.md#the-imagining-mind--v31) many sweeps came from exploration. Other animals ate 128 of 1,852 recovered particles. A useful predictor should distinguish a good opportunity from one that mostly feeds a neighbor.

The model predicts five future sensations directly from a short movement and the swimmer’s current sensory features. It uses the idea of predicting endpoints from [Direct Prediction World Model](https://arxiv.org/abs/2608.07420) and measurements from [Learning to Act by Predicting the Future](https://arxiv.org/abs/1611.01779). Its movements are fixed. It has no learned representation of longer action sequences yet. The live learner never sees fork results.

## Before adding another brain layer

[The food oracle study](FOOD-ORACLE.md) asks how much useful information the current sea leaves on the table. Run the same test before promoting a new capability. Give an observer-controlled swimmer privileged information in a copy, compare with the same controller using shuffled information, then check whether an inexpensive direct controller can make use of it. Keep the ordinary brain as an independent baseline. A large gap justifies a learning problem. If even the informed controller cannot profit, change the stakes or drop the task.

The first linked problem is **investigate, remember and return**.

1. Measure usable learning time. Randomize temporary juvenile protection, survival costs and longer spacing between births separately. The age cap is 6,000 ticks. The short pilot had a median age at death of 390 ticks and a median of three bites among deaths. Track complete birth cohorts, first and tenth meals, time to first offspring, predators and deaths from starvation. Count survivors as censored. A higher age limit alone may change very little.
2. Give the existing four-contact attention system distinct local objects before it compresses them into directional signals. Track apparent food type, bearing, rough distance, relative motion and time since sight. Compare against shuffled associations and the same inputs collapsed into three receptors. Let the combination of object memory and learned taste compete with both components alone.
3. Give a fish the option to sample a particle at a cost, keep it or spit it out. First test perfect taste at the same cost. Limit repeat samples of the same particle and let rivals take abandoned food. Once sensing pays, replace the oracle with a noisy flavor and delayed digestion. Measure the improvement over a rule that samples equally often at random.
4. Mark a partly buried patch with a stable landmark. A visit should yield a clue that remains useful after the fish loses sight of the area. Test whether it returns after a delay, and whether switching landmarks, moving the cache or erasing the last visit changes the result. Compare with a fish that knows where the cache is, then one that also knows when it replenishes. Retain the sham sweep below.

A final test should hide the patch again, change the chemistry or introduce an interceptor on fresh seeds. Withhold those seeds from training. A useful model should let a swimmer choose when a visit is worth the trip and change its plan when the evidence changes.

## 1. Make predictions trustworthy

**First implementation · [v32](https://ssullivan.github.io/colony/#trust).** Each swimmer saves its forecasts before moving. At each horizon and for each sensation, it learns how much to rely on its movement model, recent trends and no change. Sparse observations favor no change, with stronger regularization for distant forecasts. An optional sleep pass revisits up to 12 experienced outcomes. [JEPA-TTT](https://arxiv.org/abs/2610.00722) motivated adapting a predictor during use. Colony does this with a small movement predictor on body sensations and leaves the inherited sensory network intact.

**Evidence so far.** [The study](README.md#a-sense-of-doubt--v32) compares eight-tick steering with three horizons, with and without calibration, and measures the additional effect of sleep replay. It groups errors around changes of tide, food chemistry and basin. In separate paired decisions, the calibrated movement reduced discomfort in eight of 18 complete comparisons. Four other pairs lost an animal and two had an interruption. A better prediction of the chosen action can still put the alternatives in the wrong order.

**Two fixes tested in the v41 eight-stroke model.** A recent trend beat the calibrated average at all three horizons. Use that common trend as a starting point, then learn only the extra change produced by each movement. Keep forecasting danger after an interruption. Score whether a threat was sensed before the action ended, using the animal’s actual alarm and recording loss of observation separately. Danger currently screens out its own training examples at eight ticks.

**Next decision.** Test whether a forecast can rank actions before giving it more steering authority. Measure regret, the excess discomfort of the chosen action over the best completed alternative from that start. Keep deaths and interrupted choices visible. Compare short and long forecasts on the same interventions with matched costs. Estimate recovery time in controlled changes with the same animals. The current two windows sample different survivors. Include rare danger and distress episodes separately so a model that always predicts safety cannot pass on average error alone.

## 2. Predict changes to the reef

**Next implementation · What happens if I sweep here?** Add contact history, the fading contrast of visible landmarks, nearby movement, the current’s direction and the last fin stroke to the predictor. Forecast what the animal will sense next.

| Question | Teaching signal available to the swimmer | Independent check for the observer |
| --- | --- | --- |
| Did the sweep disturb the patch? | Change in grain contact and landmark contrast | Actual sediment displacement and cloud lifetime |
| Will I reach a meal? | A bite, then delayed relief or nausea | Released particle, eventual eater and absorption |
| Could another animal get there first? | A visible approach, feeding movement or disappearing morsel | Identity of the eater, including unseen interceptions |
| Is it worth coming back? | Contact and feeding success when the animal returns | True depletion and replenishment of the visited patch |

A lost view is an unknown outcome. Do not turn an unseen meal into a negative training label. Show uncertain predictions in the inspector. Keep the true food cache, optical field, coordinates and animal IDs in observer tools. A swimmer can learn associations between its sensations and actions without receiving an answer from the simulator.

Start with a small action-specific linear predictor. Compare it with a shared transition matrix plus low-rank action corrections, inspired by [Bilinear World Models](https://arxiv.org/abs/2609.36305). The shared part should capture ambient changes such as drift. The correction should capture what the fin stroke added.

**Test.** In independent forks, compare the same opportunity with normal swimming, a real sweep and a sham stroke that spends the same energy and changes thrust without lifting sediment. Match the frequency of sweeps in an additional random control. Separate successful recoveries, interception, hunger, escape and respiratory cost. The current exploration control sweeps less often. Its results alone cannot tell us how well the animal times its choices.

## 3. Combine actions into plans

**Can I sweep, wait for the cloud to drift, then return?** Use the existing place memory to propose a few destinations. Learn short sequences from successful and unsuccessful trips, such as approach, sweep and turn back. [Te-LAWM](https://arxiv.org/abs/2612.20272) motivates learning temporal abstractions. [Decouple to Plan, Recouple to Control](https://arxiv.org/abs/2612.37544) motivates checking proposed routes against what the local controller can actually reach.

Evaluate at most a few alternatives at a decision boundary. Execute just the first movement, sense again and revise. Keep the original reflexes available at every tick. Disagreement between forecasts should favor a shorter commitment. Keep the full simulator and cloned worlds outside the animal’s planning loop.

**Test.** Move a food patch, obstruct a familiar route and reverse the tide on unseen seeds. Compare a reactive swimmer, a one-movement planner and a sequence planner with matched sensing, energy and computation. Look for successful returns after the change, including detours, and measure the time and breathing cost per recovered meal. Test whether removing remembered consequences changes the behavior.

## How to judge the work

- Use new seeds and fresh intervention times for confirmation. Keep tuning worlds and test worlds separate. Pair the same starting worlds across policies. Report differences and uncertainty across seeds, with the seed as the unit of replication.
- Keep a predictor-only control. Measure accuracy, decisions in cloned worlds, and births and survival in free swimming separately. Report missed opportunities, deaths and interruptions before comparing surviving copies.
- Use **? → How fast is this device?** for a local 120-frame timing sample. A matched comparison on a physical phone is still needed. Measure memory per resident and median and 95th-percentile tick and frame times for the same population and seed. Prefer infrequent planning and bounded histories. Preserve simulation fidelity when display quality changes.
- Put each change behind a comparison mode in the combined brain. Retain earlier saves and keep the old policy available. Expose predictions, subsequent observations and uncertainty in Four futures.
- Treat this as evidence about anticipation, learning and control. These tests cannot establish subjective experience.
