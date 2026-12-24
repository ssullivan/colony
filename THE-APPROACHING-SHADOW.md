# The Approaching Shadow · v51

[Try the tank](https://ssullivan.github.io/colony/#shadows) · [Open-water scores](shadows-results.json) · [Tank scores](shadow-control.json)

The [previous test](experiments/trust-sparse/README.md) found that a grazer could adjust its overall caution but struggled to rank an approaching alarm above calm water. What if the bottleneck was what it could see?

The new sense picks up the apparent size, direction, growth and colored spots of nearby swimmers. Even size alone gave a useful early warning. Learned associations helped at one particular decision threshold. They also caused a grazer to dodge harmless lookalikes, especially if its most recent lesson was frightening.

## Try it

Open **Silhouettes**. The tank borrows the selected animal’s inherited wiring and starts with blank visual weights. Two swimmers approach in turn. One elicits the grazer’s existing close alarm. The other passes quietly. Then two harmless swimmers approach with the same markings as the first pair.

* **Swap memory** replaces only the visual weights with those of a copy trained with the opposite assignment. **Erase memory** removes the learned correction.
* Switch to **Lookalikes**, open **Which cells remember?** and change the lesson order. Purple dots belong to both active sets. The last lesson can change the warning for both patterns through those shared cells.
* **Rushing closer** increases apparent growth. Even a grazer with no learned weights will dodge both in this test.

The tank leaves the world untouched. To try the live system, choose **Watch only**, **Motion alone**, **Learn markings** or **Misread markings** and apply it to all basins. Watch learns silently. Motion ignores the learned correction for steering. Misread shifts each pigment by one of four colors at decision time while learning from the original view. Switching among these modes preserves the weights and drops the unfinished view and lesson. **Off** clears visual memory and is the default. A new sea can also enable silhouettes at setup.

## What reaches the brain

Every two ticks an awake grazer can see up to four large silhouettes within 1.7 times ordinary sight, capped at 144 units. The field wraps horizontally and omits a rear blind cone. Rocks, arches and the existing visibility rules can hide neighbors. Both renderers show the markings when this feature is on.

The [sensor](shadows.js) quantizes apparent width to 1/128 radian and three body-relative direction components to sixteenths. Above a width of 0.125 radians it resolves five patches, drawn from the existing four [pigments](markings.js). It estimates growth by matching a compatible view nearby in the previous frame. A turn, occlusion or crossing can break the match. Two bodies can share a pattern. No absolute position, true speed, distance, role label or swimmer ID enters the visual predictor. The simulator uses ID to assign markings. Role affects physical size, detectability and the old close alarm, so a good forecast can exploit those correlations.

The largest **warning** gets attention. With no visible swimmer the warning is 0.008. Otherwise the starting rule is

```text
size    = clamp(width / 0.65, 0, 1)
growth  = (width − previous width) / max(0.08, previous width)
warning = 0.016 + 0.04 × size + 0.22 × clamp(6 × growth, 0, 1)
```

Unmatched views have zero growth. A 48-element vector encodes five pigments, five compressed adjacent pigment pairs, size, expansion, contraction, direction, squared size and whether the spots resolved. The pair encoding can collide. The [mushroom body](MUSHROOM-BODY.md) reuses the same 512 cells and 3,072 inherited connections as food, with a fresh projection of this visual vector. The 26 winners read a separate, private set of 512 weights allocated on first visual feedback. The clipped sum of the motion warning and mean active weight is the learned warning. The visual and taste systems share wiring and keep separate lessons.

Every eighth tick without a current alarm starts a forecast. Its target is any close alarm over the next eight ticks. The existing alarm detects a visible hunter within 72 units subject to sight, shelter and other checks. **Any hunter** can set it off. A grazer can blame the wrong silhouette. The new system forecasts the old sensor, which is an imperfect substitute for actual capture risk.

When the outcome arrives, add 0.48 times the residual against the current unclipped prediction to each of those 26 saved weights, bounded to [−1, 1]. A blank view receives no weight update. The next prediction is made before feedback from the same tick. Sleep and migration drop pending lessons. Frozen learning pauses updates. Offspring inherit the usual mutated wiring and start with no visual experience.

Steering requires a Combined sea with predation, evasion, memory, forecasting and reinforcement. On a free stroke a warning of at least 0.15 can turn the grazer away or send it into reverse. Feeding, existing alarms, breathing, pain and other urgent actions can preempt the dodge. It pays ordinary movement costs. The experiment adds no separate metabolic charge for processing an image.

## Same approach, different lessons

The [tank](shadow-trial.js) prescribes two paths at the same bearing. The smaller grazer comes proportionally closer so the observer sees matching angular size and growth. The hunter crosses the ordinary close-alarm threshold after the prediction. Each lesson runs through the real detector, delay and weight update. The test reads the resulting motor command without moving the observer. It isolates one association, with no other swimmers or competing actions.

Across 1,116 founder copies from 12 seas, all dodged only the alarm pattern on the fixed distinct pair with the alarm lesson first. Swapping the learned weights reversed 1,000 choices. Erasure removed every split. A rapid approach made every observer dodge both.

For a second test each observer received a randomly generated pair. With the alarm first, **1,075 of 1,116** dodged only its pattern. With the identical pair in reverse lesson order, **667** succeeded. Only 667 succeeded in both orders. A late alarm raises weights shared with the quiet pattern, leaving no later quiet example to correct them. Swapping in the opposite assignment also yielded 667 correct reversals.

| Identical patch positions | Pairs | Mean shared cells of 26 | Errors, alarm first | Errors, alarm last |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 268 | 3.68 | 0 | 46 |
| 1 | 449 | 4.50 | 0 | 124 |
| 2 | 275 | 6.01 | 5 | 158 |
| 3 | 101 | 9.10 | 16 | 98 |
| 4 | 23 | 13.87 | 20 | 23 |

Only 23 pairs shared four spots. No random pair matched all five. These counts describe this training schedule and threshold. They give evidence for learned visual associations under controlled conditions. They leave individual recognition in crowds open.

## Forecasts on identical swims

Twelve seeds, `penumbra-0` through `penumbra-11`, each began with 93 grazers and 15 hunters across three connected basins. Each ran for 360 ticks with the v49 matching tap and v50 learned feeding rule. Watch mode let us compare all forecasts on identical paths. The grazers issued 37,296 visual forecasts and completed 35,392. We kept the **24,161** with a matching forecast from the existing personal model, which can skip ongoing maneuvers. Its observed outcome had to match exactly. Interrupted or unfinished lessons received no invented label.

Only **407** matched windows led to a close alarm. A silhouette was visible at issue in 12,684 windows. Spots resolved in 12,439. In 8,858 the observer had already completed a lesson on that pattern. The results apply to this subset of matched windows and omit deaths before settlement.

| Warning | Rank ↑ | Mean squared error ↓ | Caught at 0.15 ↑ | False alarms at 0.15 ↓ |
| --- | ---: | ---: | ---: | ---: |
| Current personal forecast | 49.7% | .01586 | 11.8% | 0.34% |
| Any shape present | 62.7% | — | — | — |
| Size alone | 70.5% | .01658 | 0% | 0% |
| Size and motion | 72.1% | .02001 | 20.8% | 8.04% |
| Learned correction | 67.1% | .01780 | 31.1% | 5.85% |
| Shifted pigments | 68.2% | .01876 | 22.7% | 6.84% |

Rank compares an upcoming alarm to quiet water in the **same grazer**, counting ties as half. We averaged across its pairs, then over eligible grazers in each sea, then across seeds. There were 253 eligible grazers and 6,368 pairs. Other metrics average within each sea, then equally across seas. Caught and false alarms use separate denominators of future alarm and quiet windows. These are warning rates before motor priorities apply.

Approximate 95% intervals use the 12 paired seed differences and a Student t multiplier of 2.201. They are exploratory, with several comparisons.

* Size and motion improved rank over the current forecast by **22.45 percentage points** [18.38, 26.52]. The increment over size alone was uncertain at 1.65 points [−0.78, 4.08].
* Compared with motion, learning **reduced** rank by 5.05 points [−7.96, −2.14]. At 0.15 it caught 10.36 points more alarms [4.41, 16.30] and gave 2.20 points fewer false alarms [−2.87, −1.52]. Different thresholds could change that tradeoff.
* Correct pigments lowered mean squared error by 0.00096 [0.00054, 0.00139] compared with shifting them at prediction time. Shifting also changes which visual inputs activate the sparse cells. This control alone cannot establish identity recognition.
* The original forecast had the smallest average error. Quiet windows dominate that score. Stronger discrimination and lower overall error answer different questions.

## Free swimming

Four independent populations per seed started from the same conditions and could diverge after the first changed action. Figures below count founding grazers. Dead fish contribute zero remaining energy.

| Rule | Early dodge strokes per founder | Remaining energy | Alive |
| --- | ---: | ---: | ---: |
| Watch only | 0 | 44.47 | 75.54% |
| Motion alone | 0.64 | 44.60 | 75.36% |
| Learned markings | 0.60 | 43.91 | 75.72% |
| Misread markings | 0.59 | 43.66 | 74.73% |

Learned steering changed survival by **+0.18 percentage points** [−1.09, 1.44] compared with watch, and +0.36 [−1.30, 2.01] compared with motion. Fewer than one early dodge stroke per founder left little opportunity to influence survival. The next useful test is to vary lesson order and the number of encounters while keeping the visual evidence fixed.

## Reproduce

Run from the repository root. The report reads the committed scores. The final three commands regenerate the two data files and report. The browser check requires Playwright and Chromium. Pass a served URL to include the interactive results tables.

```sh
node shadows.cjs
node shadows-report.cjs
node shadows-browser.cjs
node shadow-control.cjs > shadow-control.json
node shadows-study.cjs > shadows-results.json
node shadows-report.cjs
```
