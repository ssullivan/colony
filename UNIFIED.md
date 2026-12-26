# The unified brain

[Open the five-basin pond](https://ssullivan.github.io/colony/) · [Open the ocean](https://ssullivan.github.io/colony/?ocean=1&seed=unified-open-01)

Explore the [brain atlas](https://ssullivan.github.io/colony/brain.html) or start with the [interactive fish](https://ssullivan.github.io/colony/brain.html#anatomy). Open `brain.html` for the offline guide. The [vision interface](VISION-TRAINING.md) defines the two camera frames. [Trace connections](brain.html#connections/Cameras) from a recorded swimmer through camera projections, memory, attention and output neurons.

Choose **Brains** and follow a swimmer. The attention bars average four heads over eight workspace slots. The histogram counts all deliberations, including those that end in rest. The branch counter compares the first and final proposals using the same sampling draw. Even when the branch letter stays the same, its movement can change.

## One stroke

1. [Two eyes](retina.js) each expose 256 × 256 eight-bit grayscale pixels from an independent pose. On a 32 × 32 grid, each patch supplies brightness and four signed filter responses. A private learned mixture and projection produce twelve features per eye. [Pond](pond.js) interleaves them and routes them to the workspace, cortical and recurrent pathways. No detection list, object pairing, depth map, food label or payoff reaches the policy.
2. [Temporal](temporal.js) updates 16 GRU cells and 32 selective state-space units once. Their readouts, fusion features, deep cortical activity, clock, touch, pain, internal sensations and signals reach [the workspace](unified.js).
3. A sparse expansion reads 32 sensory values and 16 recurrent features. Each of 2,048 cells has six signed connections. The top 104 contribute a signed pattern and eight private predictions about the next observation. The prediction targets are four visual channels, hunger, breathing, distress and nausea. Only active rows receive corrections.
4. [Shared attention](shared-mind.js) writes eight 32-channel slots. A [four-head Transformer](plastic-mind.js) reads them with the last stroke and recurrent state. The same weights run one to four times. Each pass generates three continuous five-axis commands. A [learned transition model](futures.js) estimates one-stroke sensory changes. An inherited evaluator and a private value correction score the alternatives. Further passes receive the sampled proposal, predicted changes and probabilities.
5. The last pass controls [left and right lens focus](FOCUS-PLAN.md), yaw, signed thrust, dive, pitch, roll, jaw, lure, display, shell grip, release, nudge, wakefulness and chemical, sound and light signals. A neural rest choice silences movement and transmission. No legacy target selection, flight, pursuit, automatic tasting, steering blend or emergency wake path gets a vote. Body geometry, digestion, collision, breathing, reproduction and energy accounting still apply. Silvers and other food-web animals keep their own simpler simulation.
6. Real observations train the shared visual filters, sparse readouts, attention and prediction weights. The transition model and evolved reward network use consecutive active choices. There is no hand-written reward for reaching food or fleeing. Every fourth stroke launches prediction targets at 1, 4, 16 and 64 strokes, sharing the live reflection record. These longer forecasts are observational. Only the short transition model compares alternative actions. Replay trains rank-two adapters and the stopping policy. A child inherits mutated genes, never a parent's plastic updates.

## What the tests show

Run from the repository root with Node.js.

- `node brain-record.cjs --check` reconstructs the recorded neural connections. `node brain-browser.cjs` tests the interactive guide and the local connection interventions with Playwright.

- `node vision-check.cjs` checks packed pixels, partial occlusion, posture, independent focus, hidden payoff controls and private learning.
- `node unified-check.cjs` checks 704 live strokes and intervenes on copies of a hunter and a grazer. It holds wakefulness fixed during motor probes. Perturbing the GRU, SSM, sparse readout, workspace, Transformer or adapters changed the command in each tested fish. A forced fourth pass also changed the one-pass command. The test checks a real birth, a closed versus open jaw at contact, signed thrust under distress, freezing, erasure and read-only inspection.
- `node frontier-check.cjs` checks crossings, stored regions, energy and deterministic continuation. `node plastic-mind-check.cjs` checks Transformer gradients and delayed training on the earlier controls.
- `node unified-trial.cjs unified-open-01 900` runs the same seed and duration as [the saved pilot](unified-result.json). The pilot used the earlier single-view retina at commit `65dca22`. The observer counts completed decisions for fish still present at the end of each stroke. A bite means a swallow, before digestion. The energy check samples active regions every 100 ticks.
- Serve with `python3 -m http.server 8743`. With Playwright and Chromium available, run `node plastic-mind-browser.cjs` to check the worker, phone-width inspector, save/reload, main pond and restart.

In the pilot, 474 of 8,238 multi-pass swims ended on a different branch (5.8%). The observer saw seven swallows. At tick 900, 13 grazers and six hunters remained. This single seed tests the wiring. It cannot show whether a longer loop improves fitness or whether a lineage can sustain itself.

Founders use random inherited weights. No school checkpoint, teacher, scripted fallback or external training data is loaded into the unified controller. The historical social, route and dream policies are outside this decision path. The longer-term [research plan](UNIFIED-BRAIN-PLAN.md) includes specialized episodic recall and sleep consolidation that this version does not implement.
