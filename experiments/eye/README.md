# How much does a fish see?

[Open the four-bit lab](https://ssullivan.github.io/colony/?gray=4#vision-lab) · [Open the eight-bit lab](https://ssullivan.github.io/colony/#vision-lab) · [Study plan](../../VISION-COMPRESSION-PLAN.md)

Pick a left or right output to see how the patches add up. Teal adds to the sum and amber subtracts. Choose a patch to read its contribution. Mute a neuron, a pair, an eye or all outputs and compare the same fish’s commands. The lab pauses the sea and computes a new preview in a clone. Returning to the eyes brings back the last committed exposure. Resume when ready.

**The sparse expansion made object identity easier to decode. That advantage disappeared when the signal went through the fish’s twelve outputs per eye.** Eight-bit grayscale made the pixels more accurate. We could measure little change in identity at the end of the encoder.

## What made it through?

A separate classifier guessed which of four objects appeared. Chance is 25%. Each row uses the same nonlinear classifier design, trained from scratch on that stage alone. The percentages measure what the observer could extract. The fish never received these labels.

| Observer input | 4-bit | 8-bit |
|---|---:|---:|
| Raw stereo pixels | 46.89% | 46.91% |
| Patch brightness and detail | 53.94% | 54.05% |
| Active visual mushroom cells | **59.64%** | **59.33%** |
| Current 12 outputs per eye | 51.82% | 51.92% |
| Sparse path alone, 12 outputs | 48.81% | 49.14% |
| Parallel paths, 12 outputs | 51.24% | 51.11% |
| Current workspace readout | 45.35% | 45.12% |

The sparse winners gained 5.70 percentage points over the patch grid (paired 95% interval +4.41 to +6.98). The parallel output differed from the current output by −0.59 points (−1.83 to +0.66). After 256 private updates the parallel output still scored 51.22% and the current output 51.84% on the same exposures. These comparisons depend on the reader, sample size and task. A transformation can make patterns easier to extract while discarding other information.

Switching the current outputs to eight bits changed the score by +0.10 points (−0.21 to +0.40). On 79,729,026 positive light samples, root mean square quantization error fell from 0.01860 to 0.00113 on a unit scale. Only 5,434 positive samples were rounded to black at four bits. The controlled scenes included many bright surfaces. They do not represent every dim environment. The eight-bit lab includes **4-bit preview** and **Rounding error** views of the same exposure.

**Position and motion tell a different story.** A linear reader of both eyes estimated bearing to within 2.63° mean absolute error and recognized lateral direction from two frames 86.6% of the time. Swapping left and right only at test raised error to 7.45° and reduced direction accuracy to 49.3%. Median absolute range error averaged 6.74 units with both eyes, 7.74 with left alone and 7.35 with right alone. This is evidence for useful paired views. It does not demonstrate learned depth perception in free-swimming fish.

## Can a different readout help?

In a separate supervised screen, we trained small encoders and a linear task head for 120 identical 64-example batches per seed. All models saw the five patch channels. This gives the networks access to labels unavailable during ordinary swimming. Compare rows within this table. The earlier table trained only the observer on fixed features.

| Offline model | Outputs per eye | Four-way identity, 4-bit |
|---|---:|---:|
| Current mixing and projection structure | 12 | 42.11% |
| Same structure plus visual mushroom body | 12 | 44.71% |
| Sparse readout alone | 12 | 45.98% |
| Dense projection | 12 / 24 / 48 | 41.63 / 43.70 / 45.33% |
| Four spatial regions with tied weights | 12 / 48 | 36.02 / 44.40% |
| Two convolution layers | 12 / 64 | 51.82 / 56.33% |
| Convolution and spatial attention | 12 / 64 | **54.93 / 58.22%** |

At twelve outputs, adding the sparse path gained 2.60 points (+1.40 to +3.81). Convolution and attention gained 12.83 points (+11.76 to +13.89). Width, parameter count and computation differ. These are exploratory comparisons across multiple models. None of these supervised weights are installed in the fish.

## Do they swim better?

Each condition ran the same 24 practice seeds for 320 ticks apiece. We isolated the first basin with eight founders per seed, retained the unified brain and recorded swallows and delayed reactions separately. The visual experiment sits before the existing 2,048-cell multisensory mushroom body. That body remains active in every condition.

| Visual pathway | Swallows | Harmful | Digested | Alive / 192 |
|---|---:|---:|---:|---:|
| Four-bit baseline | 17 | 4 | 15 | 191 |
| Sparse only | 22 | 7 | 18 | 191 |
| Parallel | 21 | 7 | 19 | 191 |
| Rotate the prediction targets | 24 | 7 | 20 | 191 |
| Shuffle target pairs | 22 | 6 | 20 | 191 |
| Freeze visual updates | 24 | 8 | 19 | 192 |
| Eight-bit default | 18 | 4 | 16 | 192 |

Parallel minus current was +0.17 swallows per basin (−0.15 to +0.49). All conditions encountered very little food. Survival was near ceiling. There are too few matched digestive reactions to rank learning by meal count. No survival advantage is established.

The current predictor directly targets two visual pairs. Mean absolute incoming gradients per output were 0.00165 for those pairs and 0.00161 for the remaining ten. The latter still receive prediction feedback. Rotating or pseudorandomly selecting a group of two pairs also changes target predictability, so a larger gradient need not mean better learning.

## Implementation and limitations

- [Sparse expansion](sparse.cjs) uses 8,192 cells per eye with 12 distinct signed connections each to the 5,120 patch features. The same fish uses one deterministic wiring pattern in both eyes. Detail gets a fixed gain of four before competition. Up to 164 positive cells survive. The parallel arm averaged 163.38 winners on non-silent eyes. All-zero eyes produce no winners. Prediction errors update active rows of a private 8,192 × 12 readout and train per-output gains before tanh. The direct arm retains its own private updates. This prototype uses fixed founder wiring for a short trial. It has no evolutionary inheritance experiment or save format.
- [Recordings](record.cjs) use one frozen founder per practice seed and 96 independent settings. Each setting renders a pearl, hoop, shell, hunter and empty control, each with two lateral positions. Size, distance, orientation, bearing, focus and lighting vary. A narrow wall crosses some scenes. Both frames and all objects for a setting stay together. The last 32 settings are held out, half under dimmer lighting. This is a lateral-motion task across all objects. The held-back shapes and school evaluation seas remain untouched.
- [Probes](probes.py) use ridge regression with a linear kernel or Gaussian radial basis kernel (RBF), centered and scaled on training data. Identity is balanced accuracy on visible objects, separately from binary presence. Range is median absolute error within seed. Motion uses a difference of successive feature vectors. The position of an object and its size vary independently. Appearance can still correlate with category. A brightness-matched shape-only test would be a stricter follow-up. The shuffled-label linear control scored 25.28% on current outputs. No probe weights cross fish or seed boundaries.
- Each [private replay](replay.cjs) verifies the newborn output on identical sensor bytes before recording again after 256 updates. [Sensor measurements](sensors.csv) include one-feature mute tests using a frozen body and brain. In four-bit scenes 3,416 of 6,144 interventions changed a motor command by more than 1e−8. A change alone says nothing about whether the command improved.
- Results are means over 24 paired seeds, with approximate two-sided paired t intervals over the seed differences. Swallow and survival counts are totals. [Per-seed decoding results](probes.csv) and [life records](lives.jsonl) retain the controls. The same seeds support exploratory model selection, so a winning candidate still needs independent confirmation.

## Cost and reproduction

[Full-ocean Node timing](timing.json) rotated order on three more seeds with 40 founders, 16 warm-up ticks and 32 measured ticks per run. The mean tick took 97.9 ms with four bits, 98.0 ms with eight and 117.5 ms with the parallel sparse path. Encoding a pair, excluding optical rendering, took 0.082, 0.086 and 0.551 ms respectively. The sparse readout alone costs 768 KiB in Float64 per fish, plus wiring and scratch space. Eight-bit pictures double raw stereo storage to 128 KiB. The parallel implementation exceeds the provisional throughput budget. The default is now eight-bit with direct projection. The study runner explicitly selects four bits for its baseline.

The [eight-bit Radeon 680M run](radeon.json) used a headless Chromium window at 1416 × 808, 40 founders, a six-second warm-up and a 15-second window per mode. It averaged 59.7 orbit draws/s, 16.8 ms p95 frame interval and 8.9 simulation ticks/s during orbit. Both displayed eyes matched their raw bytes. This run does not measure phone performance or a second GPU.

Run from the Colony root using Node 22, Python 3.12, NumPy and CPU PyTorch. The checked-in tables can be analyzed without training. The full script creates about 6.2 GiB of temporary recordings in a new directory and regenerates the results.

```sh
python3 experiments/eye/summarize.py
node experiments/eye/check.cjs
COLONY_GRAY=4 node experiments/eye/check.cjs
node experiments/eye/speed.cjs
bash experiments/eye/run.sh
```

For browser checks, serve the repository on port 8743. Run `node vision-lab-browser.cjs` and `node vision-lab-browser.cjs 'http://127.0.0.1:8743/?gray=4'` with Playwright and Chromium installed. The [format guide](../../VISION-TRAINING.md) documents both exports.
