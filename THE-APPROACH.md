# The Approach · v61

[Replay the two swims](https://ssullivan.github.io/colony/#approach). At the default start the fish faces away from the rim. The pickup controller reaches the shell quickly and pushes it over the edge. The trained swimmer circles the piece first. Try a start at 180° and then a heavy pebble. The lab pauses the sea. Its sliders and replay operate on separate bodies.

**Set up a sea** selects the Combined brain, surges, the trained builder and optional roll. The normal pond defaults stay unchanged. Roll also works independently of building in a new Combined sea. The inspector shows pitch, yaw rate and, when enabled, roll. Reopen **Compare swims** to inspect a fish with a large bank angle in the current basin.

## What moves

* **Yaw** changes heading with rotational inertia. **Pitch** gradually tilts the body nose up or down by up to 0.78 radians (about 45°). Forward propulsion follows that angle and reversing flips the axial force. Independent fin strokes can move an almost level animal vertically.
* **Roll** rotates the body around its length. An [inherited readout](ledges.js) uses turn and dive commands, yaw rate, roll, pitch, one temporal signal and one deep feature. Seven private weights mutate at birth. A damped response follows its target with a hard limit of 1.4 radians (80°). A resting swimmer returns toward level. There is no scripted bank for a given turn.
* With a bank angle θ, fin effort F contributes F cos θ in depth and −F sin θ sideways. At 45° each component is about 71% of the original effort. The [depth](column.js) and [horizontal](pond.js) updates then apply inertia and drag, so these percentages describe force, not distance. A full stroke still costs the same and holding or changing a bank costs extra. This simplified model keeps fin force independent of pitch. It does not simulate full fluid dynamics or allow a complete barrel roll.
* [WebGL](aquarium.js) rotates the mesh and fins before pitch and yaw. The flat Canvas fallback approximates banking through the projected fins and eye.

## How the route emerged

The [new motor network](approach.js) has 81 parameters. Nine inputs describe the bearing to the piece and direction from piece to rim (two components each), range, mouth gap, yaw rate, forward velocity and broad shape. Six tanh units feed turn, forward thrust and contact. The older [builder](builder.js) still scores candidates, maintains object memory and controls dive. It handles carrying. The new network takes over an intended push when the fish can see the piece and rim.

[Training](approach-train.cjs) began with zero weights. In each of 160 generations we tried 42 paired positive and negative perturbations on the same 14 random courses. We combined the ten highest scoring changes by rank. A separate set of 120 courses selected the checkpoint. The score rewards getting close with a favourable heading, contact, progress toward the rim and delivery. It charges 0.008 per stroke. We supplied those objectives and the body mechanics. We supplied no target path.

Another 2,048 pushes fitted the initial value of choosing this maneuver. In the [live sea](nests.js) the fish samples push or carry before contact, using its own estimates. A match to the previous shape and relative position keeps the intention across strokes. A lookalike can fool it. Contact still needs a visible piece near the mouth. Hunger, escape and breathing can interrupt building. Each animal updates the handling values from its own observations and the [brace values](A-LITTLE-PUSH.md) from returns. The route weights themselves stay fixed during life. Roll evolves separately and was absent from course training.

## One push in still water

The [course](approach-trial.js) uses horizontal drag, yaw inertia, a mouth and the same shelf physics as the pond. It omits currents, other animals, vertical control and interruptions. Each method got the same 1,024 fresh starts per material, with up to 64 strokes per attempt. The error is the mean angle away from the target at contact. Strokes include failed approaches and exclude the slide.

| Material | Method | Contacts | In rim | Strokes | Error |
| --- | --- | ---: | ---: | ---: | ---: |
| Shell | Direct | 1,024 | 163 | 6.33 | 88.2° |
| Shell | Learned | 1,003 | 977 | 29.83 | 7.4° |
| Pebble | Direct | 1,024 | 0 | 6.25 | 92.9° |
| Pebble | Learned | 1,008 | 0 | 28.17 | 9.5° |

The heavy pebble cannot travel far enough in one push at these distances. In the sea a fish can pick it up. In the [two-piece demo](https://ssullivan.github.io/colony/#nudge) it can transfer momentum to a shell.

## Free swimming

We repeated the 12 three-basin seeds from [v60](reward-results.json) with and without roll for 900 ticks, starting with 93 founding grazers per sea, Long lives, the food web, kelp and surges. [Saved results](approach-results.json) contain each new run. Values are totals. A single collision can move multiple pieces. Arrivals count pieces sliding into rims. Placements count hand deliveries, the occasions when a fish gets to press or wait. Young are grazers reaching age 180 during the run.

| Builder | Pushes | Arrivals | Falls | Placements | Shelters | Founders alive | Young |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Carry only | 0 | 0 | 0 | 1,726 | 404 | 596 | 195 |
| Beginner | 836 | 50 | 361 | 1,261 | 252 | 603 | 192 |
| Practised | 161 | 28 | 56 | 1,581 | 360 | 595 | 180 |
| Learned approach | 455 | 422 | 0 | 975 | 223 | 615 | 161 |
| Learned approach with roll | 453 | 429 | 0 | 920 | 210 | 617 | 171 |

**Accurate pushes did not translate into more shelters.** Compared with practised builders, learned approaches added 32.83 sliding arrivals per sea (descriptive 95% paired interval +27.34 to +38.33) and lost 11.42 shelters (−14.53 to −8.30). The new builders spent 52,681 strokes lining up. They chose 3,371 push approaches but made only 455 pushes. The choice learner charges direct handling costs and gets no lesson for most abandoned approaches. The timing of the choice, the prior and the route all changed together. These runs cannot isolate the cost of circling.

**Banking had no clear effect here.** Enabling roll changed shelters by −1.08 per sea (−4.08 to +1.91), founder survival by +0.17 fish (−2.21 to +2.54) and young reaching 180 by +0.83 (−1.28 to +2.95). Each interval uses the 12 paired sea differences and a t multiplier of 2.201, without multiple comparison adjustment. This is a short test on familiar seeds. It tells us little about sustained evolution of the roll weights.

The next test is to let the choice learner account for elapsed strokes and abandoned attempts, then compare against carry-only fish on unseen seas. A practical outcome is how many young reach adulthood.

## Reproduce

Run from the repository root with Node. The browser test needs Playwright and Chromium.

```sh
node approach-train.cjs --check
node approach-check.cjs
node approach-study.cjs
node approach-browser.cjs
```

To regenerate the new sea data, run the following. The last command verifies the measurements and updates the saved results.

```sh
out=$(mktemp -d)
for i in $(seq 0 11); do
  for mode in angle bank; do
    node approach-study.cjs --one "$i" "$mode" > "$out/$i-$mode.json" || exit 1
  done
done
node approach-study.cjs "$out"
```
