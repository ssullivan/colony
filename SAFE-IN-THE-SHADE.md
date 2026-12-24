# Safe in the Shade · v52

[Try the light test](https://ssullivan.github.io/colony/#safety) · [Tank data](safety-control.json) · [Open-water data](safety-results.json)

**Can a grazer learn that an approach is safe here and dangerous elsewhere?** In the tank, yes, when the settings look different enough. In the open sea the same swimmer rarely reappeared under very different lighting. Using light brought no clear survival advantage. The new steering rules are optional.

## What to try

In the [previous experiment](THE-APPROACHING-SHADOW.md) mistakes clustered around similar markings. A first check with 93 grazers showed that the existing brain could correct a four-spot lookalike after two quiet passes of that fixed pair. If all five spots matched, the two quiet passes also removed the dodge for the original pattern. We held the spots identical for this experiment.

1. Set **Safe passes** to zero. A copy of your grazer has seen one approach followed by a close alarm in sunlight. The same apparent approach now makes it dodge in both light settings.
2. Add quiet encounters in shade. With **Both memories use light**, two passes suffice for the example on the page. The copy stays in shade and dodges in sunlight. White marks the 0.15 threshold.
3. Under **Inside the memory**, silence safety. The shaded warning comes back. Restore both signals and silence the alarm instead. The warning drops in both settings.
4. With both signals active, **Move alarm to shade**. Now all lessons came in shade. Both test approaches pass quietly.
5. Repeat with **Only safety uses light**. Moving the alarm has no effect. This brain learned where it was safe and applied its alarm everywhere. The same apparent success on the original trial had a different cause.

Both probes use harmless bodies and fresh copies of the trained observer. The warning is the early motor decision the grazer would make. Its route is prescribed during training. No lesson or test changes the live sea. The fixed demonstration uses light readings 0.18 and 0.06 and one bearing. The controlled study below uses a distribution of readings.

## Two memories in one brain

[Safety](safety.js) uses the [existing silhouette circuit](shadows.js). An approaching shape supplies the same quantized size, growth, bearing and visible patches as v51. The same 26 active cells out of 512 address two sets of weights. One adds an alarm and the other inhibits it. The original visual learner continues in parallel to permit comparison.

A grazer already senses [local light](column.js). It varies with day, basin illumination, depth and transmission through algae and suspended debris. The new circuit receives this sensation directly. It has no access to a basin label, depth, coordinates, ID, role or future outcome. The light map in the lab is for the human observer. It shows a vertical slice at the grazer’s position, horizontally centered on the fish, with the sea grid’s coarse solid cells and intersecting ledges.

The model maps light through two overlapping responses. Let L be local light and u be a number between zero and one.

```text
u         = clamp(log(max(0.03, L) / 0.03) / log(12), 0, 1)
response  = [cos(πu / 2), sin(πu / 2)]
warning   = clamp(motion + alarm − safety, 0, 1)
```

For each context-dependent signal, take the dot product of the response with the dim and bright weights on each winning cell and average over the winners. The two responses have unit squared length. An update transfers fully at identical light, partly at intermediate light and negligibly between opposite endpoints. This generalization rule is engineered. The grazer learns the weights during its own life.

Every eight ticks a calm observer can start a forecast. As in v51, any close hunter alarm on the next eight ticks sets the target to one. A resolved window without an alarm gives zero. This is an imperfect teacher. A bystander can get blamed for another animal’s approach. A successful early dodge can also prevent an alarm.

* Store the active cells and **light at issue**. Predict before processing any lesson due that tick. At settlement, recompute the warning with current weights and the saved cues.
* Multiply the remaining error by 0.48. An alarm strengthens the alarm channel. A quiet outcome strengthens inhibition. Each update uses the saved response as its direction. Weights lie between zero and one. If the alarm weights saturate, unused positive correction can release inhibition.
* Sleep, migration and rule changes drop incomplete lessons. Frozen learning stops updates. Offspring inherit the ordinary mutable visual wiring and start with blank learned outputs. A full pair of light-dependent signals adds up to 2,048 weights per grazer, allocated as needed. There are still 512 expansion cells. The simulation charges ordinary movement costs and no new processing fee.

Choose **Learn both in light** and **Apply to all basins** to steer in the live Combined sea. Hunters, evasion, memory, forecasting and reinforcement must be enabled. **Watch light** silently learns the safety-only variant. **Learn safety in light** and **Reverse light at recall** use that same memory, the latter replacing u with 1 − u during the decision. **Ignore light** keeps separate alarm and safety weights with a constant response. Switching to a different representation clears the context weights. **Off** clears all silhouette memories and remains the default.

## Controlled encounters

The [tank study](safety-control.cjs) sampled the light at each founding grazer’s initial position and at the position of the grazer 13 places ahead in the same basin’s grazer list, wrapping around. Every position contributed once to each role. The two samples need not differ. The [trial](safety-trial.js) isolated light by holding the early retinal image, velocity, detection range and approach angle fixed. A hunter triggered the actual close alarm after issue. A harmless swimmer with identical markings supplied four subsequent quiet lessons.

For each pair we probed once in each setting. A **split** means dodging only in the first setting. The moved control changed the alarm lesson to the second setting while retaining the same tests. An additional test reversed the bearing of both probes from +0.38 to −0.38 radians. All rows used the same 1,116 observers across 12 seeds.

| Training or intervention | Split | Stay in both | Split from opposite bearing |
| --- | ---: | ---: | ---: |
| Original v51 | 0 | 1,116 | 0 |
| Separate signals, ignore light | 0 | 1,116 | 0 |
| Only safety uses light | 271 | 845 | 246 |
| Only safety, moved alarm | 271 | 845 | 246 |
| Both signals use light | **422** | 694 | **413** |
| Both signals, moved alarm | 0 | 1,116 | 0 |
| Both signals, quiet lessons alternating between settings | 0 | 1,116 | 0 |
| Both signals, silence safety at test | 2 | 0 | 3 |
| Both signals, silence alarm at test | 0 | 1,116 | 0 |

Silencing safety made 1,114 observers dodge in both settings. With the full model, splits occurred in 0 of 574 pairs with a light response gap below 0.25, 230 of 350 with a gap from 0.25 to below 0.50, and all 192 with gaps of at least 0.50. The controlled distinction depends strongly on the chosen light tuning, stimulus and threshold. The opposite-bearing test changes the visual code. It gives limited evidence of transfer to a new approach.

The safety-only control motivated the second model. We compared them on the same seeds, so the result is exploratory. The test demonstrates a context-sensitive response in a designed learning circuit. It cannot establish that a particular individual is recognized or that a fish experiences subjective fear.

## Open water

The [sea study](safety-study.cjs) ran 12 new seeds, `renewal-0` through `renewal-11`, for one 400-tick daylight cycle in three connected basins. Each started with 93 grazers and 15 hunters using matching fin taps and learned feeding patience. Six rules per seed gave 72 trajectories.

### Forecasts on the same swims

The watch arm made no early dodges. Each forecast was recorded before feedback, including the alternative readouts. Silent learners received the same settled observations. Of 41,773 forecasts, 39,729 completed and 600 preceded an alarm. A death or interruption before settlement contributed no label. These scores include all completed visual windows. The [earlier study](THE-APPROACHING-SHADOW.md) also required a matched personal forecast, so its percentages use a different denominator.

| Rule | Alarms caught | False warnings during calm | Mean squared error |
| --- | ---: | ---: | ---: |
| Original v51 | 27.51% | 5.36% | .016373 |
| Separate signals, ignore light | 25.98% | 4.78% | .016125 |
| Only safety uses light | 27.37% | 5.10% | .016259 |
| Both signals use light | 26.57% | 4.95% | .016178 |
| Both signals, reverse light at recall | 25.98% | 5.36% | .016325 |

Rates use the same threshold of 0.15, before other motor priorities. Each sea receives equal weight. Compared with v51, using both signals reduced error by 0.000194, with an approximate 95% paired interval of [0.000133, 0.000256] for the reduction. **Separating the signals and ignoring light scored slightly better still.** A gain over v51 alone would have been weak evidence for learning the context.

A silhouette appeared in 20,762 windows. In 14,734 the observer had a previous completed lesson with the same resolved pattern. Only **294** had a light response at least 0.50 away from the last such lesson, and just **eight** of those led to an alarm. Both the paired and pooled models caught four of those eight. Repeated patterns can be different fish or consecutive views of the same one. These are windows, not independent reunions.

### Free swimming

Here each rule could change the future. Founders that died contributed zero remaining energy. Dodge counts refer to early strokes per founder. The reverse-light arm uses the safety-only variant.

| Rule | Early strokes | Remaining energy | Alive |
| --- | ---: | ---: | ---: |
| Watch | 0 | 44.08 | 75.09% |
| Original v51 | 0.727 | 43.48 | 72.85% |
| Separate signals, ignore light | 0.679 | 42.96 | 72.94% |
| Only safety uses light | 0.701 | 43.20 | 73.30% |
| Safety only, reverse light at recall | 0.909 | 43.13 | 73.21% |
| Both signals use light | 0.671 | 43.46 | 73.30% |

Survival with both signals differed from watch by **−1.79 percentage points** [−3.71, +0.13], from v51 by +0.45 [−0.54, +1.43] and from ignoring light by +0.36 [−0.17, +0.89]. The intervals use a Student t multiplier of 2.201 over the 12 paired seed differences, with no adjustment for multiple comparisons. Survival harm remains possible.

The next environmental test should create repeated crossings between sunlit feeding patches and sheltered water. Before changing the brains again, measure whether a fish that knows the local hazard rule can actually improve survival there.

## Reproduce

Run from the repository root with Node. The report reads the committed JSON. Playwright with Chromium is optional for browser checks. Supply a served URL for the interactive result tables. The last two commands regenerate the datasets.

```sh
node shadows.cjs
node safety.cjs
node safety-report.cjs
node safety-browser.cjs
node safety-control.cjs > safety-control.json
node safety-study.cjs > safety-results.json
```
