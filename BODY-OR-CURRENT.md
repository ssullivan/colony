# Body or Current? · v68

[Open the experiment](https://ssullivan.github.io/colony/#body-current) and choose **Hidden weakness**. A and B see identical kelp, receive the same thrust commands and travel exactly the same distance. B has lost a fifth of its propulsion. A tail current conceals the loss. Select **Still water** to see how much of that change B carries into its next swim. Then swap the skin signals.

## What the fish learns

A swimmer feels the water moving over its body. A repeated view of kelp gives it a second estimate of motion, this time relative to the ground. Subtract the first from the second and the difference estimates the current. The learner receives rounded sensory readings and motor commands. Only the experimenter sees the fin multiplier, true current and coordinates.

The [earlier learner](LEARNING-TO-SWIM.md) used progress past kelp to calibrate its motor. In v68, each reliable 12-stroke comparison updates two estimates.

- **Propulsion** estimates horizontal travel through water per unit of effort. The fish filters its own thrust commands to match the delay of its skin receptors and projects travel onto that accumulated effort. After four initial samples, a fast estimate adjusts by 31% of the discrepancy and a slower personal reference by 1.2%.
- **Drift** estimates the current from the visual discrepancy. It updates by 35% toward each clipped measurement, rotates as the swimmer turns and retains 99.6% per stroke. Migration explicitly clears drift and unfinished landmark comparisons. The simulator supplies that boundary. The fish keeps its motor calibration.

For forward motion the controller subtracts estimated drift from the desired progress and divides by estimated propulsion. The correction is limited to 72–145% of requested thrust, up to full power. Rest, reverse, escape, withdrawal and breathing emergencies bypass it. Newborns start fresh. Existing saves retain their selected rule. The separation is designed into the estimator. What the animal learns is the value of each term.

## Identical visual histories

Each of 12 seeds supplies eight bodies. Each body swims four matched pairs with fin response factors of 0.70, 0.85, 1.15 and 1.30. Each pair has 96 baseline strokes followed by 144 altered strokes at 52% thrust. A swims in still water with changed fins. B keeps normal fins. The examiner solves the [drag equation](hydro.js) for a current that gives B exactly A’s ground travel on every stroke. The [flume](body-current.js) checks their rounded landmark views, too. The maximum measured travel difference was zero.

At stroke 241 both enter still water with their existing momentum. A retains its altered fins. They request 40% or 64% thrust, with 12 strokes before any further visual update. For each fish we measure the absolute fractional error in mean progress over the last four strokes relative to its original steady speed at the new request. The canvas also shows cumulative distance through the selected stroke. The table averages both fish equally across conditions, bodies and seeds.

| Motor estimate | Fins changed | Current only | Combined error |
| --- | ---: | ---: | ---: |
| Separate body and current | 6.47% | 6.47% | 6.47% |
| Earlier visual learner | 5.51% | 17.39% | 11.45% |
| Exchange skin signals after baseline | 20.71% | 16.74% | 18.73% |
| Freeze motor updates after baseline | 21.08% | 5.03% | 13.06% |

The earlier learner did slightly better when only the fins changed. The gain came from avoiding a lasting correction for a temporary current. The new learner ordered the two thrust commands correctly in all 384 pairs. Swapping the skin signals reversed the order. The paired improvement over v67 was 4.98 percentage points, with a 95% t interval of 4.72–5.23 across 12 seed means. The 384 pairs share bodies and conditions.

## When the changes cancel

In 12 further seeds with eight bodies each, A stays normal. B gets 80% or 120% propulsion and a cancelling current. Both fish maintain their original progress. Before the crossing the ratio of their estimates of B’s propulsion to A’s averaged **80.3% and 119.6%**. The earlier learner gave identical estimates to both swimmers.

At new requests of 36% or 68%, the new controller adjusted in the right direction in all 192 pairs. B’s travel error after the crossing fell from 20.45% to 8.09% for weak fins and from 14.72% to 3.04% for strong fins. These tests use a straight channel, level strokes, reliable landmarks and sustained changes. They do not establish that the fish can identify arbitrary injuries or infer when a current ends.

## What happens in the sea?

We ran 12 paired five-basin seas for 900 ticks, each starting with 93 grazers and 15 hunters. We kept the long-life setting, moving water, food web, learned meal sites and other settings in [the test fixture](expanse-check.cjs) the same. These runs use ordinary water and bodies without induced fin changes.

| Outcome | Earlier learner | Separate estimates |
| --- | ---: | ---: |
| Founding grazers alive | 681 | 684 |
| Offspring reaching age 180 | 222 | 206 |
| Bites | 11,856 | 11,713 |
| Harmful bites | 2,108 | 2,132 |
| Mean horizontal velocity error per stroke | 0.365 | 0.358 |

Paired differences per sea were +0.25 surviving grazers (95% interval −2.85 to +3.35) and −1.33 adult offspring (−4.63 to +1.97). Neither was conclusive. Estimated horizontal motion improved by 0.00685 units per stroke (0.00121 to 0.01249). Drift also persists longer in v68, so this comparison cannot isolate the cause of that small improvement.

## Can a fish remember safety?

A [separate diagnostic](touch-choice.cjs) checks the ordinary and fast anemone learners. For each of 12 new seas, we take one grazer and vary the ordered pair of colours, nearer target, side and storage order. Each layout gets a fresh copy with only the contact history transplanted. We remove the hidden sting key before asking for a turn. These are 1,152 balanced decisions per condition, with repeated copies of the same fish. They measure the first choice in an empty lane. They are independent of the school’s swimming exam.

Both steering modes picked the safe option 1,152 times after a sting and 576 times after a harmless touch. When both colours had stung in succession, both modes refused every option. Erasing the history returned either single-touch choice to 576 safe picks.

The fast store actually distinguishes a quiet touch (zero) from an unseen colour (missing). Steering rejects high risk and chooses the nearer acceptable target. That discards the distinction. An observer ranking the stored pulses with a neutral value of 0.5 for unseen colours identified the safe option every time after one touch. Swapping the two entries reversed every answer. This observer knows that one option is safe and the other harmful. It is a diagnostic of available information, and has no control over the sea. A useful follow-up would vary the reliability of a harmless encounter and test whether a fish can learn when to trust it.

## Reproduce

Run from the repository root. Omit `--run` to check the saved scores. The [PyTorch notes](python/) cover the optional batched learner.

```sh
node body-current-check.cjs
node body-current-study.cjs --run
node hidden-current.cjs --run
node optic-seas.cjs --split
node touch-choice.cjs
python python/check_optic.py
node body-current-browser.cjs
```

The last command requires Playwright and Chromium. To regenerate the open seas, run the following commands.

```sh
out=$(mktemp -d)
for i in $(seq 0 23)
do
  node optic-seas.cjs --split --one "$i" > "$out/$i.json" || exit 1
done
node optic-seas.cjs --split "$out"
```
