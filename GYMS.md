# Training tanks · v92

[Shell writing](https://ssullivan.github.io/colony/gyms.html#shell) · [Listening](https://ssullivan.github.io/colony/gyms.html#calls) · [Hunting](https://ssullivan.github.io/colony/gyms.html#hunt) · [Attention](https://ssullivan.github.io/colony/gyms.html#memory)

Each tank runs a small controlled exercise. Only the active tank plays. The page uses a single 2D canvas, a cached seabed and up to 30 frames per second. It never loads the five-basin simulation or the pond's storage code. Phone and desktop layouts were checked in Chromium. Hardware frame rates will vary.

Drag the scrubber to inspect a decision. **Step** finishes the current trial and pauses. The batch button runs additional trials without playing each swim. Switch tanks to retain each session in the open tab. Reset starts the same seed again. Reloading clears the practice sessions. **Compare** pauses and tests copies on 32 matched encounters without changing their weights or the active tank.

## A message that outlasts its writer

Two shells sit eleven units either side of a midpoint. A third is available nearby. Only the writer experiences the initial meal or threat. Its [private policy](shell-writer.js) uses 12 weights to choose one of five drop distances or leave the shell alone. No output is labeled food, danger, row or triangle. A shared motor routine carries out the choice using water drag, mouth contact, carrying, release and settling. The writer swims out of the tank.

The reader arrives with hearing muted. Its view comes from the ordinary shell scan. The exercise schedules an open kelp gate, and the starting side is independent of the message. The [v91 reader](LISTENING.md) sees the rounded geometry and can recognize a row, a triangle or neither. Its first approach or avoidance goal is scored. The swimming animation continues that heading. No choice scores zero.

Only then does the exercise reveal a sensory outcome to the reader, including on trials when it turned away. After the 24-stroke learning window, the writer receives +1 for success, −1 for a wrong answer or −0.35 for no choice, minus 0.04 for placement. A policy gradient updates only its own weights. This team reward is supplied by the gym. There is no shared brain.

### Frozen tests

[48 pairs](gyms-results.json) trained for 96 encounters each. Correct choices rose from 330/1,152 in the first 24 trials per pair to 892/1,152 in the last 24. Each frozen pair then faced 64 matched probes on a separate part of its random stream.

| Intervention | Correct / 3,072 | Chose a direction |
| --- | ---: | ---: |
| Trained pair | 2,460 | 2,637 |
| Opposite information given to writer | 182 | 2,635 |
| Reset writer's weights | 992 | 1,981 |
| Remove third shell | 0 | 0 |
| Erase reader's associations | 0 | 0 |

At training end 25 pairs had a positive row and negative triangle association above threshold. Another 16 had the opposite mapping. Seven lacked two confident opposing values. These are 48 independent training runs with repeated tests. The placement choices carry information, and different pairs can develop different conventions. The shelf, two base shells, shape detectors, cooperative reward and carrying routine are provided. The experiment cannot show that fish spontaneously invent writing or leave useful marks in an open sea. Writing stays in the gym.

## Listening and hunting

The listening tank presents the same acoustic band from two different callers. It uses real reception and delayed social learning. The assigned meaning of each caller varies by seed. Try exchanging the callers while holding the outcomes fixed. The hunting tank uses the [four-stroke range](HUNTING.md) with the recent-return baseline introduced in [v91](LISTENING.md). Its target follows a scripted crossing. The closest sampled gap determines contact. The comparison resets the hunter's tactic and aim weights.

## Attention over experience

The [event circuit](event-brain.js) has a learned 32-dimensional embedding, two causal Transformer blocks with four eight-dimensional heads apiece, width-64 feed-forward layers and a 32-observation cache. Each head has a different fixed bias over event age. Attention weights show how much that head mixed in from each cached value. A bright cell alone does not establish causal importance.

A newly observed vector supplies eight targets for the previous forecast. Online clipped stochastic gradient descent trains the embedding, attention projections, feed-forward layers and fused output. Earlier cached keys and values are detached. Persistent learning is private to each fish. Sleep clears short-term context, and turning memory off resets this circuit. Offspring begin with an independent initialization. The new circuit does not yet evolve its architecture.

### Delayed flash test

A light flashes, the water darkens and a start cue prompts a choice. Food appears last. The two colours have opposite food sides, assigned by seed. The isolated Transformer predicts the next sensory vector. At the start cue, the larger of two predicted food signals sets the turn. The gym provides the trial phases and clamps unrelated channels, including hybrid state. The heat map shows attention at the decision, before food appears.

Across [12 trained networks](event-results.json) with 384 practice trials each, frozen probes gave the following counts.

| Probe | Correct / 768 |
| --- | ---: |
| Intact context | 768 |
| Clear context just before the choice | 387 |
| Hide the light | 385 |
| Exchange the colours | 0 |

Each network faces 64 repeated probes with just two possible cues. This measures learned use of a short delay. A simple memory could solve it. It does not demonstrate superiority over the GRU or SSM.

### Combined sea

In **Set up a pond**, choose **Combined** and **Event Transformer**. Start with **Learn and forecast only** and **63 · Smaller schools**. Inspect an individual to see its context length, update count and forecast error against persistence. **Forecast and steer** permits small adjustments to movement and chemical output when recent predictions beat persistence. The original recurrent, state-space, sparse, communication and safety systems remain active.

The sea samples one observation every fourth awake stroke and fuses the event representation with selected GRU and SSM activations. Targets are three food signals, danger, breath, hunger, received call presence and discomfort. The supervised target is the next sampled observation. Persistence repeats the previous observation.

One exploratory 63-founder, 240-tick run alternated full-sea measurements on a shared machine. Timing excludes the first 24 ticks. Mean squared error covers 3,342 forecast pairs from surviving fish per enabled condition.

| Mode | Mean ms/tick | Forecast error | Persistence error | Changed motor commands |
| --- | ---: | ---: | ---: | ---: |
| Off | 81.32 | — | — | 0 |
| Forecast only | 89.88 | 0.0440 | 0.0287 | 0 |
| Forecast and steer | 88.15 | 0.0438 | 0.0284 | 1,678 |

All three runs ended with 62 fish. The new predictor cost time and lost to persistence on average. A changed command need not be a better one. The option defaults to off.

## Reproduce

Run from the repository with Node. The browser check also requires Playwright and Chromium.

```sh
node gyms-check.cjs
node event-check.cjs
node event-study.cjs
node event-bench.cjs
node gyms-browser.cjs
```

The first and third commands rerun the saved experiments. Use `--record` with either to replace its results file. The gym and timing seeds are independent of the school's sealed tests.
