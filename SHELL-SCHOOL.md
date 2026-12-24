# Cause and Quantity · v58

[Open Shell school](https://ssullivan.github.io/colony/#school). Choose **Starfish** and turn the number of solo grips down to zero. Bring it back up. Compare **Shells only** with **Three objects** on the same trays. Try **Shells with holes**.

## What transfers to new objects?

Each lesson shows one solid object against an empty background. Contact supplies a target of one. The shell course varies the size and position of a disc. The mixed course cycles through shells, fish silhouettes and pebble shapes, varying size, aspect ratio or facing as appropriate. Both courses get 32 individual objects. The learner gets no lessons on groups or empty trays.

Each eye pools five patterns from 2 × 2 patches of an 80 × 80 binary image. The patterns distinguish one, three and four lit pixels, plus adjacent and diagonal pairs. Recursive least squares adjusts five linear weights. We clamp negative predictions to zero and round only for scoring. The learner never receives object IDs, positions, a list length or a correct group count.

We first tried 64 shell-trained eyes on sets of zero through sixteen. They gave 1,088 exact answers out of 1,088 on isolated shells. Dividing total lit area by average training area got 343. In 960 comparisons of adjacent quantities with equal total area and alternating sides, the learned eye always chose the larger group. It struggled with a fixed minnow outline, scoring 653 of 1,088. That failure motivated mixed training.

The second test used 128 fresh training seeds and matched images of one through sixteen objects. Each row has 2,048 images. We scored exact rounded estimates. The starfish, fixed minnows, mixed trays and perforated shells never appeared in training.

| Object | Shell lessons | Mixed lessons |
| --- | ---: | ---: |
| Separated shells | 2,048 | 2,048 |
| Variable fish shapes | 1,766 | 2,048 |
| Pebbles | 2,048 | 2,048 |
| Fixed minnows | 1,162 | 2,048 |
| Starfish | 1,476 | 2,048 |
| Mixed trays | 2,008 | 2,048 |
| Perforated shells | 0 | 0 |
| Crowded shells | 331 | 331 |

**There is a shortcut.** The local features can approximate a familiar geometric quantity, the number of connected foreground regions minus enclosed holes. It is easy to recover the number of separated solid shapes that way. Cut one dark pixel out of each shell and the estimate collapses. Touching objects can merge. These are synthetic images with controlled spacing, scale and contrast. This result supports visual transfer within that family. Abstract counting, tracking a hidden quantity and recognizing the same object twice are separate questions. [The missing shell](MISSING-SHELL.md) tests spatial memory separately.

## What did pressing cause?

A fish can press a rim or leave it alone. On a fully supplied rim, a spring mechanism holds with probability 0.85 after pressing and 0.15 after waiting. A self-locking rim holds with probability 0.85 either way. A fragile rim reverses the spring rule. The examiner assigns both actions in randomized order on separate fresh rims. It shares the random sequence across mechanisms. Each learner receives the action and the observed binary result. It cannot inspect the mechanism, the other possible outcome or the underlying probabilities.

Each action starts with one hold and one slip as a prior. The fish presses if the estimated difference exceeds ten percentage points. Across 64 series of 32 pairs, pressing succeeded exactly 1,729 times out of 2,048 on both spring and self-locking rims. Waiting succeeded 297 and 1,733 times respectively. A rule based only on majority success after pressing would press in all 64 series on both. Comparing the actions led to 64 presses on spring rims, two on self-locking rims and zero on fragile rims.

## Can a fish change its mind?

The [action model](adaptive-effects.js) forecasts the probability of a binary outcome separately for each action. It scores a lifetime predictor and a recent predictor before each update. The recent predictor discounts counts by 0.8 per new observation of that action. The preference score retains 90% of its previous value and adds the lifetime squared error minus the recent squared error. The recent predictor gets a weight of sigmoid(4 × score − 1.5). The remaining weight goes to lifetime memory. The parameters and the decision threshold are fixed.

Each of 128 series starts with a spring or fragile rim, balanced across series. After 20 to 40 pairs the rule reverses without notice. A matched control keeps the rule stable. Each predictor sees the same observations. Before each pair we record its preferred action and the predicted probability of a hold under both actions. The table scores the first 12 pairs after the boundary, including the first choice before any evidence of a switch. Lower mean squared probability error (Brier score) is better.

| Memory | Correct after reversal / 1,536 | Brier | Correct on stable rims / 1,536 | Brier |
| --- | ---: | ---: | ---: | ---: |
| Lifetime | 11 | 0.467 | 1,536 | 0.123 |
| Recent | 1,052 | 0.241 | 1,534 | 0.138 |
| Adaptive | 833 | 0.295 | 1,536 | 0.125 |

Recent memory recovered fastest. Lifetime memory gave the best probabilities on stable rims. The adaptive blend fell in between. The 12 decisions within each series are related. These artificial reversals are large and the fish gets unusually frequent feedback.

## In the sea

Choose **Start a school** to prepare a new Combined sea. The form selects the displayed course at the full 32 lessons, adaptive memory and surges. The reversal control selects whether live rim behavior cycles every 360 ticks through spring, self-locking and fragile. These are optional settings. Ordinary new seas still start with nesting off.

A grazer gets its own copy of five weights on its first grip. It keeps learning from the shells it carries. It sees a partial image of nearby settled pieces at the rim. It can withhold a press if its estimate is more than half a unit below the smallest estimate it has seen succeed. Each fish tries random actions until it has sampled both, then explores on 20% of placements. Only randomized trials update the action forecasts. Inspect a builder to see its estimates. The simulator checks the required amount of material after the choice. A press costs 0.32 energy. Neighbours and surges can change the available material.

This decision has its own small model. The [movement planner](imagination.js) still predicts future sensations over 8, 40 and 120 ticks. The separate [personal model](PERSONAL-WORLD.md) defaults to forecasting only. Neither gets the rim type or the true number of shells. No general planning network has learned the whole construction sequence.

## Matched seas

We compared fresh eyes, shell lessons and mixed lessons across the same 12 Long lives seas for 900 ticks with the food web, surges, steady rim mechanics and lifetime action memory. Holding the action rule fixed isolates the starting visual weights. Each group began with 1,116 founder grazers.

| Initial eye | Shelters | Founder grazers alive | Young reaching age 180 |
| --- | ---: | ---: | ---: |
| Fresh | 412 | 631 | 224 |
| Shell lessons | 411 | 630 | 224 |
| Mixed lessons | 411 | 630 | 224 |

We saw no practical advantage here. The sea still supplies ordinary shells. A new builder receives a real single-shell lesson before it can make its first decision. Even with mixed training, 1,236 of 1,857 placements were randomized trials. The quantity check vetoed 64 of the remaining 621 choices. This comparison says little about later planning or the adaptive rule in changing seas.

## Reproduce

Run `node agency-check.cjs`, `node agency-report.cjs` and `node agency-seas.cjs`. The last command checks and summarizes [saved sea records](agency-results.json). The browser check `node agency-browser.cjs` requires Playwright and Chromium. To regenerate the sea records from scratch, run the following from the repository root.

```sh
dir=$(mktemp -d)
for i in $(seq 0 11)
do
  for arm in fresh school mixed
  do
    node agency-seas.cjs --one "$i" "$arm" > "$dir/$i-$arm.json" || exit 1
  done
done
node agency-seas.cjs "$dir"
```
