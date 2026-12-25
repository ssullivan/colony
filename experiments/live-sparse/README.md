# One pattern, seven forecasts

[Inspect the Combined brain](https://ssullivan.github.io/colony/#sparse) · [Compare widths on the same swim](https://ssullivan.github.io/colony/?lab=associations) · [Per-sea scores](scores.json)

## Give the fish a say

Every Combined grazer now uses 2,048 cells and 104 winners for seven extra predictions. Existing Combined saves start the new readouts empty and keep their separate 512-cell taste weights. Both widths are available in the comparison lab.

Open **Sparse brain** and try **Preview 40 strokes** to advance just this basin in a copy. In the preview, no fish can cross to another basin. Bright points are cells active for the selected forecast. Mint and peach show the sign of the learned weight. Pick a different forecast to see how the same pattern can teach several lessons.

Choose a grazer and let it swim for a while. The inspector shows the number of lessons, the trust coefficient and the signal for each prediction. **Silence in a copy** repeats one decision with the extra input silenced. **Pause input across sea** lets the weights keep learning while the grazer swims without their corrections. Reconnecting keeps the learned weights.

The regular pond saves each grazer's trained weights and its open prediction windows. A migrant carries them across the passage. A newborn gets inherited wiring with mutations and starts each readout from zero. Switching off Memory erases the new layer's learning on the next tick.

## A separate comparison

The [live lab](../../index.html?lab=associations) runs from a local file or a static server. Every trial starts a separate Combined sea with seed `delta`. It skips reading and writing the saved pond. The lab's networks only observe. This keeps the two widths on identical swimming histories.

**Compare both** runs both sizes. Choose either width alone for a lighter comparison, or turn off the extra learners for a timing control. Restarting resets the trial. The 63- and 108-founder groups both use the standard life history, the original food supply and five basins. Changing the school changes competition and the number of hunters.

The table scores completed predictions by mean squared error. Lower is better. **History** predicts each grazer's own running mean, starting with one observation worth 0.5. **One weight** learns a single additive correction per outcome without a sparse layer. **Raw** uses the full sparse correction. **Trusted** uses the same learned fraction of the correction that reaches the Combined brain. The switches rescore the same observations. Open **See the active cells** to choose a grazer and compare its latest forecasts with what happened.

## Inside a grazer

The inputs are the first 24 taste-layer cues, relative position of the nearest visible kelp, six skin signals, current danger, three movement commands, food strength, six call channels, bearing, familiarity, caller value, sting risk and wake strength. No world coordinates, identity lookup or nutritional labels enter the network.

Each cell sums six signed inputs. Both widths use the [same projector](../shared-sparse/projection.js). The first 512 cells reuse the grazer's taste wiring. Three deterministic banks generated from that wiring bring the larger network to 2,048. The strongest 26 or 104 cells win. Simultaneous forecasts share one activation pattern. Each output learns its own set of weights.

- After an awake stroke a grazer can start an eight-stroke forecast. The targets are a nearby hunter signal, a registered reef collision, peak skin discomfort and swallowing food.
- A pulse starts a separate 24-stroke forecast if none is open. The targets are a meal, danger and the social reward. Each meal contributes 0.5. Danger costs up to 0.8 for six or more danger ticks. The capped reward is rescaled from [−1, 1] to [0, 1].
- Only subsequent strokes supply targets. Sleep, a missing observation or interruption of learning cancels open windows. Death supplies no synthetic final outcome. On settlement, score the issued prediction, then train the next one.
- Add the mean active weight to the running baseline and clip to [0, 1]. Each winning weight moves by 0.2 times the error of the unclipped forecast, bounded to [−1, 1].
- The [trust rule](../trust-sparse/README.md) starts at 25%. For a clipped correction d and target minus baseline r, the next coefficient is (0.01 + Σdr) / (0.04 + Σd²), bounded to [0, 1]. Each fish learns this independently for each task.
- On the following strokes, the seven trusted corrections enter the same 24 sensory currents as the timing inputs, using inherited gains. The existing deep and temporal networks choose the movement. A forecast can change a turn in either direction. Reflexes remain active.

## Twelve matched seas

The [study](study.cjs) used 108 long-lived founders in each of 12 fresh five-basin seas, with moving water and predators. It ran 384 ticks per sea with both additional layers observing the same histories. The table averages each sea's mean squared errors equally. It covers 42,594 completed body windows and 8,920 completed call windows. These seeds and settings differ from the live demo and the earlier offline pilot.

| Outcome | History | One weight | Raw 512 | Raw 2,048 | Trusted 512 | Trusted 2,048 |
|---|---:|---:|---:|---:|---:|---:|
| Hunter in range | .025940 | .020043 | .020744 | .020692 | .021786 | .021737 |
| Reef collision | .044281 | .037572 | .037612 | .037524 | .038933 | .038849 |
| Skin discomfort | .013427 | .009664 | .010316 | .010287 | .011108 | .011081 |
| Food swallowed | .103726 | .111368 | .102907 | .102747 | .103424 | .103455 |
| Meal after call | .206853 | .223028 | .209094 | .208969 | .208549 | .208408 |
| Danger after call | .067950 | .057672 | .061135 | .061060 | .063967 | .063961 |
| Caller reward | .026569 | .028506 | .026672 | .026660 | .026620 | .026619 |

The largest absolute difference between the two trusted networks was 0.000141. Only the skin result excluded zero in an unadjusted 95% paired t interval across seas. The change in error was −0.000027 [−0.000042, −0.000011]. Seven comparisons make this exploratory. A single offset did better on skin, danger and danger after calls. History did best on meals after calls and caller reward.

Every 32 ticks we also asked for the next command in a copy. We replaced the original swimmer in that copy so it could never see itself as a neighbour. Of 10,841 awake decisions, 512 cells changed 1,921 and 2,048 changed 1,950 by at least 0.001 on turn, thrust or dive. Those tiny shifts measure influence. A [separate 24-sea trial](../../FITNESS.md) tested how the 2,048-cell circuit affects survival and adult offspring through tick 900.

## Performance and reproduction

The lab advances at most one tick per frame, targeting 20 ticks per second. It draws the viewed basin in light detail. Auto view switches from WebGL to Canvas if 20 tick intervals take over 1.7 seconds. The renderer can be changed without restarting. Timings reset when it changes. Frame submission can finish before the display is ready.

Run from the Colony root. The two browser checks use Playwright and Chromium. Set `CHROMIUM` for a local browser executable.

```sh
node experiments/live-sparse/check.cjs
node experiments/live-sparse/browser.cjs
node experiments/live-sparse/connected-browser.cjs
node experiments/shared-sparse/check.cjs
node experiments/trust-sparse/check.cjs
node mushroom.cjs
node experiments/live-sparse/report.cjs
```

To regenerate the pilot, use a fresh output directory. The report validates the complete set before replacing the score file.

```sh
out=$(mktemp -d)
for i in $(seq 1 12)
do
  node experiments/live-sparse/study.cjs "$i" > "$out/$i.json"
done
node experiments/live-sparse/report.cjs "$out"
```
