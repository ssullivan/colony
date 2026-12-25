# The Adaptive Decision Maker · v69

[Compare two memories](https://ssullivan.github.io/colony/#learning-safety). Both grazers remember a harmless Rose touch 240 ticks ago and a harmless Honey touch six ticks ago. Rose is closer. One fish has lived among predictable colors. For the other, earlier experience often stopped being useful. Which meal is worth the longer swim?

Select **Freeze weights**. Both now head for Rose. Restore **Each fish’s own** and move the delay slider. The changing-reef fish starts preferring Honey once the older observation has lost enough of its value. Try **Both stung** to see when one fish will reconsider an old warning.

To use the learner in the simulation, choose **Set up a reef** and start the new sea. It selects Combined, local pain, seasonal gardens and **Learn color reliability**. You can also choose this anemone option under Restart. The default sea and existing saves keep their previous ecology. This is a direct contact learner. The separate social reef modes still use their own rules.

## What changes inside a fish

The [previous diagnostic](BODY-OR-CURRENT.md#can-a-fish-remember-safety) isolated a failure in steering. The earlier fast learner stored a harmless touch as zero and an unknown color as missing. Both passed the same danger threshold, so the nearer one usually won.

The [new learner](reliability.js) stores the last clear outcome and age of contact for each color. It only receives the pigment, the animal’s own age and the strongest increase in its six contact pain channels. A rise over 0.15 counts as a painful touch. Contacts while any of these channels already reads at least 0.55 are ambiguous and skipped. Newborns get fresh memories. The learner never receives the color key, time to the next season or an answer about a flower it did not touch.

Each fish keeps three estimates of how long a color stays informative. Their time constants are 20,000, 340 and 22 ticks. Each starts with a 50% risk for an unknown color. After a clear touch its prediction is

```text
risk = 0.5 + 0.94 × (last harm − 0.5) × exp(−elapsed / time constant)
```

Initial weights are 50%, 30% and 20%. Each repeat encounter scores the three forecasts made from that color’s previous observation. The weights are multiplied by the likelihood of the new observation and normalized, then mixed with 2% of the initial weights. Only then is the old observation replaced. A surprise can change how long this fish trusts a different color. That transfer is the point of the experiment.

The [approach controller](anemones.js) ranks visible, reachable anemones within the existing foraging range. It adds 48 times the predicted sting probability to rounded range, prefers lower costs and skips risks above 72%. The three timescales, neutral prior, cost tradeoff and refusal threshold were chosen by design. The weights are learned during each lifetime. No search over possible routes or explicit reasoning about seasons is involved.

## One contact

We repeated the [paired decision test](touch-choice.cjs) with 12 grazer founders and 1,152 balanced arrangements per condition. The fish received only the contact memory in a fresh body. The two colors appeared on both sides, at both distances and in both storage orders. One color was safe. The hidden key was removed before steering.

| First experience | Earlier fast touch | New learner |
| --- | ---: | ---: |
| Harmless | 576 safe choices | 1,152 safe choices |
| Sting | 1,152 safe choices | 1,152 safe choices |
| Two fresh stings | 1,152 refusals | 1,152 refusals |

Each fish supplies multiple first choices. With one lesson the weights have yet to change. The improvement comes from distinguishing safe from unknown when ranking targets. The school’s sealed seas were left untouched.

## Does the learned timing change a decision?

The [controlled study](reliability-study.cjs) uses 12 random seeds with 128 histories per seed per condition. Each learner experiences 16 touches of two training colors at 42-tick intervals. Hidden boundaries have a random phase. At each boundary each color independently draws a new outcome with equal odds. The stable condition has no boundaries.

The test uses two other colors, both previously safe. The near one was last touched 160–339 ticks ago and the farther one six ticks ago. Their ranges are 32 and 44. Sides and iteration order vary. Only the examiner knows what changed between those touches and the decision. We score both risk forecasts against the current outcomes and count how often the chosen target would sting. The fish do not swim the route in this test. The interactive illustration uses a shorter, deliberately balanced lesson history.

| Hidden redraw schedule | Frozen weights, sting choices | Learned weights, sting choices | Mean chosen range, frozen → learned | Mean squared prediction error, frozen → learned |
| --- | ---: | ---: | ---: | ---: |
| Stable | 0% | 0% | 32 → 32 | 0.0215 → 0.0032 |
| Every 470 ticks | 26.9% | 25.5% | 32 → 32.3 | 0.1068 → 0.1087 |
| Every 96 ticks | 52.3% | 9.8% | 32 → 42.6 | 0.1953 → 0.1537 |

In frequently changing conditions the paired reduction was 42.45 percentage points (95% t interval 39.35–45.55 over 12 seed means). Transplanting only the weights of a fish from the stable condition raised sting choices back to 52.3%. Moving the changing-reef weights into the stable condition increased mean chosen range to 42.6 without preventing any stings.

A fixed short memory did even better in the fastest condition (3.8% sting choices), but always picked the farther target in stable water. With occasional changes the learned model made slightly worse probability predictions than frozen weights. The design rewards recognizing the local rate of change. The two test colors have exactly the same redraw schedule as the training colors. [Saved controlled results](reliability-study.json)

## What happens in open water?

We ran 12 paired five-basin seas, starting with 93 grazers and 15 hunters per sea. Each used the long-life fixture, learned propulsion and meal sites, moving water, prey and 12 gardens per basin. At tick 451 a stinging color and a safe color traded places. We stopped at tick 900. All three policies received the same initial worlds. Their paths and subsequent experiences could diverge.

| Outcome across 12 seas | Earlier fast touch | New ranking, frozen weights | New ranking, learned weights |
| --- | ---: | ---: | ---: |
| Visits | 6,442 | 6,499 | 6,487 |
| Stings | 2,450 | 2,308 | 2,347 |
| Founding grazers alive | 702 | 715 | 720 |
| Offspring reaching age 180 | 218 | 240 | 236 |

Compared with fast touch, the new controller took 8.58 fewer stings per sea (95% interval 1.77–15.40 fewer). There were 1.50 more founding grazers alive per sea (−0.73 to +3.73) and 1.50 more offspring reaching adulthood (−0.57 to +3.57). Neither demographic result was conclusive. The saved field `net` counts harmless contacts minus stings. A safe contact only provides food if local algae can pay for it.

Freezing only the reliability weights kept the reduction in stings. Relative to this control, learning the weights resulted in 3.25 more stings per sea (−4.06 to +10.56), 0.42 more founding grazers alive (−1.56 to +2.40) and 0.33 fewer adult offspring (−1.75 to +1.08). The results support using safety when ranking targets. They give no clear evidence of an additional benefit from adapting the weights in these seasonal seas.

We also scored both sets of weights on the exact same 3,062 repeat contacts of the adaptive founders, including fish that died. The adaptive mean squared error was **0.0952**, compared with **0.0902** for fixed weights, averaging each sea equally. The paired difference was +0.0051 (95% interval +0.0037 to +0.0064). A better first choice in a controlled trial does not guarantee a more accurate forecast in the sea. There were only 2.74 scored repeat contacts per founding grazer on average, versus 14 in the controlled timing test. The sea had a single partial change. Animals also influence which experiences they get by avoiding risky targets.

[Paired sea data](reliability-seas.json) · [Frozen policy data](reliability-fixed.json)

## Reproduce

Run from Colony’s root. The browser check requires Playwright and Chromium. The controlled study recomputes all choices and compares them to the saved results. Add `--save` to replace those results.

```sh
node reliability-check.cjs
node touch-choice.cjs
node reliability-study.cjs
node reliability-seas.cjs
node reliability-fixed.cjs
node reliability-browser.cjs
```

To regenerate the free swims, use a separate Node process per sea. Run the paired comparison first.

```sh
out=$(mktemp -d)
for i in $(seq 0 23)
do
  node reliability-seas.cjs --one "$i" > "$out/$i.json" || exit 1
done
node reliability-seas.cjs "$out"
fixed=$(mktemp -d)
for i in $(seq 0 11)
do
  node reliability-fixed.cjs --one "$i" > "$fixed/$i.json" || exit 1
done
node reliability-fixed.cjs "$fixed"
```
