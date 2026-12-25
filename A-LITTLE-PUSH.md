# A Little Push · v60

[Try a nudge](https://ssullivan.github.io/colony/#nudge). Leave the angle at zero. A shell reaches the rim. A heavier pebble stops short. Put a shell in its path and the collision sends the shell into the rim. **No contact** repeats the scene without the impulse. Steer away from the centre to knock material off the shelf.

**Set up a sea** starts the setup form for a Combined world with nudging and surges. **Start with push practice** gives each fish a copy of a trained nudge readout. The other option starts both choices at the same value. For comparison, the **Carry** modes use the same movement network with nudging disabled. The original pond still starts with nesting off.

## What a fish controls

The [builder](builder.js) scores targets and proposes a grip. On contact with a loose piece, two private linear readouts estimate the value of carrying or nudging. They use a bias, alignment of the snout with the direction from piece to rim, broad shape and relative distance. A softmax with temperature 0.16 chooses the action. Even a practised fish can try an unlikely push.

A nudge costs 0.08 energy. [Shelf physics](nudge.js) sets speed to (2.9 + 1.5 × forward effort) divided by relative mass, along the fish's heading. Shells have mass 1 and retain 91% of their speed each tick. Pebbles have mass 1.8 and retain 83%. A collision transfers momentum along the line between centres with restitution 0.55. The woven rim catches a sliding piece. It then supports the next builder's brace. A piece that crosses the shelf edge sinks. No replacement appears. This is a planar sliding model with a transition to sinking. It does not simulate fluid flow around a shell or rolling friction in three dimensions.

A fish follows the nearest visible matching shape near its predicted trajectory. It corrects for its own motion. It can confuse similar objects after contact. A clear stop supplies a lesson from the visible landing position. Losing the track gives no lesson. The simulator's inventory and object handles stay outside the learner. Carrying supplies a tactile result on release. Each handling lesson updates just the chosen readout toward one for reaching the rim, zero otherwise, less the direct effort spent. The two actions can have different feedback coverage.

The fish still approaches with a network trained to pick things up. It chooses whether to push at contact. It has no separate aiming maneuver, force output or model of a second piece. The optional [practice course](nudge-train.cjs) fits four starting weights from 4,096 isolated pushes on a shelf with a clear view. The initial carry readout stays the same.

## Does the angle matter?

The [angle test](push-report.cjs) used 1,728 arrangements with one piece and another 1,728 with a second piece. It varied angle, object, effort and starting distance. The starting distances of 30, 34 and 38 differed from the 36 used in practice. We computed the expected number of successful pushes by weighting physical outcomes by the trained fish's probability of pushing. We repeated this with 64 permutations of those probabilities within each material, distance, effort and obstacle condition. Each comparison has the same expected 102.33 pushes.

| Shelf | Expected rate with angle | With angle shuffled |
| --- | ---: | ---: |
| Single piece | 18.8% | 10.4% |
| Second piece present | 16.9% | 9.2% |

Success here means any piece entered the rim. The trained readout selects more productive opportunities. The model has no input telling it when the second piece is present. This comparison does not show that it anticipates a collision.

## Pressing and waiting

The [brace learner](credit.js) uses a separate pair of action values. Each head has eight weights, including a shared feature within that head and seven overlapping quantity features. Inputs come from the [recurrent estimate](sequence.js) of visible material and previous deposits. The physical requirement and true support count stay inside the environment. Time discounts later credit without becoming a network input.

A secure brace earns one unit of training reward. Pressing spends 0.32 energy and incurs the same penalty in the training reward. A completed nest ends that sequence. After a wait or an unsuccessful press, the next placement updates the previous estimate toward its reward plus the best predicted return at the next visit, discounted by 0.99 per elapsed tick. The future term applies only on a return to the same rim. A new site settles the old decision with no future term. A fish that never makes another placement leaves its last unfinished decision unresolved. The update moves halfway toward the target at that input. These are designed rewards. No extra food or energy is created.

[School training](credit-train.cjs) uses 24,000 episodes sampled from 512 short synthetic trays, variable delivery delays, neighbours, losses and partially masked views. The teacher sometimes randomizes the action. All new value learners start from the same 16 weights, with no transferred episode history. The **Frozen** control disables updates to those weights. **Immediate** drops the future term. **Explore** adds stochastic choices that become more consistent as the fish sees similar amounts. The earlier brace threshold and v59 logistic unit remain separate comparison arms.

### The same test after different lessons

The [twin test](brace-lab.js) supplies separated materials on a clear shelf every 40 ticks. Each learner practises for eight nests. A new copy receives only its two action readouts. We ask where the copy would first press on identical test views without exploration or further learning. Each entry counts copies matching the minimum requirement out of 128 practice seeds. These are controlled trials with repeated layouts. Several conditions are deterministic.

| Practice | Two needed | Three needed | Four needed |
| --- | ---: | ---: | ---: |
| Frozen | 0 | 128 | 0 |
| Learn from returns | 0 | 128 | 128 |
| One guided early press | 128 | 128 | 128 |
| Explore independently | 90 | 128 | 128 |
| Immediate feedback | 128 | 128 | 128 |

The starting policy waits for three. A fish that always succeeds at three gets identical feedback in the two-piece and three-piece worlds. A guided press on the second piece of the first nest reveals the difference. The immediate learner can also discover it because it discounts waiting all the way to zero. Changing the delivery interval can change the result.

## Open water

Nine conditions ran for 900 ticks in each of 12 matched, three-basin seas. Each started with 93 grazer founders, Long lives, the food web, kelp and surges. The earlier v59 seeds were excluded. The practised arm was added after inspecting the first untrained pushes, so its comparison is exploratory. All numbers below are totals. A miss is a wait on a rim that could have held. Founder survival and the number of young reaching age 180 are separate outcomes.

| Controller | Presses | Early presses | Misses | Shelters | Founders alive | Young at 180 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v59 neural | 1,185 | 813 | 191 | 372 | 628 | 201 |
| Same motor network, earlier threshold | 1,113 | 719 | 41 | 394 | 596 | 184 |
| Scripted movement and threshold | 1,131 | 735 | 54 | 396 | 602 | 194 |
| Carry, learned returns | 568 | 164 | 251 | 404 | 596 | 195 |
| Carry, frozen values | 576 | 166 | 244 | 410 | 589 | 187 |
| Carry, immediate reward | 641 | 232 | 207 | 409 | 590 | 189 |
| Carry, exploratory decisions | 599 | 208 | 246 | 391 | 600 | 183 |
| Nudge or carry, fresh handling | 386 | 134 | 173 | 252 | 603 | 192 |
| Nudge or carry, practised handling | 529 | 169 | 233 | 360 | 595 | 180 |

**The motor network was only part of the problem.** With the same threshold as the scripted controller, the neural controller came within two shelters of it. The estimated paired change from swapping the v59 neural brace decision to that threshold was +1.83 shelters per sea (descriptive 95% interval −0.15 to +3.82). The concentration of the earlier gap at two-piece shelves did not recur. On those shelves the old neural brace learner finished 128 and the threshold 124.

**Schooling helped conserve effort.** Learning from returns reduced presses by 617 relative to v59, while completing 32 more shelters. But 32 fewer founders survived. The learned estimates changed 110 choices compared with the starting values on the same views. The frozen fish built six more shelters overall. The paired difference for learning versus frozen was −0.50 shelters per sea (−2.02 to +1.02). There is no convincing extra benefit from updating the brace values during these short lives.

**Nudging still costs opportunities.** Fresh fish made 836 pushes, with 47 impacts, 50 pieces sliding into the rim and 361 falling off. They observed 237 outcomes and lost 593 tracks. Practised fish made 161 pushes, with 20 impacts, 28 arrivals, 56 falls, 55 observed outcomes and 103 lost tracks. A small remainder was unresolved at the end or interrupted. The simulator counts pieces even when a fish cannot see what happened. One push can set several pieces moving.

Practised fish built an average of nine more shelters per sea than fresh nudgers (+5.84 to +12.16). They still built 3.67 fewer than carry-only fish with the same brace learner (−6.97 to −0.37). Several other differences, including survival and offspring for the nudge arms, remain inconclusive. All intervals use the 12 paired seed differences with a t multiplier of 2.201, without adjustment for multiple comparisons. The report's auxiliary score is shelters minus press costs. It excludes movement and handling costs, so it cannot establish a survival benefit.

## Reproduce

Use Node from the repository root. The browser check also requires Playwright and Chromium.

```sh
node credit-train.cjs --check
node nudge-train.cjs --check
node nudge-check.cjs
node push-report.cjs
node reward-report.cjs --exam
node reward-report.cjs
node nudge-browser.cjs
```

To regenerate the [individual records](reward-results.json) with the full sea simulation, run the following. Only the examiner sees the hidden requirement and scores early presses or missed chances after the action.

```sh
dir=$(mktemp -d)
for i in $(seq 0 11)
do
  for mode in builder threshold pilot reward fixed myopic explore nudge practised
  do
    node reward-study.cjs "$i" "$mode" > "$dir/$i-$mode.json" || exit 1
  done
done
node reward-report.cjs "$dir"
```
