# The emergence of language · v87–89

[Open the Signal Observatory](https://ssullivan.github.io/colony/?lab=voices) · [Decoder results](voices/results.json) · [Playback records](voices/playback.json)

**What we can say so far** is that a received signal can change the next motor command. We have yet to demonstrate a shared vocabulary. In safe water, calls from senders that had just detected a predator elicited responses. The same senders' comparison calls also elicited responses.

## Listen · v87

Choose 36 founders in a single closed basin, or 63 or 108 across five linked basins. **Copy my pond** runs a separate simulation from the last compatible local save. Only the selected basin is recorded. Nothing is written back. Switching populations or basins resets the recorder. The phone layout and the default desktop view both start with 36 fish.

Select a chemical and depth. The overhead map shows concentration in the actual six-channel field. All depths takes the maximum in each vertical column. Sound rings show the projected outer wave radius. Flashes mark sources. The simulation resolves each receiver's distance, pulse duration, line of sight and light attenuation in 3D. The diagram joins recorded positions and can draw a long line across a wrapping edge.

Select a timeline mark or recent transmission to pause. Filter by sender or medium. **Calls near a predator** keeps up to 12 recent sound and light pulses emitted when a grazer sensed a nearby hunter. This describes circumstances at launch. Calling these signals warnings would require more evidence.

The recorder retains 2,048 transmissions and 4,096 observation windows. A chemical record represents the strongest secretion above 0.1 from that swimmer on one stroke. Its full blend is included in the download. For a chemical reception we remove that component of the new dose, retaining other doses, saturation and the prior field. This works only for an unmixed increment in the same voxel on the next tick. Old, dispersed trails have no identifiable caller.

For each pulse we score a fish's first reception above 0.01. We repeat the same decision with that pulse withheld, including every other available signal. A change of at least 0.001 in turn, thrust or dive counts. The display counts thrust increases over 0.01 and turn changes over 0.01 away from the recorded source. These can overlap. The study excludes the last 16 ticks of launches to allow propagation.

| Medium | Recorded transmissions | First receptions | Commands changed |
| --- | ---: | ---: | ---: |
| Chemical | 130,491 | 2,613 | 950 |
| Sound | 1,898 | 12,000 | 7,096 |
| Light | 2,245 | 1,885 | 1,020 |

One signal can reach multiple fish. The numbers are event counts, with many observations per swimmer. Earlier v21 experiments muted entire media and used a different denominator.

## Decode · v88

Choose **Train on this recording**. The browser trains observers in a worker using a snapshot. Local file mode uses the same models on the main thread. The live holdout consists of grazers whose ID is divisible by four. It tests new senders in the same sea. A sender's relatives can be in training. The independent study below holds out entire seas.

Every four strokes, each grazer contributes the preceding four observations including the current stroke. Each observation contains six emitted chemical intensities, three sound and three light powers, six local chemical readings, two normalized pulse durations and a clipped time since the previous pulse. Silence is included. The decoder receives no caller ID, position or body measurements as inputs. Labels describe sender context on the last stroke. They are visible food strength above 0.1, a detected threat within 72 units, hunger above 0.5, peak skin discomfort above 0.05, breathing effort above 0.5, active gestation and body distress above 0.12. These proxies measure current sensations and state. They cannot establish intent.

The linear observer uses the current stroke. A ten-unit tanh recurrent model learns through four strokes. Attention learns one query and four position biases to pool the same sequence. Each predicts seven independent probabilities. All three use five passes of stochastic gradient descent. The reference is the training prevalence with one pseudo-observation of each class. Learned weights stay in the observer.

### Generalization across seas

Twelve 640-tick runs used closed Sunlit Reefs from the v86 setup. Seas 1–8 supplied 23,335 training examples. Seas 9–12 supplied 11,381 test examples. Lower mean squared probability error is better.

| Context | Positive tests | Base rate | Linear | Recurrent | Attention |
| --- | ---: | ---: | ---: | ---: | ---: |
| Visible food | 4,245 | .23574 | .23550 | .23731 | .23571 |
| Predator near | 54 | .00473 | .00476 | .00479 | .00477 |
| Hungry | 4,255 | .23442 | .23768 | .23314 | .23782 |
| Skin pain | 243 | .02096 | .02096 | .02098 | .02100 |
| Air hunger | 3,552 | .21511 | .21660 | .22112 | .21658 |
| Gestating | 312 | .02676 | .02689 | .02715 | .02692 |
| Environmental stress | 318 | .02721 | .02764 | .02804 | .02767 |

The recurrent model showed a small descriptive gain on hunger. The linear model showed an even smaller gain on visible food. Only four test seas contributed, and nearby predator detections were rare. The pooled errors provide no strong evidence of a common code. The observer could also infer context from shared local water conditions.

## Intervene · v89

In the **Conversation Chamber**, select a receiver and replay a transmission. The chamber works on restrained copies of its current brain, with posture and metabolism held fixed. There are no other fish, active predator reflexes or programmed alarm relays. The pulse source is 18 units to one side. Sound and light keep their power, band and duration. A chemical trial applies the dominant component at the receptor. The fish retains its existing memories except for the specified erasure. Pending social windows are cleared in every copy.

Each slot lasts 25 strokes. We update recurrent activity and use the real social feedback rule in the absence of meals and predator sightings. The measurement is a motor command. We do not simulate an escape path. The trials compare silence, a recorded signal, a different band, a different signature where applicable, erased social weights and forward versus reversed order of up to three available transmissions in that medium. The order test standardizes timing. Two further copies hear the same pulse three times with and without social updates.

We also replayed the first predator-context pulse in each study sea to the first available awake grazer other than the sender. Eight of twelve seas supplied a trial. Seven also supplied a prior pulse in the same medium from the same caller without a detected predator. The comparator preserves caller and medium but can differ in band, power and duration.

- All eight predator-context pulses and all seven comparison pulses changed a command by at least 0.001 relative to silence.
- One pulse in each group produced both a turn away and increased thrust above 0.01 on the first stroke.
- Four of eight repeated predator-context trials changed the third command by at least 0.001 when social updates were enabled. This establishes an effect of updating the weights in those copies. It does not establish distrust.

**Calls from the study** replays any of the seven saved pairs on the selected local grazer, giving both calls the same unfamiliar signature. Its response may differ from the original receiver's.

## Reproduce

Run `node voices/check.cjs`, `node voices/study.cjs` and `node voices/playback.cjs` to check observation isolation, memory limits, split integrity, cloned controls and the saved results. With Playwright and Chromium available, run `node voices/browser.cjs` or pass the base URL of the hosted pond to test worker training, downloads and archived playback.

To recreate the observations and both result files, use separate output folders. The collector accepts a seed, tick count and zero-based basin index. It follows one closed basin at the standard v86 research density.

```sh
set -e
dir=$(mktemp -d)
mkdir "$dir/observe" "$dir/replay"
for i in $(seq 1 12)
do
  node voices/collect.cjs "signal-water-$i" 640 0 > "$dir/observe/$i.json"
  node voices/playback.cjs "$i" > "$dir/replay/$i.json"
done
node voices/study.cjs "$dir/observe"
node voices/playback.cjs "$dir/replay"
```
