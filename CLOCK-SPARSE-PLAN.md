# A clock, event memory and a sparse learner

**First try a direct clock input on its own.** Colony already uses time in decisions. The open question is whether exposing the oscillator to the neural layers on every awake tick helps enough to justify another input. Keep sleep, digestion, danger reflexes and ordinary movement intact. Test on detached copies before changing a saved world.

[v33](README.md#the-sparse-brain--v33) now tests the direct clock pair, the six timing inputs and a separate 512-cell sparse layer in the combined brain. The research prototypes below use different sizes and timer encodings. The live layer represents no event as zero and otherwise uses 1 / (1 + elapsed / 64). Its [wiring and learning method](MUSHROOM-BODY.md) are documented separately.

## The v32 baseline

| Signal | Existing route through the combined swimmer |
|---|---|
| Body clock | [MetaClock](metaclock.js#L22) advances a normalized pair, `mind.x` and `mind.y`. Local light gently adjusts its rate. [Temporal.sleep](temporal.js#L176) uses the phase to modulate the sleep threshold. Changing `temporal.phase` alone has no lasting effect because the pair reconstructs it. `body.phase` is a separate gill animation cycle. |
| Clock to movement | Every eight ticks while awake, [Dreaming](dreaming.js#L151) issues a forecast of a nearby target without an immediate threat 120 ticks later. [Its features](dreaming.js#L74) include the clock pair, two harmonics, light and elapsed time since a nearby target. [Integrated.plan](integrated.js#L55) uses the previous forecast to change thrust with a visible goal and in open water. The planner and later reflexes can alter the result. Thrust affects oxygen demand, effort and future sensations. |
| Local light | [Column.light](column.js#L27) combines ambient illumination, depth and water transmission. It affects sight range, sleep, the forecast and the [vertical fin command](column.js#L87). Other swimmers’ light signals are separate. |
| Neural inputs | [Pond.decide](pond.js#L340) supplies 12 inputs and projected sensory currents to the [deep cortex](cortex.js#L137) and [temporal network](temporal.js#L69). Neither receives the oscillator pair directly. Hunger, pressure, breathing effort, distress, digestion and local water cues already have pathways. |

### What a clock intervention changed

Run `node clock-probe.cjs`. In one unmodified v32 world, seed `clock-inlet` after 191 ticks, 81 awake swimmers had a scored forecast history and were due to issue a forecast. Rotate each animal’s oscillator by half a cycle in a private copy. Compare its decision, commit only its temporal update, then ask again with the rest of the scene fixed. Sleep status differed in 18 comparisons. The other 63 stayed awake for both decisions.

| Test in those 63 swimmers | Number changed |
|---|---:|
| Immediate turn, thrust or dive after reversing the oscillator | 0 |
| Newly issued forecast | 63 |
| Next motor command with that forecast | 56 |
| Next thrust specifically | 50 |
| Next motor command after restoring the original forecast | 0 |
| Vertical fin command alone with ambient light at 0.2 versus 1 | 63 |
| Immediate motor command differing by over 0.01 after reversing only an experimental clock input | 22 |

The last test adds `0.2 × x` and `0.2 × y` to the first two sensory currents in the probe. The real oscillator, sleep and forecast stay fixed. Other change counts use a tolerance of 1e−10. This is a wiring check in one frozen scene. It cannot tell us whether a swimmer picked a better action.

## Three experiments in order

### 1. Give the main brain access to phase

Add a gated projection into the existing sensory currents just before the two neural networks run. Use the committed clock pair available at decision entry and current local light. The normal sleep path still advances the oscillator once. Preserve input widths, existing saves and random streams. Keep preview calls pure. Start with fixed projection weights, then test inherited variation separately.

Compare untouched v32, direct phase alone, light alone, both and both with event memory. Also test a silent projection. Start all copies with identical animals. Preserve the biology of light and the existing indirect clock path in every arm. Rotate the pair supplied **only** to the new sensor by a random fixed offset per animal at evaluation. This preserves oscillator speed and amplitude. Separately scramble phases across ticks as a harsher test. Measure both motor sensitivity and energy, distress, survival and reproductive investment across paired seeds.

### 2. Separate periodic time from events

Give each fish three private timers for its last swallowed meal, sensed threat and adverse digestive onset. Start each at “never.” Reset after a confirmed swallow, after an awake hazard observation and after a sensed rise above the expected decay of nausea. Never read packet value or timers, hazard coordinates, time of day, global tick or future meals. Advance once per living tick through sleep and migration. Use the last committed events at the next decision. Preserve them on save, clear them on memory reset and give offspring empty histories.

In the probe, an unseen event is −1 and an observed event contributes `1 / (1 + elapsed / 60)`. Compare explicit timers with no timers and with the same timers attached to the wrong event types. On held-out seas vary illumination and meal timing independently. Shift the tide relative to the light cycle. A predictable day can otherwise serve as a shortcut for every event.

### 3. Expand sparsely and learn locally

Run `node sparse-probe.cjs --bench`. This standalone prototype uses 48 inputs, six distinct signed connections per expansion cell and the highest-scoring 5% of cells. Wiring stays fixed during life. Offspring copy the wiring with a 1% chance per connection of choosing a fresh input and sign. Each swimmer learns only its own output weights. No learned weights or timers pass to a child.

| Expansion | Active | Input contributions | Bytes for wiring and three readouts | Bytes with 30 readouts |
|---|---:|---:|---:|---:|
| 500 | 25 | 3,000 | 12,000 | 66,000 |
| 1,000 | 50 | 6,000 | 24,000 | 132,000 |

These counts use byte indices and signs and 32-bit readout weights. They exclude temporary buffers, saved tickets and JavaScript overhead. Predicting one outcome needs 25 or 50 active weights. Every projection still evaluates the entire expansion. The probe checks delayed credit, parent isolation and synthetic separation. Its timing is for one head at a time. It has no measured advantage over v32. The current [lifetime learner](plasticity.js) already updates small heads without backpropagation through the recurrent network.

For a combined-brain trial, start with 12 local receptors, 24 sensory currents, two phase coordinates, one local light value, three recencies and six taps from the prior temporal state. Use the currents before adding any duplicate time signals. For the hybrid, freeze the tap locations in advance, for example three GRU and three SSM states. Try a compact GRU, selective SSM, hybrid and a feedforward alternative. For a genuine no-memory control, use raw local observations and zero every input derived from history, including adaptive attention, learned sensory projections and forecast hints. Report timers plus a feedforward learner separately because timers themselves store history.

## Decide using unseen outcomes

- Use the [matched bite guide](BITE-DATA.md) for a first observational comparison. Score before learning on the same encounters and report coverage. Never train a live animal from the observer’s nutritional labels. A visible bite may have no identifiable digestive outcome later.
- During lifetime learning store only the active indices, prediction, head and an internal event token with a bounded trace. Use the swimmer’s delayed digestive sensation and its existing attribution rule. Skip uncertain overlaps or test fractional credit separately. Always score the saved prediction before updating the current readout. Do not transfer a label to whichever cells happen to be active when digestion finishes.
- Compare with current taste memory and a linear readout on the same features. Report Brier score and accuracy by food class, before and after reversals. Also report update time, inference time including winner selection, total time per living tick and peak memory. Verify on a phone. Use the seed as the unit of uncertainty.
- Before attributing a steering benefit to a particular input, test the clock and timer controls in independent paired worlds. The [food experiment](FOOD-ORACLE.md) separates the value of food information from the controller’s ability to act on it.
