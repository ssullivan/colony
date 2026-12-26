# Colony · Smooth swimming with the full brain

**First milestone — follow a fish, rotate the camera and open its eyes without moving the simulation onto the UI thread.** Keep the same fish, the same water and the same decisions. Let the display move smoothly between completed strokes.

## What counts as success

These are proposed acceptance targets. Measure each mode separately on a real phone and a desktop with the RTX 3070. A desktop browser at phone width is useful for layout checks only.

| Measure | Target at 1× |
| --- | --- |
| Moving aquarium and camera | Aim for 60 frames/s on a 60 Hz display. At least 95% of frame intervals under 20 ms, 99% under 34 ms. |
| Touch, drag, zoom and selection | 95% of inputs produce a visible response within 50 ms. A selection can show a waiting indicator until its first real sample arrives. |
| Slow phones | If the 60 Hz target fails at the lowest display detail, offer a paced 30 fps mode. Report that result separately. |
| Fish time | Report completed ticks/s, median and p95 tick time, and actual versus requested speed. The existing 1× target is 20 ticks/s. |
| Faithfulness | Zero differences in the same-runtime reference replay for any default optimization. Exact raw camera bits and matching decisions, learning, offspring and ecology at equal ticks. |
| Stability | No growing queues or retained snapshots during a 10-minute run with repeated mode changes, saves and backgrounding. |

A 60 fps display can show a sea advancing at 10 ticks/s. At that rate the simulation is running at half of requested 1× speed. Show both readings. At 4× and 16×, keep controls responsive and report achieved speed. Drop superseded display packets if needed. Never discard an animal’s decision or learning step.

## Why this order

At commit `b25d288`, [Observe](live-controller.js) already uses [a worker](live-worker.js) and [interpolated poses](swim-frames.js). Selection, inspection and dialogs cause a worker handoff. In [the main loop](app.js), a single simulation tick can then occupy the UI thread longer than an entire frame budget. Inspect can also call `decide` again to draw a fish’s details. Interpolation currently stops after at most 140 ms, leaving pauses when a tick runs longer.

The local vision study used the monochrome controller with an experimental food patch. In one 40-fish paired run, average tick time went from 101.4 ms to 96.0 ms with WebAssembly exposure and 90.4 ms with the math changes included. All 2,560 decisions and final basin states matched after normalizing sparse storage. Even 90.4 ms needs another 1.8× throughput improvement to reach 50 ms per tick. Profile the color lab separately.

## 1. Measure and lock down the reference

- Add lightweight counters to the existing worker and display loops. Time sensing, exposure, encoding, neural passes, learning, physics, snapshot construction, transfer, saving and drawing. Keep the observer in its normal execution mode while timing it.
- Record frame intervals, long UI tasks, input-to-next-draw delay, displayed snapshot age, missed frames and memory. Measure while orbiting, following, viewing both eyes, changing fish, opening the brain, crossing a region and saving. Track image updates separately from display refresh.
- Use the pond and `unified-open-01` through `unified-open-03` as repeatable practice cases. Warm up for 15 seconds, record 60 seconds per mode, repeat three times in alternating order. Run a separate sustained phone test. Keep a fixed population setup, device, seed and speed for each pair.
- Add a headless comparison that stops at the first divergence and reports the seed, tick, fish and field. Compare the same initial world with and without viewers attached. Capture actual bits, motor and focus commands, chosen branch, recurrent state, learned weights, random streams, energy and births. Include save/reload and worker restart.

**Exit check:** One report separates display stalls from slow simulation, and a deliberate one-bit change trips the replay check.

## 2. Keep the worker in charge while watching

**Files:** [live-controller.js](live-controller.js), [live-worker.js](live-worker.js), [app.js](app.js), [deck.js](deck.js), [diet-ui.js](diet-ui.js), [camera-view.js](camera-view.js).

- Give the worker a subscription for a swimmer ID and a view. Keep the full world, genomes, mutable weights and learning history there. Send compact display data, a selected-fish summary and only the requested raw eye planes. Retain an explicit handoff for experiments that still require editable state.
- Record the displayed decision when it commits. Reuse its exposure, lens targets, attention and motor values. Label a preview explicitly when no stroke exists. Keep hypothetical probes on isolated copies. Opening a panel must never advance the fish.
- Reuse a small pool of transferable display buffers. Copy the requested eye planes into transport buffers so transfer cannot detach the fish’s own data. Send eye images on new strokes only. Update expensive text and charts at 5–10 Hz. Pause and export must use the exact same fish and tick.
- Tag messages with world generation, region, fish ID and tick. Ignore stale replies after restart or rapid selection. Follow migration, handle death explicitly and clear obsolete selections. Apply mutations to the world only at acknowledged tick boundaries.
- Preserve explicit pause, background, persistence and recovery behavior. Save from the worker, coalesce duplicate saves and test that a failed worker resumes from a consistent checkpoint. Keep the existing local path for offline use and unsupported workers.

**Exit check:** In a served pond and ocean, Observe → Inspect → Eyes → next fish → Observe keeps one simulation owner. Camera input stays responsive, raw pixels match the committed buffers and the same-seed world matches an unwatched run.

## 3. Smooth the aquarium independently

- In [swim-frames.js](swim-frames.js), buffer two completed poses and adapt the interpolation delay to recent worker arrival times with a bounded jitter allowance. Limit the queue to the latest useful pair. If the next tick is late, hold the last valid pose while allowing instant camera movement.
- Interpolate only display transforms. Follow the selected fish’s interpolated pose. Respect wraparound, angle crossings and region changes. Never blend meals, births, deaths, neural activations or one-bit images. Never feed display coordinates back to the brain.
- In [deck.js](deck.js) and [aquarium.js](aquarium.js), measure draw cost separately. Reuse geometry and typed arrays. Cull offscreen display meshes and cache static scenery. Reduce observer resolution, shadow updates, decorative particles and lighting samples in Auto only when measured frame time demands it. Restore gradually. Keep the fish’s own geometry, lighting, focus and visibility independent of display settings.

**Exit check:** Meet the frame and input targets during orbit, zoom and follow, including when a test worker delivers irregular snapshots. Repeating with Light and Full detail yields identical camera bits and simulation state.

## 4. Lower the cost of each stroke

Land one change at a time behind a comparison switch. Reprofile after each.

1. **Sparse image math.** Count each 8 × 8 patch once. Iterate nonzero patches in original order during encoding and training. Preserve the existing pending-field save layout by reconstructing it at the boundary, or version the layout explicitly.
2. **Transformer math.** Process three tokens together per weight row, preserving dot-product order and precision. Keep all nine tokens, all attention heads, private adapters and adaptive passes.
3. **WebAssembly optics.** Move exposure, attenuation, focal blur and bit packing into shared scratch storage for the rasterizer and Wasm module. Keep an exact JavaScript fallback and use the faster verified path per device. Check the warm-up cost and offline loading too.
4. **Profile again.** Target allocations, repeated computations and memory traffic in the remaining hot functions. Reuse scratch arrays only after confirming learning tapes and delayed outcomes own everything needed later. Stop optimizing a path when it no longer matters to the full tick.

Preserve both 256 × 256 cameras, every active receptor plane, independent focus, the GRU, selective SSM, 2,048 sparse neurons, workspace, Transformer, world model and learning schedule. Do not lower population, change physical time steps, omit distant brains, quantize learned weights or cap reflection passes to hit a frame target.

**Exit check:** A speedup must hold across repeated full-world runs and pass the reference comparisons. Compare monochrome, colored receptors and food shapes against their own matching baselines.

## 5. Keep WebGPU experimental until it earns its place

On the 3070 machine, median exposure for 80 views was 45.5 ms in JavaScript, 25.7 ms in Wasm, 170.8 ms with WebGPU uploads per fish and 35.1 ms in one batch. With inputs already resident on the GPU, exposure and readback took 4.1 ms. That figure excludes producing the images. Three pixels differed across 15.7 million binary samples.

- Prototype GPU-resident geometry, visibility, receptor filtering and encoding together. Read back compact features and the selected animal’s exact planes. Include queue waits, readback, power and contention with the aquarium in the comparison.
- Preserve the order in [pond.js](pond.js). A fish can move or consume something before the next fish sees it. Batching all fish against a frozen sea changes the experiment. Start with the two eyes and receptor planes of one decision, or independent training seas. Keep simultaneous observation as a separate research mode.
- Keep the CPU reference available. Promote a backend only when full-run time improves on its target hardware, the display stays responsive and the replay check passes. If a device loses GPU access, recover without repeating a committed step.

## Release checks

Extend [live-browser.cjs](live-browser.cjs), [ocean-browser.cjs](ocean-browser.cjs) and [plastic-mind-browser.cjs](plastic-mind-browser.cjs) to verify the new ownership contract, raw pixel export, save boundaries, stale packets and input latency. Preserve tests for deliberate handoffs. Run `vision-check.cjs`, `unified-check.cjs`, `frontier-check.cjs`, `plastic-mind-check.cjs` and `brain-record.cjs --check`. Repeat the color lab’s receptor, shape and export tests before enabling those modes. Report device results and remaining bottlenecks before changing defaults.
