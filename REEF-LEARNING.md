# What a sting teaches

[Borrow a memory](https://ssullivan.github.io/colony/#anemones) · [Try curiosity](https://ssullivan.github.io/colony/#curiosity)

## The Stinging Reef · v43

Claude’s v38 experiment with 20 seas motivated this test. Erasing food lessons cost about 8.6 energy per founding grazer. A separate one-touch color table started paying off at roughly three anemone visits in 900 ticks. Those results are from a different simulation. The experiment below uses new seeds and the existing associative memory code.

### What can a grazer learn?

Each basin has 240 suspended colonies. Four visible colors occur equally often. Two sting, chosen once for the whole sea on a separate seed stream. A contact within 13 units gives 10 energy or costs 10 and triggers a directional strike on the body map. Either way the colony closes for 120 ticks. Accidental contact still counts. This introduces an artificial source and sink of energy. Adding these colonies changes the food budget.

A grazer can approach an open colony if it appears closer than ordinary visible food. Sight is capped at 120 units and depends on the swimmer’s visual range and occlusion. The motor receives a rounded bearing, distance and vertical offset. Evasion, breathing, sleep, ledges and pain retain priority.

The grazer encodes the pigment with its existing four-channel local smell. Pigment contributes 60% and the ambient scent 40%. No separate dissolved anemone plume is simulated. One expert recognizes similar cues across conditions. A second recalls individual episodes with similar pressure and appearance. They share the v40 associative learning code, with separate storage from rock contacts. Each expert gets a weight based on its own recent errors. Only their two votes count. An expected peak above 0.18 vetoes a deliberate approach. This policy is hand-written.

At contact the teacher is the rise in the six skin signals, with no access to the energy change, hidden color key or damage source. Acute pain that was already present can mask a sting. A safe contact can weaken an association. Each offspring starts with blank stores. A fish can carry its lessons between basins.

### Can a stranger’s memory help?

At tick 450 each of 24 new seas split into four identical copies. Only the surviving founding grazers received a memory intervention. All fish continued to learn and move freely until tick 900. Four treatments ran in the same initial physical conditions.

* **Own** kept each grazer’s private anemone associations.
* **Same sea** rotated the stores one position among surviving founders ordered by ID. Blank stores moved too.
* **Other sea** used an independent 450-tick donor sea with a different pair of stinging colors. Each foreign store was matched as closely as possible to the same-sea donor by number of distinct scent links, then number of episodes. Donors could be reused. Each recipient received a private copy.
* **Erased** cleared the anemone store once at the split. These fish could relearn immediately.

Each store includes links, episodes and the gate’s error history. No food lessons, body state, network memory or motion moved. Because all recipients in a sea change together, the differences include indirect effects from competition. Equal weighting of seas avoids counting fish that interacted as independent replicates. Intervals are paired 95% Student t intervals across seeds, with no multiple comparison correction.

Of 2,232 original grazers, 1,498 made it to the split. Those survivors had already touched 5,899 colonies, about 3.94 visits each. Same-sea and foreign donors matched in number of distinct links for 1,487 recipients. Foreign donors averaged 1.28 links against 1.29 locally. The donor waters and animals differed in other respects too, so a future control could shuffle the pigment channels of the very same donor.

| Memory at tick 450 | Safe contacts | Stings | Direct energy | Live reserves | Offspring | Alive at 900 |
|---|---:|---:|---:|---:|---:|---:|
| Own | 1.165 | 0.586 | +5.80 | 31.95 | 0.610 | 55.6% |
| Same sea | 1.109 | 0.642 | +4.66 | 31.44 | 0.603 | 54.9% |
| Other sea | 1.027 | 0.755 | +2.72 | 30.45 | 0.598 | 54.2% |
| Erased once | 1.068 | 0.768 | +3.00 | 31.63 | 0.577 | 54.5% |

Each entry is per grazer alive at tick 450, averaged across seas. Direct energy counts 10 times safe contacts minus 10 times stings after the split. Live reserves count remaining body energy at tick 900, assigning zero to losses. Offspring counts newborns of those grazers observed at the end of each tick. The raw field `net` is the change in a founder’s own energy until death or the endpoint, excluding offspring and unabsorbed food.

**Was this just caution?** Same-sea and foreign recipients passed over at least one candidate on 17.49 and 17.39 strokes per grazer respectively. The difference was 0.10 (95% interval −0.99 to +1.19). Yet same-sea recipients took 0.113 fewer stings (0.057 to 0.169 fewer) and gained 1.95 more direct energy (1.17 to 2.72). They led on direct energy in 19 of 24 seas. This supports use of local cue information. The test cannot separate the contributions of the two memory stores.

**Did memory pay?** Keeping personal memories beat erasing them once on direct energy in all 24 seas, by 2.80 per grazer (2.15 to 3.44). The offspring difference was +0.033 per grazer (0.015 to 0.052). However, survival differed by only +1.15 percentage points (−0.89 to +3.19). The same-sea versus foreign survival difference was +0.73 points (−1.42 to +2.88). Neither comparison resolved a clear live reserve or survival advantage. The study tests the information carried by a store in an environment deliberately built to reward memory. It does not establish a benefit from introducing the colonies themselves.

[All 24 seas](anemone-results.json) · [Trial](anemone-study.cjs) · [Contact and memory](anemones.js)

## Curiosity · v42

A separate experiment uses flashing kelp. In each basin the three canopy shapes signal a constant flow, a flow determined by flash color, or a random one. The assignment shuffles by sea. A local pulse moves both swimmers and drifting food near the canopy. A fish that sees a flash predicts the direction of visible drift four ticks later. It needs the canopy shape in view at both times. Each shape shares one pulse across that basin. Sleep, death, crossing to another basin and a missed outcome cancel pending lessons.

Three experts vote on the probability of downward motion. One learns a single tendency, one learns separate tendencies for blue and gold, and the last always votes 50%. Every fish keeps its own error histories per canopy. The normalized weights are proportional to exp(−3 × discounted squared error), with 0.87 retention per observation. They are set before seeing the answer.

Progress compares the current prediction with a version up to six lessons older, evaluated on the **same unseen outcome**. The learner smooths the signed reduction in squared error. Turning interest begins after three observations, has a dead band of 0.015 and saturates at one. The surprise control uses recent squared error directly. Both have the same motor limit. The scales produce different turn counts, so this is a comparison of policies rather than an equal-effort test.

A heritable, mutating gain limits curiosity to at most 45% of a turn. It cannot create calories. A fish can only turn toward a visible canopy and several needs veto curiosity, including urgent hunger, breathing, active maneuvers and danger. In **Watch only** the currents and learning still run. The live setting does not enable curiosity steering until requested. The lab slider uses a separate controlled series of flashes with fixed assignments.

### Does routing improve prediction?

Eight new seeds, 600 ticks each. These are all 16,727 scored forecasts from the 93 founding grazers per watch-only sea. Every expert saw the same examples. Lower mean squared probability error is better. Each sea has equal weight.

| Flow | Observations | Steady | Flash | Even odds | Equal blend | Adaptive |
|---|---:|---:|---:|---:|---:|---:|
| Constant | 5,851 | .0180 | .0298 | .2500 | .0531 | .0265 |
| Color dependent | 6,338 | .3026 | .0283 | .2500 | .1385 | .0432 |
| Random | 4,538 | .3109 | .3196 | .2500 | .2741 | .2745 |
| Overall | 16,727 | .2064 | .1076 | .2500 | .1455 | .0996 |

The gate reduced error by 0.0459 versus equal voting (95% interval 0.0368 to 0.0549). The best individual specialist still won within each type of flow. On random pulses, the gate sometimes overfit noise.

### Does curiosity improve survival?

| Policy | Turns toward random flow / all curiosity turns | Forecasts per founder | Founders alive | Births per sea, all species |
|---|---:|---:|---:|---:|
| Watch only | — | 22.48 | 51.3% | 61.75 |
| Seek progress | 2,273 / 13,943 | 22.18 | 50.8% | 60.00 |
| Seek surprise | 10,787 / 22,020 | 23.35 | 53.1% | 59.88 |

Progress seeking directed a smaller fraction of its turns at random currents. It did not clearly increase observations or survival. Survival versus watch only differed by −0.54 percentage points (95% interval −4.04 to +2.96). The surprise control differed by +1.75 points (−3.52 to +7.01). This pilot is too short to show selection for curiosity. Neither experiment tests subjective experience.

[All eight seas](curiosity-results.json) · [Trial](curiosity-study.cjs) · [Gate and motivation](curiosity.js)

## Reproduce

Run from this directory with Node 22. The two studies are independent. The anemone study runs eight workers and the curiosity study runs six. Individual runs accept a seed, for example `node anemone-study.cjs dart-0` and `node curiosity-study.cjs firefly-0 watch`.

```sh
node reef-learning.cjs
node curiosity-study.cjs > curiosity-results.json
node anemone-study.cjs > anemone-results.json
node reef-learning-report.cjs
```

With Playwright and Chromium available, `node reef-learning-browser.cjs` checks both renderers, lab isolation, persistence and restart. Pass an HTTP URL to check the hosted seed selector as well.
