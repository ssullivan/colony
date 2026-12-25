# A Mind of Its Own · v84

[Try the weight swap](https://ssullivan.github.io/colony/#synapses). Choose **Taste only** and **Copy twin**. Watch the swimmer accept a meal it would previously have spat out. The other two readouts stay fixed.

## What the twins learned

Two copies of one combined newborn receive opposite experiences. We change only selected weights in a fresh copy of the first fish. The controls hold the body, waking forecast weights, cue, caller, food sample, hunger and random streams fixed. Each measurement starts over. The pond never takes part.

| Test at seed 84 | Original | Erase | Copy twin |
| --- | ---: | ---: | ---: |
| Safe food forecast after sleep | 9.49% | 16.00% | 50.59% |
| Turn bias toward the caller | −0.111 | 0 | +0.138 |
| Meal score | −0.725 | +0.104 | +0.736 |
| Reaction | Spit out | Swallow | Swallow |

- **Dreams.** The network receives 24 scored presentations of one cue. For one twin the cue predicts no safe food, for the other it predicts safe food. We measure the candidate forecast after one generated rehearsal, with variations disabled. Erasure leaves the initial forecast. In the pond the sleeping candidate rehearses variations and must beat the current rule on later waking observations before it can take over.
- **Social trust.** One sound is followed by 24 ticks of danger or a meal during that window. The test measures the social contribution to turning with the caller to the side. A separate test transplants just the voice weights. The fish turns toward that caller even though the sound channel alone still predicts trouble.
- **Taste.** The gut digests a mild sample with energy −24 or +24. The experiment waits 129 ticks, past the attribution window. It then tests the scent-conditioned coating network with background scent 0.25, hunger 0.1 and a neutral approach forecast. A score below −0.086 triggers rejection. This isolates one decision within a longer feeding process.

Across 24 deterministic newborn seeds (84 through 107), each intervention changed only its selected readouts. Each twin transfer reversed the direction of the response relative to erasure for the forecasts and steering, and reversed the meal choice relative to the original. These are controlled tests of the mechanism. They do not estimate survival, reproduction or general intelligence in the open sea.

## Where the lesson lives

| Circuit | Learned weights | Brief signals used during learning |
| --- | --- | --- |
| [Dreams](dreaming.js) | Up to 12 competing sensory patterns, safe outcome probabilities, activation biases and recurrent transitions | Forecasts waiting 120 ticks for a label and the previous active neuron |
| [Trust](social.js) and [social forecasts](expectations.js) | Four active voice inputs out of 128, six signal channels and readouts for familiarity, reward, food, threat and breathing | One pending encounter for 24 awake ticks |
| [Taste](digestion.js) and [contact](tasting.js) | Signed eight-input projections for flavor, pressure, bitterness and temporary inhibition | Bite eligibility for at most 128 ticks and a shared decay clock |
| [Scent](plumes.js) and [coatings](waters.js) | Eight adaptive scent neurons and 13 overlapping background scent responses with a pooled control | Receptor activity from the bite while gut feedback is pending |

Dreams generate 16 steps from learned transitions. A second test teaches an alternating sequence. Erasing only the recurrent links breaks the order. Generated sequences can miss rare experiences or recombine familiar ones. Voice projections can overlap, so a stranger can seem familiar. Scent learning generalizes to nearby water and can confuse similar habitats.

Each newborn gets private blank learning weights. The social viewer probes living signatures from outside the simulation. The fish only receives signatures on detected pulses. The recent bite displays, generated dream strip and last social score are held outside the saved fish. The displays start empty after reload. Physical stomach contents, delayed learning signals, recurrent activity and unrelated systems such as pain memories still have their own state.

Opening a v83 pond retains the swimmers, bodies and navigation. The old replay lists, caller records and taste tables are discarded. Their replacement circuits start empty. Previously published experiments on those systems describe the versions that produced them.

For the free-swimming comparison, see [survival and adult offspring in 24 matched seas](FITNESS.md).

## Reproduce

Run `node synapse-check.cjs` for the paired interventions, newborn isolation, reload, odor generalization and transition tests. The [test chamber](synapse-trial.js) is shared with the browser. Run `node synapse-browser.cjs` with Playwright and Chromium for the controls and inspectors. The independent subsystem checks include `dream.cjs`, `social-brain.cjs`, `sea.cjs`, `digestion.cjs`, `tasting.cjs`, `plumes.cjs`, `relearning.cjs`, `fanout.cjs` and `reef.cjs`.
