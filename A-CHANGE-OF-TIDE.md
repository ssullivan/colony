# A Change of Tide · v44

[Open the reversal lab](https://ssullivan.github.io/colony/#tide) · [Previous transplant experiment](REEF-LEARNING.md)

A grazer that remembers being stung has a problem. Once it avoids a color, it may never discover that the color is safe again. This release tests two ways to revise that prediction. A grazer can learn quickly from its own unexpected touch. It can also watch another swimmer make contact.

## Try it on copies

Open **Reverse the reef**. The three copies share a history of Rose and Ice stings and a safe Honey touch. Change the reef so Rose becomes safe and Honey stings. Their predictions stay the same until they get evidence.

* **Watch a visit** three times. Only the observer with sight will approach Rose. Its predicted pain falls from 80.2% to 44.1%, 26.1% and 17.0%, crossing the 18% threshold.
* Choose **Honey**. One visible recoil is enough for the observer to skip it. Turn on **Look away before the reaction** before the visit to prevent the lesson.
* **Reset copies**, reverse again and **Touch directly**. Both fast learners accept Rose after one safe encounter. In the same controlled sequence the original model needs 61 safe touches. This number depends on the particular training sequence and sensory conditions.

The lab resets body position, energy and acute pain between presentations. Each copy retains its own cue memories. Direct touches are forced even when the grazer would avoid them. The illustration shows who watched and who withdrew. The scores and visit decisions use the simulation’s contact, reflex, vision and steering code.

## What changes in the sea

In a Combined pond with local body signals, choose **Watch neighbors** and **Seasonal** under **In the live sea**. Apply to all basins. Every 450 ticks one safe color and one dangerous color trade roles. The other two keep theirs. The order is seeded independently of movement. **Swap colors now** changes the chemistry immediately and **Reveal risks** shows the observer the current key. A change alone never writes to a fish’s memory.

The original v43 approach policy still checks whether a visible colony is closer than ordinary food. A pain forecast above 0.18 vetoes that approach. Accidental touches still happen. Closed colonies ripple and stay unavailable for 120 ticks.

### Two sources of evidence

Each grazer has up to four fast estimates, one per visible pigment. The slow scent and episode stores remain active. Until a first observation, steering uses their original prediction. An observation moves a fast estimate toward a sensory target by a fraction of the prediction error. After that, the forecast uses 90% fast estimate and 10% slow prediction. The fractions and decision threshold are hand tuned.

| Observation | Target | Fraction of error corrected |
|---|---|---:|
| Own touch | Largest rise across six skin signals | 96% |
| Neighbor visibly curled | 0.8 | 68% |
| No visible curl on the next stroke | 0 | 50% |

Strong existing skin pain can mask a new touch. The fast update skips direct observations if a skin channel is already at 0.55 or above. Newborns start with empty memories. Sleep, disabled learning and frozen weights prevent new observations. Updates never use calorie changes or the hidden color key.

In the first frame an awake grazer must see both the closing colony and a nearby grazer. The simulation pairs the colony with the nearest grazer within 15 units, excluding observers inside the contact radius. In the second frame the observer must still see that swimmer. Each sighting checks range, a 240° field around the swimming direction and occlusion by rock or ledge. Losing a swimmer between basins drops the observation. Internal IDs track the pair for one stroke. Only the pigment and a binary posture cue enter the fast predictor.

A withdrawal command bends the swimmer’s spine in the 3D renderer. The simulated eye receives that posture signal directly. There is no image recognition. An unrelated collision can look like a sting. A fleeing swimmer may suppress its reflex. The **Misbound colors** control attaches the reaction to the next pigment in a fixed four-color cycle.

## Seven copies of each sea

All 24 new seas started with 93 founding grazers and 15 hunters in three connected basins. For 450 ticks everyone used v43 learning. We forked the whole world and enabled the assigned policy at the split. The four changing copies experienced the same hidden swap at tick 451. The stable copies kept the original colors and ran the first three policies. All branches ran until tick 900.

We measured every founding grazer still alive at the split. To test the same cue repeatedly, we saved its original combination of pigment, pressure and smell for each color. At 150, 300 and 450 ticks after the split we applied each current memory to those cues without teaching or moving the grazer. We retained the last memory at death, so a late probe can describe a dead fish’s last disposition. Crossing the threshold on this test does not mean the fish reached an anemone.

The split included **1,511 founding grazers**. Of these, 534 had a warning for the color about to become safe. All 1,511 accepted the color about to become dangerous. We averaged the percentages within each sea, giving the 24 seas equal weight. Intervals below use paired differences and a 95% Student t interval across seas. These are exploratory comparisons without a correction for multiple testing.

### After 450 more ticks

| Changing reef | Lifted obsolete warning | Learned new warning | Stings | Anemone energy | Survived |
|---|---:|---:|---:|---:|---:|
| Original | 3.0% | 30.3% | 0.738 | +2.28 | 56.8% |
| Fast touch | 23.7% | 36.6% | 0.711 | +3.29 | 56.5% |
| Fast touch and sight | 29.1% | 42.8% | 0.667 | +3.34 | 56.1% |
| Sight linked to wrong color | 23.9% | 38.8% | 0.698 | +3.03 | 55.7% |

Stings and anemone energy are per grazer present at the split. Each harmless contact gives 10 energy and each sting costs 10. This accounting excludes travel and other food. Survived is the share of the split cohort still alive at tick 900. In the raw results, `energy` is the sum of living founders’ body reserves. The anemone contribution is `10 × (visits − 2 × stings)`.

**Revising a warning.** Fast touch alone lifted 20.7 percentage points more obsolete warnings than the original model (17.9 to 23.5). Adding observation lifted another 5.4 points (2.0 to 8.7) and helped grazers acquire new warnings by 6.1 points (4.5 to 7.7). Correctly paired sight beat the wrong-color control by 5.1 points for lifting obsolete warnings (0.5 to 9.7). Most old warnings persisted even with both sources of evidence.

**The cost of caution.** Adding observation to fast touch reduced stings by 0.044 per grazer (0.019 to 0.069 fewer) and visits by 0.083 (0.033 to 0.134 fewer). The energy difference was +0.05 (−0.40 to +0.50). Survival differed by −0.39 percentage points (−1.86 to +1.08). The study does not establish a survival benefit.

**Stable control.** On the corresponding color that remained dangerous, the original, touch and sight groups lost 1.2%, 1.0% and 1.5% of their warnings. The stable sight group earned 6.05 anemone energy per grazer versus 5.59 with fast touch alone, a difference of +0.46 (0.18 to 0.74). No policy had a clear survival advantage. All grazers in a branch share its policy, so competition and who is available to observe can also affect the results.

[All sea-level outcomes](turnover-results.json) · [Forks and probes](turnover-study.cjs) · [Mechanism](turnover.js)

## Did a witnessed reaction actually change steering?

We ran eight additional 900-tick seasonal seas with observation enabled from birth, including descendants. We recorded 1,492 lessons and excluded four from frames with multiple candidate sightings for the same observer. Of the remaining 1,488, 549 involved a visible recoil. Against the color key at the reaction tick, 24 recoils were false alarms and 56 quiet responses occurred near a dangerous color. This comparison can straddle a color change.

For up to 120 ticks we temporarily restored the previous fast estimate for the observed pigment and asked the same fish to decide again. The original estimate was put back before the real decision was committed. Another update for that color superseded the test. We only checked strokes with an anemone approach or veto. That left 1,022 lessons with an eligible stroke and 24,152 paired decisions. We counted the first change per lesson where the targeted color or absence of a target changed **and** a motor command differed by more than 0.000001.

| Change caused by retaining the observation | Lessons |
|---|---:|
| Passed up a color that stung | 109 |
| Passed up a safe color | 10 |
| Newly approached a safe color | 1 |

These 120 changes show that observed reactions can affect decisions. They mostly prevented approaches. They are repeated events from the same seas, and several lessons could affect a single decision. We did not simulate an alternate future for each one. The audit cannot say how many stings were actually prevented, or whether a different target was better.

[Inspect all changed decisions](witness-results.json) · [Audit code](witness-audit.cjs)

## Reproduce

Run with Node 22 from this directory. The full reversal study uses eight worker processes. The separate replay audit uses two. A single seed can be run with `node turnover-study.cjs molting-0` or `node witness-audit.cjs lookout-0`.

```sh
node turnover.cjs
node reef-learning.cjs
node turnover-study.cjs > turnover-results.json
node witness-audit.cjs > witness-results.json
node turnover-report.cjs
node tide-bench.cjs
```

With Playwright and Chromium available, run `node turnover-browser.cjs`. Pass the hosted URL to include the downloadable studies in the test. The local file version works offline without those two panels.

The anemone search uses a spatial index over fixed positions. The index is rebuilt on demand after loading. `node tide-bench.cjs` and `node tide-bench.cjs delta` compare it with full scans, alternating the order of two identically initialized worlds and comparing all saved state every 40 ticks. All ten comparisons passed. Median time in anemone planning and contact fell from 1.085 to 1.007 ms and from 0.937 to 0.794 ms per three-basin tick in these Node runs. Timings depend on load and do not measure phone frame rate.
