# A world model for Colony

**The first question is whether a swimmer can tell when sweeping will be worth the effort.** Predicting the effects of its actions on the reef gives it a reason to remember earlier visits and anticipate other animals. The longer goal is to plan a route, change the environment and revise the plan when conditions change.

## What is already running

[v31](https://ssullivan.github.io/colony/#imagine) compares the effects of continuing, easing off and rising. A grazer can also sweep loose grains from the seabed or a kelp canopy. In [the first study](README.md#the-imagining-mind--v31) many sweeps came from exploration. Other animals ate 128 of 1,852 recovered particles. A useful predictor should distinguish a good opportunity from one that mostly feeds a neighbor.

The model predicts five future sensations directly from a short movement and the swimmer’s current sensory features. It uses the idea of predicting endpoints from [Direct Prediction World Model](https://arxiv.org/abs/2608.07420) and measurements from [Learning to Act by Predicting the Future](https://arxiv.org/abs/1611.01779). Its movements are fixed. It has no learned representation of longer action sequences yet. The live learner never sees fork results.

## 1. Make predictions trustworthy

**Next implementation.** Give each animal a small record of forecast errors by action, sensation and horizon. Save each forecast before the outcome. Compare its squared error with predicting no change, using only earlier observations to decide how much influence a new prediction gets. Start conservatively, shrink sparse estimates toward the short forecast and retain occasional exploratory movements. Report how often the swimmer trusts each horizon.

Keep the inherited sensory network fixed during this update. Try a bounded replay buffer of recent experiences during sleep, alongside the existing sleep system. [JEPA-TTT](https://arxiv.org/abs/2610.00722) motivates adapting a predictor across changing conditions. Colony can test that idea on body sensations without training a visual encoder.

**Test.** Compare eight ticks alone, the current three horizons, error-weighted horizons and error weighting with replay. Test after a reversal of flow, a change in food chemistry and a crossing into the darker basin. Keep an unchanging-sensation baseline for every observation. Compare recovery time and prediction errors separately by horizon, including rare danger and distress events. Advance longer forecasts into steering only where they improve choices on fresh seeds. The first three-horizon study missed even the no-change baseline on average.

## 2. Predict changes to the reef

**What happens if I sweep here?** Add contact history, the fading contrast of visible landmarks, nearby movement, the current’s direction and the last fin stroke to the predictor. Forecast what the animal will sense next.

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
- Include a direct cost comparison on a physical phone. Measure memory per resident and median and 95th-percentile tick and frame times for the same population and seed. Prefer infrequent planning and bounded histories. Preserve simulation fidelity when display quality changes.
- Put each change behind a comparison mode in the combined brain. Retain earlier saves and keep the old policy available. Expose predictions, subsequent observations and uncertainty in Four futures.
- Treat this as evidence about anticipation, learning and control. These tests cannot establish subjective experience.
