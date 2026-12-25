# The Price of Time · v62

[Try swapping two memories](https://ssullivan.github.io/colony/#tempo). A builder that spends a long time approaching a shell might be better off picking it up. In [v61](THE-APPROACH.md), 3,371 planned pushes produced just 455 pushes. The original handling learner got no feedback about the rest.

## Which experience changes the next choice?

Each [new learner](tempo.js) has four private linear readouts with six weights each, initially zero. For pushing and carrying separately it predicts how long the job will last and the probability that the attempt will end before contact. The inputs are a bias, the alignment between heading and the direction from piece to rim, broad shape, separation from the rim, mouth gap and vertical gap. No object handle, target coordinates or eventual success flag reaches the predictions.

One committed simulation step counts as one tick. A matching remembered object keeps the attempt alive under kelp. A change of target or a break from building before contact ends it as interrupted. A successful grip extends the timer through release. A push extends it until the gesture's result becomes visible or the track disappears. Losing a moving piece supplies elapsed time and evidence of contact. It gives no delivery label. An exit from a basin or death censors any open timer. A surviving migrant keeps completed lessons.

Each completed attempt trains the chosen action's two readouts by normalized prediction error with learning rate 0.42. Durations saturate at 100 ticks. Interruptions have target one, all other completed attempts zero. A replacement choice on the same tick sees the preceding state because the inspector and planner are read-only. The interrupted lesson becomes available on the next tick.

The original handling estimate V still learns from visible or tactile outcomes minus handling energy. The new choice score is V × (1 − predicted interruption probability) − 0.012 × predicted ticks. A softmax with temperature 0.16 samples between the scores. The time price is a design choice and does not debit the animal's energy twice. The trial learns what a maneuver costs. It does not choose to cancel a maneuver halfway through based on the clock.

## Controlled transfer

The [two copies](tempo-lab.js) receive the same six successful carries costing 0.14 each and six successful pushes costing 0.08 each. The synthetic training records keep geometry fixed and vary duration alone. Test both on the same aligned shell. These are exact probabilities under the policy, rounded to whole percentages.

| Duration weights | Blue pushes | Green pushes |
| --- | ---: | ---: |
| Blue practised at 12 ticks and green at 48 | 78% | 21% |
| Swap only the duration weights | 21% | 78% |
| Erase both duration estimates | 59% | 59% |

One extra interrupted approach by Green reduces its probability with time erased to 12%. The unsuccessful attempt cannot change the value of a delivery it never made. It can change the chance of reaching the piece. The live panel performs the same probe on a resident without updating it.

## Free swimming

Five treatments ran for 900 ticks on each of 12 new seeds, undertow-0 through undertow-11, each with three connected basins, Long lives, the food web, kelp and surges. All used the same brace learner. Carry only and v61 use the old systems. The three new treatments fit both predictions and differ in which are used at choice time. Roll and the later pleasure experiment were off. The main outcome is the number of young grazers reaching age 180. Living founders count only grazers. Totals pool all 12 seas. Inference uses paired differences per sea and a t multiplier of 2.201, without multiple-comparison adjustment.

| Decision | Strokes aiming | Pushes | Hand deliveries | Shelters | Founders alive | Young at 180 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Carry only | 0 | 0 | 1,692 | 387 | 601 | 195 |
| v61 | 57,772 | 535 | 1,005 | 241 | 633 | 182 |
| Time only | 49,397 | 467 | 1,092 | 262 | 615 | 202 |
| Interruptions only | 33,569 | 284 | 1,244 | 299 | 620 | 183 |
| Both | 28,737 | 251 | 1,371 | 329 | 610 | 195 |

**More building, uncertain fitness.** Both predictions together added 7.33 shelters per sea over v61 (descriptive 95% interval +5.14 to +9.52). They added 2.50 over interruptions alone (+0.69 to +4.31) and 5.58 over time alone (+2.88 to +8.29). Carry-only fish still finished 4.83 more per sea (+1.73 to +7.93). The difference in young reaching adulthood was +1.08 versus v61 (−1.06 to +3.22) and zero versus carrying (−2.64 to +2.64). Founders surviving changed by −1.92 per sea versus v61 (−5.37 to +1.54).

**The fish used the new information.** Of 5,181 choices, 1,144 differed from the same random draw with both predictions removed. Removing time alone changed 348. Removing interruption risk alone changed 1,017. These comparisons overlap and concern single choices. They cannot predict the rest of a life.

Of 2,016 concluded push attempts, 1,767 ended before contact. Of 3,093 concluded carries, 1,533 ended before contact. The fish lost sight of 84 moving pieces. One timer was censored and 71 were still running at the end. No single fish has access to these population counts.

## Reproduce

From the repository root, run the checks and read the [saved measurements](tempo-results.json). The browser check needs Playwright and Chromium.

```sh
node tempo-check.cjs
node tempo-study.cjs
node tempo-browser.cjs
```

To generate all 60 runs and write a new results file after validation, use the following commands.

```sh
out=$(mktemp -d)
for i in $(seq 0 11); do
  for mode in reward angle tempo untimed timeonly; do
    node tempo-study.cjs --one "$i" "$mode" > "$out/$i-$mode.json" || exit 1
  done
done
node tempo-study.cjs "$out"
```
