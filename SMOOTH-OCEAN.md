# The Smooth Ocean

These measurements describe the one-bit release at `a97dbfb`. See [Seeing in Shades of Gray](SEEING-IN-GRAY.md) for the current cameras and measurements.

[Open the ocean](https://ssullivan.github.io/colony/?ocean=1&seed=unified-open-01) · [Watch both eyes](https://ssullivan.github.io/colony/#eyes) · [Explore the brain](https://ssullivan.github.io/colony/brain.html) · [Design targets](SMOOTHNESS-PLAN.md)

The aquarium draws between completed strokes. Its speed readout separates draws per second from simulation ticks per second. The 1× setting asks for 20 ticks per second. If the readout shows 5 ticks per second, a minute of real time advances the fish by 15 seconds of simulated time. Open the **?** guide for timing details and a 30 fps aquarium cap.

## What stays the same

Every active swimmer gets both 256 × 256 cameras, independent focus controls, a 16-cell GRU, 32 selective SSM states, 2,048 sparse neurons, eight workspace slots, the full repeated Transformer, action forecasts and private learning. The population, order of decisions, energy accounting, number of passes and simulated time step are unchanged. A bite can still alter the next animal’s view during the same tick.

The [color lab](color.html) and [ten food shapes with color](color-shapes.html) are separate experiments with separate saves. [Receptor notes](COLOR-VISION.md) describe the active planes, their energy cost, how to export them and the reserved test shapes. The regular pond retains its monochrome encoder and save format.

## How to watch a brain

- Choose **Inspect**, tap a swimmer or pick one from **Brains**. The worker sends one swimmer’s readings and copies of its last committed eyes. The UI has no access to the live weights. The panels show the actual stroke. A preview before the first stroke is labeled.
- **Enlarge** suspends aquarium drawing behind the eye viewer. **Next fish** changes the subscription. During a switch, the viewer waits for fresh pixels before allowing a download. **Pause** finishes the current stroke and returns the world for editing. A paused fish without a recorded frame can show a preview.
- The display holds two reusable pose buffers and allows one tick request in flight. Arrival intervals and recent jitter determine the interpolation window. When a tick is late, the last pose holds and the camera remains interactive. Changes of region start with a fresh pose. Births, deaths, food, measurements and camera bits never interpolate.
- Autosaves copy the world in the worker after sending the newest pose. The renderer allows extra interpolation time for this copy. A forced edit or a pause can still take time to transfer the full world. A failed worker replays completed ticks from the last handoff on the main thread.
- Automatic detail reduces observer resolution, light samples and decorative effects under sustained load. File URLs, unavailable workers or unavailable IndexedDB use the local simulation. The local path can still block drawing.

## Checks against the previous release

In a paired Node run, all **7,680** decisions in three 40-founder practice oceans matched commit `b25d288`. Each pair ran 64 ticks, alternated run order and took a structured-clone round trip after tick 32. The check compared raw planes, focus, lens commands, motor outputs, selected branches and encoded images every stroke. It compared all fields of the two worlds at ticks 32 and 64, including the learned weights. A deliberate bit flip checks that the comparison fails. The separate browser test compared a watched worker with an unwatched copy for 12 ticks across a restart.

| Practice seed | Earlier mean ms/tick | New mean ms/tick |
| --- | ---: | ---: |
| unified-open-01 | 117.8 | 109.6 |
| unified-open-02 | 189.8 | 182.3 |
| unified-open-03 | 124.1 | 114.9 |

These are end-to-end simulation times on a shared Linux host after 16 warm-up ticks. The average time fell by about 6%. Other jobs changed the absolute times considerably. In a separate 32-tick comparison with the prior color and shapes prototype, 1,280 decisions matched and the timing difference was negligible.

## Hardware browser check

[Recorded run](smooth-rtx3070.json) in a disposable, foreground headless Edge session using the NVIDIA RTX 3070 via Direct3D 11, viewport 1416 × 808, seed `unified-open-01`. Each mode had six seconds to warm up and 15 seconds of measurement. The modes ran sequentially in the same ocean.

| View | Aquarium draws/s | p95 interval | p99 interval | Simulation ticks/s |
| --- | ---: | ---: | ---: | ---: |
| Orbit | 137.7 | 7.3 ms | 7.8 ms | 5.6 |
| Follow and inspect | 126.8 | 11.6 ms | 15.9 ms | 4.7 |
| Enlarged eyes | Suspended | — | — | 5.8 |

These figures measure draw submissions. They do not measure physical display refresh or touch latency. Synthetic orbit input to draw submission took 7.6 ms at p95. The raw file includes shorter rolling samples from the UI. Full-speed 1× simulation remains out of reach in this run. Individual save copies still took hundreds of milliseconds on the worker. Mobile layouts and controls passed in Chromium with software graphics. Real phone performance and the local Radeon 680M remain unmeasured.

## Implementation and reproduction

[Retina](retina.js) counts eight bytes per patch, accumulates nonempty patches in their original order and reconstructs scratch indices after a restore. [Transformer projections](loop-brain.js) reuse each scalar for three tokens while keeping each dot product in order. Monochrome exposure uses [WebAssembly](optics.c) only after comparing 64 real exposures against JavaScript and timing the last 48. Append `&optics=js` to an ocean URL to force JavaScript. Color planes use JavaScript. WebGPU remains experimental because the earlier hardware pilot changed three bits and per-fish upload costs were high.

Run from the repository root with Node and Playwright available. Serve the repository on port 8758 for the browser checks.

```sh
ref=$(mktemp -d)
git archive b25d288 | tar xf - -C "$ref"
node smooth-check.cjs "$ref"
node smooth-browser.cjs
node smooth-trace.cjs
node live-browser.cjs http://127.0.0.1:8758/
node plastic-mind-browser.cjs http://127.0.0.1:8758/
node ocean-browser.cjs http://127.0.0.1:8758/
node cones-browser.cjs http://127.0.0.1:8758/
```

To rebuild the bundled module with Zig 0.13.0, keep floating-point contraction disabled.

```sh
zig cc --target=wasm32-freestanding -O3 -mbulk-memory -ffp-contract=off -nostdlib -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=65536 -o optics.wasm optics.c
```
