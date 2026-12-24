# Bringing a pool-raised family into Colony

This is a proposed handoff for a separate exam and training project. [Shell school](SHELL-SCHOOL.md) now demonstrates a narrow transfer with five visual weights. The data format is `{format: "colony-shell-eye-v1", weights: [w0, w1, w2, w3, w4]}`. Each fish gets a separate copy, fresh learning state and no history of interventions. Colony trains these weights locally. A full family controller still needs a common observation and action interface. The pool can work independently of the sea. Keep its training runs, held-out exams and selection code in its own folder.

## First exam

| Task | Paired trials | A useful check |
| --- | --- | --- |
| One sting | Two copies see the same colour once. Only one receives a sting. Both later encounter safe copies of that colour and a distractor. | Does avoidance follow the colour when positions change? Record approaches to both colours so freezing cannot pass. |
| Patch regrowth | Vary the rest interval and swap patch locations and starting headings across seas. Remove food and its immediate cue during the absence. | Require departure. Count food taken after a productive return and time lost on early visits. Compare with a fish that can camp. |
| Reversal | Randomize which colour pays, then reverse it after an unpredictable delay. Include matching trials with no change. | Count choices until recovery and false switches in the unchanged trials. Fixed timers should lose their advantage. |

For each task record the raw payoff, costs, opportunity count and failures. Give a reflex and an oracle the same bodies, action limits and elapsed time. Score 100 × (candidate payoff − reflex payoff) / (oracle payoff − reflex payoff), using paired seed means with higher payoffs better. Leave scores outside 0–100 visible. If the oracle cannot reliably beat the reflex, report an uninformative task and fix it before selecting brains. A single composite can hide a specialist. Keep the task scores.

Use separate worlds for evolution, model selection and final evaluation. Freeze the family before opening held-out seeds. Retest with memory reset, irrelevant cues shuffled and a neutral experience substituted for the sting. Estimate uncertainty across seeds. A result on the tasks used for selection alone says little about transfer.

## Connecting the v53 exam tank

The separate exam starts from [Colony v53](https://github.com/ssullivan/colony/tree/0f48c02f891fcc36663f047eda7a7eaa0b106c0a). Keep that reference fixed for the first comparison. The v54 food web is optional and still loses hunters in some seas.

* Use the gym’s restricted view for both guided experience and free choice. A fresh controller can implement `act(view)` and optionally `watch(view)`. Keep the examiner’s world, true outcomes and object IDs outside the policy. Exchange versioned data for the initial parameters and reconstruct the learner locally.
* Return `{turn, thrust, dive}`. Negative thrust reverses and positive dive points down. The body handles pitch and can override a command during withdrawal. Log the requested movement and the movement that actually happened. Keep the same motor helper and body feedback for controls that use target steering.
* The tank keeps the last movement and contact outside the cloned pond. Call `begin()` for a fresh trial as the current tasks do. For a fork in the middle of a swim, save that history alongside the pond and the private policy state. Test replay by interleaving two unrelated trials and comparing their observations with isolated runs.
* A fixed reserve of 50 still drives [a filtered hunger signal](body.js). Measure that signal during the exam before describing the fish as satiated. Also check whether exact relative motion and elapsed ticks help the patch pilot. Repeat with only the movement feedback and time cues available in the full sea.

## What can travel

* Export a versioned, data-only genome with dimensions, ordered input and output names, weights, activation and state equations, update order, and the mutation rule. Include an example observation sequence and expected motor outputs after each step so we can test a port.
* The inherited part can specify how a fish updates itself. Recurrent state, learned associations, trial scores and the parent's experience start empty in every hatchling. No shared model updates during the sea trial.
* The animal receives only signals available to its body. The simulator and scorer keep world coordinates, tick, patch timers, true food values, the sting table and future changes private. Keep the oracle on the scorer side.
* Useful references are [body signals](body.js), [clock and event traces](fanout.js), [pain](pain.js), [four anemone colours](anemones.js), [patches](grounds.js) and [motor physics](ledges.js). The existing raw inputs do **not** directly expose all cues used by specialist controllers. Check reachability before treating an exam as a test of a network. Do not give an exam fish additional senses just to pass.
* Use named motor commands. The present body turns with signed yaw, uses positive pitch and dive for downward motion and accepts reverse thrust. See [the movement path](pond.js). The port should commit memory once per tick, including when viewed by the inspector. A second read of a decision must be pure. Document any remaining emergency breathing and escape overrides.

## Check the cue path before training

In [the live decision path](pond.js), the first layer gets twelve inputs. They describe food on the left, ahead and right, nearby swimmers on the left and right, hunger, walls on the left, ahead and right, and three chemical channels. The network also receives 24 projected nerve values. These are weighted mixtures of existing sensations, not 24 directly labeled environmental variables. [The temporal brain](integrated.js) uses those same inputs. Current specialist rules can also alter steering later in the tick.

For a colour exam, show two otherwise identical candidates and log what the **candidate policy** receives before contact. Change only the visible colour. If the input stays identical, the policy cannot perform a colour discrimination using that view. Today, the four anemone colours go through the specialist anemone code. A pool policy that reads colour directly needs a matching path before it can be evaluated on this task in the sea. Keep the switch that determines which colour stings private to the environment.

For regrowth, [the feeding grounds](grounds.js) reserve paid food and can miss a release. The scent cue can precede a release. Include a test with immediate scent absent and preserve the animal’s internal timing signals. The current [timing code](fanout.js) includes clock phase, local light and fading traces since recent events. For reversal, keep the pre-switch and post-switch cue distributions matched so an unseen label change cannot leak into the inputs.

## Meet in the real sea

Keep Long lives on. First evaluate the unchanged steering blend and a single controller across the same 24 seas. Repeat **both** with food lessons erased. The same grazer receives the same starting body, energy, role and sensory opportunities at initialization. The rest of its life can change. Hold the web, food supply and predator rules fixed. Treat visual pursuit as a separate reference.

The steering gate requires higher net energy, no increase in harmful bites and no drop in survival. Include meals still in transit when calculating net energy. Record absorbed benefits, harm, births, adult offspring, survival at ticks 900 and 1,800, time in distress and computational cost separately. Keep direct offspring reaching age 180 as the main whole-life fitness outcome. Report the follow-up period and generation depth because slow reproduction can hide a benefit in a fixed window.

For each sea compute the survival change when keeping food lessons under each controller, then subtract the two changes. This directly measures whether steering changes the benefit of memory. Clear the learned food associations after each tick in the erased arms while preserving gut transit, hunger, sensory contact, non-food memories and other fish's separate brains.

Once the single decision rule passes, test the same four conditions on unseen seas with pool-raised families. Then mix families in shared seas with starting locations and labels counterbalanced. Report head-to-head reproduction separately from isolated comparisons. A change in the behavior of one family can change the food and predators faced by the others.

## Why keep the erasure control?

The two v49 pilot exports include the same twelve Long lives seas. The shared control matched on the census series, medians, births, deaths, meals and survival checkpoints. A retrospective paired analysis gives the following survival differences in percentage points. Brackets show descriptive 95% paired t intervals across the twelve seeds.

| Effect | Tick 900 | Tick 1,800 |
| --- | ---: | ---: |
| Keep food lessons with the original steering | +0.27 [−3.43, +3.97] | +2.60 [−1.63, +6.82] |
| Keep food lessons with visual pursuit | +5.47 [+1.83, +9.10] | +3.94 [−0.65, +8.53] |
| Difference in the effect of keeping lessons | +5.20 [+1.43, +8.96] | +1.34 [−5.68, +8.37] |
| Pursuit versus original steering with lessons | +4.66 [+0.66, +8.66] | +0.90 [−4.41, +6.20] |

These are exploratory comparisons across two earlier studies with several outcomes. They motivate the matched test. They do not establish a lasting advantage. The optional [pilot analysis](steering-pilot.cjs) takes the original `life.json` and `followup.jsonl` as its two arguments. Those files are external to this repository.
