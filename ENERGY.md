# The Family Brain · v94

[Watch the live sea](https://ssullivan.github.io/colony/#lifespan) · [Download the measurements](energy-results.json) · [Read the neural controller](family.js)

## Where the energy went

The original v93 grazers absorbed 23.80 energy and spent or lost 17.98 per 100 fish-ticks. The school had a surplus, but some individuals ran dry. Of 81 grazers that died of depletion, 63 absorbed no positive energy in their final 100 ticks, 41 suffered digestive losses and 17 still had a net positive meal in their gut. These groups overlap. None of the 81 had conceived. Harmful digestion accounted for 57.8% of their expenses during that final window.

Across all v93 grazers, brain and memory costs took 22.2% of spending, harmful meals 19.6%, basic metabolism and traits 17.6%, and reproduction 16.6%. Shell carrying cost about 0.2%. A conception debits 63 units from the parent, of which 55 go to the young and eight are spent. Counting the whole debit describes a parent's budget. It would overstate the energy lost by the ecosystem.

Hunters faced a different problem. In the original draw, 34 of the 35 hunters that ran out of energy had never eaten. With the v94 family brain and full web, that fell to 9 of 34. But hunters still absorbed only 3.70 per 100 fish-ticks against 11.57 in costs and losses. Their brains used 34.3% of outlays.

In the same v94 seas, grazers absorbed 22.56 and spent or lost 17.44 per 100 fish-ticks. Of 80 depletion deaths, 70 came after a final window with no beneficial absorption. Harmful digestion accounted for 49.5% of those final expenses. This points to meal timing and quality as useful targets for testing. It does not establish which change would save an individual.

## Nine trials across six seas

Each row starts the same 180 founding grazers and 36 founding hunters across six five-basin seas. Survival counts only founders still alive at tick 1,500. Young counts grazer offspring observed for at least 180 ticks. Captures include descendants. The final columns measure positive absorption and total outlays per 100 observed hunter ticks.

| Trial | Grazers alive | Hunters alive | Young reaching 180 | Grazers caught | Silvers caught | Hunter intake | Hunter outlays |
|---|---:|---:|---:|---:|---:|---:|---:|
| Original draw · v93 | 110 | 4 | 67 | 7 | — | 1.19 | 9.69 |
| No loose shells | 110 | 1 | 75 | 5 | — | 0.80 | 9.79 |
| Two neural fees halved | 116 | 8 | 71 | 13 | — | 1.72 | 8.35 |
| Plankton to 320 | 110 | 3 | 63 | 6 | — | 3.28 | 11.17 |
| Full web · v93 | 114 | 2 | 73 | 9 | 0 | 3.37 | 11.65 |
| Full web, plankton to 320 | 112 | 3 | 77 | 8 | 2 | 4.86 | 12.47 |
| Full web, silvers exposed from birth | 111 | 3 | 72 | 12 | 5 | 4.32 | 11.81 |
| Both species exposed, no family brain | 109 | 4 | 70 | 14 | 5 | 3.91 | 11.80 |
| Both species exposed, family brain | 108 | 5 | 73 | 15 | 4 | 3.70 | 11.57 |

The first six trials used the old protection to age 320. The seventh retained it only for grazers. Only the last two compare the family controller with the same capture rules. Halving fees changed the cost of the deep network and temporal architecture in the experiment. It left the actual computation, clock, replay and learning charges alone. Live seas keep their normal fees.

Original draw was the default in v94. Nursery Shores uses the full web by default. To try the full web choose **Food supply → Silvers + copepods · Six cells** when starting a new Combined sea. Starting over replaces your save. Each sea adds 30 silvers and 80 copepods. Young hunters in this web eat plankton until 180. The optional 320-tick diet changes when hunters switch prey. It grants no immunity.

Across the six family runs silvers ate 438 copepods, grazers ate 109 and young hunters ate six. The six seas ended with 183 silvers and 2,350 copepods. All four silver captures occurred in one sea. The amount of available food alone says little about the opportunities a hunter can exploit.

## What lives in the brain

At birth, a grazer and its parent each imprint a sparse individual signature into private recognition weights. Recognition uses the same four-of-128 code as the communication system. Older imprints fade as new offspring arrive. Codes can overlap. Decisions use visible swimmers within sensory range and line of sight. The network has no live lookup of a parent's location. Fish already alive in a restored sea receive no retroactive imprint.

Three motor outputs compete against a zero score for keeping the existing course. The inputs include youth, recognition, separation, danger near a recognized fry, visible kelp, hunger, respiratory effort and pain. I chose the starting weights and sensory combinations. Offspring inherit mutated motor weights. Learned changes remain private. Following, seeking cover and charging are available actions. Evolution did not invent those actions.

A threat starts a short learning trace when an output wins. After 12 eligible strokes, perceived relief, changing danger around a visible fry, pain and breathing effort train that output. Interrupted traces can be discarded. Normal reflexes can override the chosen movement. A charge costs energy. A sufficiently strong, forward-facing contact within 16 units can push a hunter back and interrupt its strike. The hunter can learn from the failed attempt. Physical refuges, kin exclusion and existing defenses remain. Neither age nor the nursery region prevents capture, including in restored seas.

In a controlled attack, the parent interrupted a capture. Erasing either the recognition weights or the motor weights, or moving the parent out of reach, let the hunter eat the fry. In a separate matched test, retreating versus persistent danger produced different kelp choices on the same later input.

Free-swimming fish chose 3,368 following strokes, 32 kelp strokes and 36 charging strokes. There were 11 completed learning updates and one successful contact. All charges occurred in one sea. These are motor choices before reflexes. A kelp choice does not certify arrival. Six independent seas and one contact cannot establish a survival advantage. The family network runs in Combined grazers. Silvers retain their separate school controller.

## Checking the measurements

The seeds are `delta` and `brine-1` through `brine-5`. Each trial includes founders and descendants. We pool observed fish-ticks within role, including the final stroke before death. Positive and negative gut releases are recorded separately as they reach the body. The final window covers up to 100 strokes. Capture ends the observation without charging the victim's remaining reserve as a metabolic cost. The largest discrepancy between the reconstructed and observed individual reserve per stroke was below 0.00000001. Full-web end inventories balanced to within 0.00001 per basin.

[The observer](energy-study.cjs) runs outside the browser. [The report](energy-report.cjs) verifies starting identities and reserves, category sums, absorption, capture counts and web ledgers. The archived controls in the first seven rows were measured on v93 and intermediate builds. The live code no longer implements age protection. Use the checked-in results for those rows. The following commands rerun the final pair with current code. Run one sea per process.

```sh
node energy-check.cjs
node family-check.cjs
out=$(mktemp -d)
for seed in delta brine-1 brine-2 brine-3 brine-4 brine-5
do
  for arm in wild family
  do
    node energy-study.cjs "$seed" 1500 "$arm" > "$out/$seed-$arm.json" || exit 1
  done
done
node energy-report.cjs "$out" --live > "$out/paired.json"
```

The original no-family runs predate family counters. A rerun with the controller disabled also reports explicit zero counters. In the results, `total` includes every fish of the indicated role, `depleted` covers the full lives of fish that ran out of energy, `last` covers their final window and `surviving` covers surviving founders. The unit for independent comparisons is a sea. Repeated strokes by one fish are correlated.
