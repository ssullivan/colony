# Seeing in Shades of Gray

[Open the eyes](https://ssullivan.github.io/colony/#eyes) · [Explore the visual pathway](https://ssullivan.github.io/colony/brain.html#vision) · [Read the training format](VISION-TRAINING.md)

Pause on a fish with something in view. Switch from **Raw pixels** to **Patch brightness**, then try **Detail filter 1** through **4**. A bright patch of sand can disappear in the detail views. A boundary across the patch can light up. Teal and amber show the sign of the response. The fish has to learn what each response is useful for.

## What survives compression?

Each of the two independently focused cameras measures 256 × 256 pixels at 16 fixed levels. Both eyes use the same brightness scale. An 8 × 8 patch has 64 pixel values. The previous encoder collapsed those to one count, so even a perfect learner downstream could never distinguish two shapes with the same count in every patch.

Each patch now supplies **five signals**. One measures light. Four measure the arrangement of that light using inherited filters. Each fish learns 48 mixing weights and 12,288 projection weights from its own prediction errors. The filters themselves can change across generations. There is no prescribed edge, food or danger detector.

The result is still lossy. The 5,120 patch responses per eye become twelve features. The 24 interleaved features keep the existing unified brain interface, including the GRU, selective SSM, 2,048 sparse neurons, workspace, looping Transformer, world model and motor policy.

[The controlled test](gray-check.cjs) rotates a bar inside one patch without changing total brightness. It holds the rest of the scene fixed and keeps the test fish awake. Both a grazer and a hunter produced different motor commands. Zeroing the detail mixture erased that difference. This shows a path from shape to action. It says nothing yet about the value of the action or recognition across positions.

## Practice seas

[Raw results](gray-results.json) · [Runner](gray-study.cjs)

Each of 24 practice seeds started with 40 founders. Each camera ran for 40 ticks in JavaScript with private learning enabled. The one-bit comparison uses the previous release. The four-bit brightness control disables the new spatial pathway. The eight-bit reference changes the quantizer and packing in a separate Node process. Trajectories can diverge after the first decision.

| Camera | Completely black eyes | Swallows | Harmful swallows | Founders alive out of 960 |
|---|---:|---:|---:|---:|
| Previous one-bit | 37.54% | 7 | 2 | 958 |
| Four-bit brightness only | 25.76% | 6 | 2 | 958 |
| **Four-bit with spatial detail** | **25.74%** | **4** | **2** | **959** |
| Eight-bit with spatial detail | 24.41% | 6 | 2 | 959 |

Black-eye rates average the fraction of completely dark eye images within each sea. Relative to the previous release, four-bit with detail reduced this rate by 11.80 percentage points (paired 95% t interval across seeds, 10.03 to 13.58). Eight bits recovered a further 1.32 points (1.05 to 1.60) and required twice the recording space. Most of the reduction comes from grayscale itself.

The fish barely ate. These runs were shorter than a typical digestive delay. Harmful swallows use the simulator’s packet value for scoring only. The trial cannot establish better foraging, learning or survival. A useful next test would train on moving, brightness-matched shapes, then change lighting, scale and position while keeping the training budget equal. Include a control that shuffles pixels inside each patch.

## Speed and checks

[Hardware traces](gray-hardware.json) · [Browser measurement](smooth-trace.cjs)

Each headless browser ran the full 40-founder ocean at 1416 × 808, seed `unified-open-01`. Each mode had a six-second warm-up and a 15-second recording window. The numbers measure browser draws and completed simulation ticks. The camera dialog suspends aquarium draws. The machines and browser settings differ, so these runs cannot rank GPU performance.

| Host | Orbit draws/s | Inspect draws/s | Orbit / inspect p95 interval | Ticks/s in orbit / inspect / eyes |
|---|---:|---:|---:|---:|
| Radeon 680M, Chromium | 59.5 | 59.8 | 16.8 / 16.8 ms | 8.8 / 7.9 / 8.5 |
| RTX 3070, Edge | 137.7 | 137.9 | 7.3 / 9.7 ms | 4.9 / 4.7 / 4.8 |

A separate [alternating Node run](gray-speed.cjs) used Wasm optics for both releases. Across three seeds with 16 warm-up ticks and 32 measured ticks each, mean time increased from 89.5 to 97.2 ms per tick, about 8% lower throughput. These are short measurements. The 20 ticks/s target remains out of reach on both browser runs. Phone-sized layout was checked in Chromium. Physical phone performance is unmeasured.

JavaScript and Wasm agreed on 2,880 decisions across three oceans, including both pixel buffers, focus, features, motor commands and complete world state after a structured clone. The [browser check](gray-browser.cjs) verifies the raw images, five patch displays and download against one committed frame. The [brain tests](unified-check.cjs) exercise the recurrent, sparse and attention pathways.

To reproduce from the repository root with Node and Git, unpack the two releases into temporary directories. Run from a clean checkout of this release.

```sh
old=$(mktemp -d)
current=$(mktemp -d)
git archive a97dbfb | tar -x -C "$old"
git archive HEAD | tar -x -C "$current"
node gray-check.cjs
node vision-check.cjs
node unified-check.cjs
node smooth-check.cjs "$current" 24
node gray-speed.cjs "$old"
for mode in 1 mean 4 8
do
  node gray-study.cjs "$old" "$mode"
done
```

This study used `stereo-g4-256-v1`. The live pond now defaults to [eight-bit monochrome](VISION-TRAINING.md). [Four-bit mode](https://ssullivan.github.io/colony/?gray=4#eyes) still opens the earlier four-bit saves. Color receptor experiments retain their separate saves.
