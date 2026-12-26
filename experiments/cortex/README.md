# The Visual Cortex

[Try hybrid vision](https://ssullivan.github.io/colony/?cortex=hybrid#vision-lab) · [Try the visual mushroom body](https://ssullivan.github.io/colony/?cortex=sparse#vision-lab) · [Brain atlas](https://ssullivan.github.io/colony/brain.html#visual-cortex)

**Eight-bit vision kept faint objects visible. None of the new encoders clearly improved swimming toward food.** The ordinary pond and ocean keep their direct encoder. Each experimental pathway and width has its own pond and ocean saves. An experiment starts its own population, so switching seas changes the fish too.

## Follow one decision

1. Open the hybrid lab. Choose **Back to eyes**, **Live attention** and **Resume** to see spatial gain over the raw images. Teal marks extra gain and amber marks reduced gain. Gain is relative to an average of one within each eye. A bright patch of teal alone cannot tell us what the fish recognized.
2. Open **Vision lab** from the viewer. The live worker pauses. The lab previews a new decision in a copy, which can differ from the last committed stroke.
3. Compare **First filters**, **Second filters** and **Spatial attention**. The first two views show the magnitude across four channels. **Contribution** shows the signed filter terms for the selected neuron. Direct and sparse terms appear separately beside the sum.
4. Select **Flat attention** to compare the same decision with uniform gain. Other interventions silence a pathway, a neuron, a pair or an entire eye. These are immediate commands before movement. Changing the command establishes influence on that decision.
5. Compare **Current tiles** with **Predicted next tiles**. The forecast depends on the proposed movement. The last error shown above the eyes measures the previous prediction against the next actual exposure. Only the display clamps forecasts to the visible range.

## Inside a fish

Each independently focused 256 × 256 monochrome eye supplies a 32 × 32 grid of brightness and four detail responses. Both eyes share one private set of encoder weights. Each view gets its own attention map.

| Path | Computation |
| --- | --- |
| Direct | Original twelve spatial projections per eye |
| Convolution | Two 3 × 3 stride-two layers with four tanh channels each, then a learned projection |
| Attention | Convolution with a spatial softmax over 64 positions, scaled to mean gain one |
| Hybrid | Attention plus twelve independently weighted direct shortcuts |
| Hybrid + sparse | Hybrid plus an 8,192-cell visual mushroom body with twelve signed inputs per cell and up to 164 positive winners |

The first twelve pairs still enter the recurrent pathways and workspace. Wider trials give the camera token extra learned columns, preserving the original projections and bias. The GRU, selective SSM, 2,048-cell multisensory mushroom body, looped Transformer, world model, focus and motor policy remain active. No visual category, steering rule or correct choice enters the fish.

The encoder receives the existing workspace prediction gradient. Experimental eyes also predict the next 4 × 4 brightness grid from each eye's features, five movement commands and a bias. The target uses fixed bins of normalized patch brightness. It cannot be changed by adapting the encoder weights. Both eyes contribute to the same update. Newborns inherit initial filter and projection genes. Their predictor starts at zero. Learned weights and recent exposures stay private.

## Can it swim to the food?

[Raw course results](course.jsonl) cover 24 new practice seeds. Each condition starts with the same grazer family per seed. We give each fish 352 practice strokes around a pearl with four passive positive meals, 88 strokes apart. Digestion supplies the delayed sensation. This is exposure to a food, with no guarantee the animal learns its identity. We reset the starting pose every 22 strokes. Each probe copies the practiced fish, sets both lenses to 32 and gives it up to 18 strokes with a pearl and a shell at mirrored bearings.

Removing the pearl must change at least one pixel in either eye for a probe to count. That left 554 of 576 opportunities per condition, including fish that stayed still. The first object approached by at least five units while closer to the fish than the other object wins. On half the layouts both objects disappear on strokes five through eight and scoring starts after their return. The tracking column counts food approaches on that subset. Bearing is the final absolute horizontal error in degrees. A jaw command at the pearl ends the trial. The probe never awards a meal for approaching.

| Encoder · features per eye | Food / 554 | Shell / 554 | Tracking / 278 | Bearing | Paired change in food approaches, percentage points (95% interval) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct 12 | 67 | 67 | 32 | 51.5° | reference |
| Convolution 12 | 62 | 65 | 31 | 50.5° | −0.87 [−6.11, +4.37] |
| Attention 12 | 81 | 75 | 41 | 53.5° | +2.43 [−2.18, +7.04] |
| Hybrid 12 | 60 | 60 | 29 | 49.7° | −1.22 [−5.18, +2.75] |
| Hybrid 12, frozen | 56 | 55 | 26 | 49.9° | −1.91 [−5.72, +1.90] |
| Hybrid 12, shuffled | 62 | 62 | 30 | 52.6° | −0.87 [−5.48, +3.74] |
| Hybrid 24 | 63 | 68 | 30 | 53.2° | −0.69 [−5.18, +3.79] |
| Hybrid 48 | 60 | 55 | 27 | 51.0° | −1.22 [−5.54, +3.11] |
| Hybrid + sparse 12 | 66 | 72 | 33 | 56.2° | −0.17 [−2.63, +2.29] |
| Sparse readout muted in probes | 62 | 68 | 32 | 50.5° | −0.87 [−3.30, +1.56] |

Frozen blocks encoder updates while the rest of the brain can learn. Shuffled replaces the auxiliary target with a sample from that fish's last 32 exposures when available. Muting zeroes the visual sparse readout throughout testing. The general mushroom body stays on. Attention increased approaches to shells as well as pearls. More activity could explain the difference. Changing the width also changes the number of trainable parameters.

Intervals use paired per-seed rates and Student's t. Counts pool encounters, whereas each seed counts once in the paired estimates. All comparisons are exploratory and unadjusted for multiple comparisons. The decision to change the default required an interval above zero for approaches, acceptable harm and tracking, and a performance check. No candidate passed the first test.

## What survived the camera?

[Contrast results](contrast.jsonl) use 24 separate practice seeds, each with a fresh frozen grazer. Each of 48 poses includes two instants, a pearl, hoop, shell and swimmer, and matching empty controls. Distance, size, tilt, motion and focus vary. Some scenes have partial cover. Half have deliberately extreme dimming to stress quantization. We round the exact eight-bit images to 16 equally spaced levels and run them through the same encoder.

In 3,905 of 9,216 object exposures the eight-bit image differed from the background while the rounded image matched it exactly. All seven encoders retained a difference above 1e−8 in at least one output in all 3,905 cases. This is a sensitivity check. It does not establish that fish can identify or chase the object.

A separate nearest-neighbor reader uses the first 32 poses to predict the object on the last 16, including invisible exposures. The four classes are balanced. The reader never teaches the fish. This measures information accessible to a particular reader in newborn weights. Earlier [supervised results](../eye/README.md) used different training and scenes.

| Encoder | Rounded to 16 levels | Eight-bit |
| --- | ---: | ---: |
| Direct 12 | 32.85% | 44.92% |
| Convolution 12 | 30.01% | 39.42% |
| Attention 12 | 28.97% | 37.47% |
| Hybrid 12 | 30.96% | 38.87% |
| Hybrid 24 | 31.35% | 40.40% |
| Hybrid 48 | 30.37% | 40.01% |
| Hybrid + sparse 12 | 30.50% | 40.59% |

## Short open-water check

[48 matched seas](ocean.jsonl) per condition ran for 480 strokes each in the first natural basin with eight founders. We expanded from 24 to 48 because meals were scarce and included attention after seeing its course result. These seeds are separate from the course. The full five-basin world is used for the throughput benchmark below.

| Encoder | Founders alive / 384 | Bites | Harmful bites | Digested by end | Survival change in points vs direct |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct | 361 | 47 | 13 | 47 | reference |
| Attention | 356 | 50 | 14 | 44 | −1.30 [−4.03, +1.42] |
| Hybrid | 356 | 63 | 25 | 53 | −1.30 [−3.70, +1.09] |

The hybrid took more harmful bites. Its paired difference was +0.25 harmful bites per basin, with a 95% interval extending just below zero to +0.50. We cannot rule out harm. Some bites were still being digested at the end. There were no births and no offspring reaching maturity. This window is too short to assess reproductive success or evolutionary advantage.

## Cost

A headless Node process warms up for 16 full-world steps and times the next 32. Three seeds rotate the order of the seven encoders. Each step advances 40 founders. Encoding time covers a stereo pair. Size measures the serialized newborn plastic brain, excluding the rest of the fish, cached wiring, temporary allocations and the later learning history. [Raw timings](speed.json) are machine-specific.

| Model | ms per world step | Stereo encode, ms | Brain, KiB | Throughput change |
| --- | ---: | ---: | ---: | ---: |
| direct-12 | 98.1 | 0.086 | 632 | +0.0% |
| conv-12 | 108.7 | 0.173 | 694 | -9.8% |
| attention-12 | 108.1 | 0.171 | 694 | -9.2% |
| hybrid-12 | 112.3 | 0.190 | 694 | -12.6% |
| hybrid-24 | 110.9 | 0.191 | 762 | -11.5% |
| hybrid-48 | 116.2 | 0.204 | 899 | -15.6% |
| sparse-12 | 131.1 | 0.657 | 1078 | -25.2% |

Convolution and attention alone were within the provisional 10% throughput budget in this sample. Hybrid and sparse exceeded it. Three timings per mode are too few to rank close results.

In a separate hybrid-12 ocean at 1416 × 808, we measured 15 seconds per view after warm-up. [Radeon 680M](radeon.json) Chromium recorded 59.5 fps in orbit and 59.9 fps in inspection, both with a 16.8 ms 95th percentile frame interval. Simulation speed was 7.3 ticks/s. [RTX 3070](nvidia.json) Edge recorded 137.2 and 123.8 fps with 7.5 and 12.0 ms intervals and 3.3 and 3.2 ticks/s. The two hosts use different CPUs, browsers and frame pacing. Both met the provisional 20 ms display target in these samples. Eye-only view suspends the aquarium draw. The desktop benchmark used raw cameras. We tested narrow browser layouts and the live overlay separately. Physical phone performance remains unmeasured.

## Reproduce

Run from the repository root with Node and Python 3. Playwright and a running local HTTP server are needed for the browser test. These examples write new rows to a temporary directory. The summary reads the checked-in data.

```sh
node experiments/cortex/check.cjs
COLONY_CORTEX=hybrid COLONY_FEATURES=48 node unified-check.cjs
node experiments/cortex/browser.cjs http://127.0.0.1:8761/
python3 experiments/cortex/summary.py

out=$(mktemp -d)
for mode in direct-12 conv-12 attention-12 hybrid-12 hybrid-24 hybrid-48 sparse-12
do
  node experiments/cortex/contrast.cjs "$mode" 1 24 >> "$out/contrast.jsonl"
  node experiments/cortex/trials.cjs "$mode" 1 24 >> "$out/course.jsonl"
done
for mode in hybrid-12-frozen hybrid-12-shuffled sparse-12-muted
do
  node experiments/cortex/trials.cjs "$mode" 1 24 >> "$out/course.jsonl"
done
for mode in direct-12 attention-12 hybrid-12
do
  node experiments/cortex/trials.cjs "$mode" 1 48 ocean >> "$out/ocean.jsonl"
done
node experiments/cortex/speed.cjs > "$out/speed.json"
```

The trials use fresh practice names and ordinary objects. They do not draw on the sealed school exams, reserved shapes or held-back visibility schedules.
