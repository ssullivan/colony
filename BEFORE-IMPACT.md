# Before Impact · v80

[Try six moves](https://ssullivan.github.io/colony/#before-impact) · [Recorded approaches](impact-v80.json.gz) · [Five-stroke results](impact-study.json) · [Free swims](impact-live.json)

A grazer sees a rock. If it turns left, how far will it move and will that hurt? A small neural network learned to answer this question from copied swims. It can distinguish left from right and rising from diving. It reduced painful strikes in the copied swims. The benefit in a living sea remains uncertain.

## The lesson

Each of 24 wide worlds ran for 600 strokes with five basins, 93 founding grazers, 15 hunters, tides, split reefs, touch, banking, visual calibration and the frozen Field School graduate. Seeds `shoal-turn-train-0` through `shoal-turn-train-11` gave 1,625 training views. The 12 corresponding `shoal-turn-test-` seeds gave 1,478 evaluation views. These are free swims. The [shared Compass visibility exam](VISIBILITY.md) is a separate, unchanged test.

We sampled an existing visual scan on the fish's five-stroke schedule when it was moving forward with thrust above 0.12 and saw a surface ahead within 26 units. [Eligibility](impact.js) excludes hunters and many competing actions, including urgent breathing, withdrawal, sleep, grazing and active route choices. These approaches include repeat observations of the same fish.

At each view the recorder copied the body six times. Each copy ran through the regular 3D movement code for five strokes. The copies held their initial motor commands. The six choices were the original command, zero thrust, turn −0.95, turn +0.95, dive and pitch both −0.85, and dive and pitch both +0.85. Other motor components retained their original values. Zero thrust leaves momentum and fin lift. The water clock advances and the fish moves through local currents, terrain and kelp. The rest of the world stays fixed. Neighbours, decisions, meals and new reflexes cannot change the command during this calculation. Only the recorder makes these copies.

## Learning from consequences

Each row of the archive has a sea seed and an array of events. Each event has fish ID `id`, stroke `t`, inputs `x`, six commands `cmd` and six outcome sequences `paths`. Values are rounded to five decimal places. Only `x` and one command enter a forecast.

| Indices | Input |
|---|---|
| 0–24 | First visible surface at eye depth every 9° from −108° through +108°. Closeness is max(0, 1 − binned distance / 36). |
| 25–27 | Three filtered water-slip signals |
| 28–41 | Fourteen touch signals |
| 42 | Sight range divided by 36, capped at one |
| 43–45 | Visual motion estimates forward, right and down divided by 4, 2 and 2 |
| 46–50 | Pitch, roll, three times yaw rate, sensed pressure and pressure change |
| 51–55 | Turn, thrust, dive, pitch command and bank command |

Each stroke of a path gives forward, right and downward displacement from the starting point in pond units, followed by cumulative reef contacts and painful strikes. Horizontal axes use the original yaw. A reef contact is a correction by the ledge and relief resolver. The pain counter includes impacts above the body's 0.35 force threshold, including deep rock and bottom strikes. A gentle touch can be painless. Some painful strikes fall outside the reef counter.

A 56 → 32 → 20 → 5 network with SiLU hidden layers has 2,589 trainable parameters. Inputs use training means and standard deviations with a 0.1 scale floor. The outputs predict final displacement and probabilities of any reef contact and any painful strike. PyTorch trained for 40 epochs on CPU with seed 8001, AdamW at 0.003 and batches of 64 views. The loss adds three times mean squared displacement error in tens of units, binary cross entropy on both risks and twice the mean squared risk residual after subtracting each view's mean residual across moves. This last term rewards getting differences between moves right.

The planner minimizes a hand-chosen cost. It adds eight times pain probability, 2.5 times reef contact probability, 0.35 per unit separating the predicted endpoint from the predicted continuation endpoint and 0.25 for changing commands. The fixed network and these preferences are shared by all graduates. The fish's other memories still develop during life. This model does not learn new weights during a swim or plan a complete route.

## Identical starting points

Across all 8,868 test commands, the average per-sea endpoint error was 2.83 units. Using the mean prediction for all six commands at that view gave 3.90. Mean squared probability error fell from 0.10955 to 0.10006 for pain and from 0.12121 to 0.11444 for reef contact. The paired difference for pain was −0.00949 with a 95% interval of −0.01319 to −0.00579. Averaging is a control that removes the distinction between choices after inference.

| Command rule | Approaches with pain | With reef contact | Mean displacement | Mean cost |
|---|---:|---:|---:|---:|
| Continue | 307 | 365 | 6.12 | 2.28 |
| Always brake | 120 | 209 | 3.87 | 2.41 |
| Graduate | 151 | 224 | 5.76 | 1.71 |
| Brake whenever the graduate intervenes | 154 | 236 | 5.26 | 1.82 |
| Reverse chosen directions | 275 | 348 | 5.67 | 2.56 |
| See all outcomes in advance | 75 | 134 | 6.14 | 0.87 |

The table pools approaches. Displacement measures distance from the start, which can include travel away from a goal. Cost uses observed endpoints and zero-or-one outcomes. The last row minimizes this cost with privileged information. The graduate continued 862 times, braked 275 times, turned left 158 times, turned right 133 times, rose 40 times and dove 10 times. Reversing directions swaps left with right and rise with dive, preserving every braking decision.

Paired across seeds, the graduate reduced painful approaches by 10.14 percentage points versus continuing (95% interval 7.64 to 12.64) and 8.22 points versus reversing directions (5.31 to 10.32). Against braking on the same occasions the reduction was only 0.20 points (−0.67 to 1.07). Much of the protection may come from knowing **when** to slow. Always braking avoided more pain but retained just 63% of continuation displacement. The graduate retained 94%. The browser examples deliberately include five successful changes, one missed risk and one harmful change. They are illustrative.

## Free swims

In **Route planning → Before impact**, the Combined brain keeps the Field School visibility forecast. A comparison can start on a nearby scan. The live guard also yields to warnings, startle, dodging, anemone interactions, imminent meals and recent collisions. A chosen change lasts up to five strokes. Safety or another competing task can interrupt it. Continuing lets the regular brain decide again on the next stroke. Migration clears outstanding commands. The observer replay cannot affect a live fish.

We reran the 12 test seeds in three conditions. The braking control runs the same comparison and brakes whenever its own planner would change course. As soon as the trajectories diverge it can encounter different decisions. Each world runs for 600 strokes. Counts cover every grazer including offspring, except the survival column.

| Controller | Strokes with painful impact | Reef contacts | Founding grazers alive out of 1,116 |
|---|---:|---:|---:|
| Field School | 3,938 | 13,515 | 814 |
| Six moves | 3,684 | 14,071 | 829 |
| Brake on intervention | 3,782 | 14,461 | 833 |

The six-move planner started 545 changes. It finished 394 and explicitly interrupted 149. Stops at migration, death or the end of a run can leave a change uncounted in either category. Against Field School the mean difference per sea was −21.2 painful strokes (95% interval −53.0 to +10.6), +46.3 reef contacts (−66.8 to +159.5) and +1.25 surviving founders (−0.31 to +2.81). Every interval includes zero. The live totals also depend on how many fish were moving. We have no clear evidence of improved survival. The ordinary pond defaults are unchanged.

All intervals use 12 equally weighted paired seed differences and a t multiplier of 2.201. Windows from one sea are related. These are exploratory comparisons within a simulator. In the raw files `meals` counts navigation strokes aimed at remembered food and `bumps` includes hunters. Neither is a count of meals eaten.

## Reproduction

From the repository root, with Node and CPU PyTorch available, run

```sh
node impact-check.cjs
node impact-study.cjs
node impact-live.cjs
python python/check_impact.py
```

To regenerate the dataset and model, use a fresh working directory for intermediate files. The following commands replace the saved results in the checkout.

```sh
export dir=$(mktemp -d)
seq 0 23 | xargs -P4 -n1 sh -c 'node impact-record.cjs "$dir" "$1"' worker
python python/train_impact.py "$dir"
node impact-study.cjs "$dir"
node impact-examples.cjs
seq 0 35 | xargs -P4 -n1 sh -c 'node impact-live.cjs --one "$1" > "$dir/$1.json"' worker
node impact-live.cjs "$dir"
```

Training from the archived split alone uses `python python/train_impact.py`. See the [Python example](python/README.md) for loading the weights.
