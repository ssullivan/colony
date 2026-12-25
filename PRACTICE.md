# Before First Contact · v72

[Try the first landing](https://ssullivan.github.io/colony/#practice). Start with the light swimmer in a head current. With 40 practice strokes it requests 39% thrust and reaches the meal at tick 52. Its untrained twin requests 24% and runs out of time at tick 72. Next choose **Strong** and **Swapped memory**. The same calibration that helped the light swimmer makes the stronger one hit too hard.

Select **Set up a grazing reef** to preview a new Combined sea with **Learn while swimming** selected. The usual restart confirmation still applies. Existing seas keep their settings. The live inspection panel can copy a grazer’s propulsion traits and learned calibration into a separate lane. It resets the surroundings, posture and hunger. A swapped live comparison uses a reference swimmer from the lane.

## What the fish learns

In [v71](GENTLE-GRAZER.md), only 152 of 1,116 founders received a contact lesson. A fish has many chances to feel water moving along its body before it reaches the reef. Can that sensation teach it something useful about landing?

Each grazer starts at a cautious 24% final thrust. It learns one weight from a copy of the signed stroke that passed the motor limits and the filtered forward flow sense. A trace of thrust follows the body's momentum. The predicted sensor response is a saturating function of this trace multiplied by the learned weight. Both the prediction and its derivative pass through the same smoothing as the sensor. The fit takes a normalized gradient step toward the observed pressure rounded to 1/64. See [practice.js](practice.js) for the six numbers held by each swimmer.

A grazer needs nine uninterrupted strokes to start updating. Small derivatives and nonpositive forward signals yield no update. Grazing, resting, sleeping, carrying an object, significant skin contact or strong sideways or vertical flow break the trace. The estimate survives these interruptions. Frozen learning and the memory, reward and forecast controls gate the fit. Newborns start fresh.

After 12 updates the request is 0.25 divided by the learned weight, with a gradual transition from 24%. The target and the transfer rule are design choices. This predicts how strongly the fish moves through water. A current can still make it misjudge its speed relative to a rock. The learner has no access to the motor gene, speed, current map, surface geometry or algae outcome. It supplies the starting calibration for the existing contact controller. Once snout pressure and pain teach the first direct lesson, the contact controller takes over. The rest of the brain still chooses how to swim, subject to the existing feeding and safety rules.

## First landing

Twelve new schools of eight bodies each faced four approaches to different faces and currents. Each copy started from the same posture for its condition. The learner swam 40 strokes in empty, still water, with four levels of effort. Only its weight and update count carried over. All test approaches ran with learning frozen. For the swap, each fish received the next fish’s calibration in a cyclic permutation. The fixed policy was chosen separately for each deadline using [v71’s independent calibration schools](grazing-deadline.json). The touch comparison had one prior landing on another face.

| Training or control | Meals by 48 ticks | By 72 | By 144 | Patches scattered by 72 |
| --- | ---: | ---: | ---: | ---: |
| Own swimming memory | 335 | 383 | 384 | 0 |
| Erase swimming memory | 254 | 331 | 370 | 5 |
| Swap swimming memory | 230 | 295 | 316 | 61 |
| Fixed 28%, 27%, 24% respectively | 249 | 336 | 370 | 23 |
| One contact lesson | 283 | 362 | 365 | 18 |
| v71 untrained | 56 | 65 | 65 | 319 |

At 72 ticks, the gain over erasure was 13.5 percentage points (paired 95% interval 8.0 to 19.1). The gain over the separately tuned fixed stroke was 12.2 points (8.9 to 15.6). Every row has 384 tests per deadline. The deadlines score the same trajectories. The lane isolates final thrust and gives every swimmer a visible target. It says little about how to find food, when to risk a landing or how to avoid a hunter.

## Free swimming

We reused the 12 v71 world seeds, each with five connected basins, 93 founding grazers and 15 hunters. Each ran for 600 ticks at width 1440. Two new runs per seed compare the full policy with one that clears only the swimming estimate before every tick. This control retains the same cautious start and can still learn from contact. The two earlier policies use the v71 archive. Replaying the first fixed seed reproduced its recorded row exactly.

| Policy | Reef meals | Scattered | Founders receiving contact lessons | Founders alive |
| --- | ---: | ---: | ---: | ---: |
| Swimming then contact | 228 | 38 | 136 | 834 |
| Clear swimming memory, keep contact | 203 | 36 | 118 | 840 |
| Fixed 24% | 194 | 30 | 114 | 848 |
| v71 contact learner | 186 | 123 | 152 | 825 |

Of 1,116 founding grazers, 1,064 made at least 12 swimming updates by death or tick 600. Only 418 began a grazing approach, and only 182 of those had made 12 updates before their first approach. Meals and scattered patches count all swimmers, including descendants. Each run checks the food energy ledger.

The new policy gained 2.83 meals per world over fixed caution (0.77 to 4.89). Clearing only the swimming memory reduced that difference to **2.08 meals per world, with a paired interval from −0.13 to 4.29**. Survival differed by −0.50 founding grazers per world against that control (−2.16 to 1.16). The clean comparison leaves both effects uncertain. These are exploratory paired t intervals across seeds. They do not correct for multiple comparisons. Small early changes can send an entire world down a different path. The results support a transferable motor estimate in the lane. The case for a lasting advantage in the sea remains open.

## Reproduce

Run from the repository root. The first commands check the simulation and summarize saved data. The optional rebuild writes fresh results. Browser checks use Playwright and Chromium. The [tensor port](python/README.md) checks 320 strokes against JavaScript.

```sh
node practice-check.cjs
node practice-study.cjs
node practice-seas.cjs
node grazing-browser.cjs --practice
python python/check_practice.py
```

```sh
set -e
node practice-study.cjs --run
out=$(mktemp -d)
for i in $(seq 0 11)
do
  node practice-seas.cjs --one "$i" > "$out/$i.json"
  node practice-seas.cjs --one "$i" reset > "$out/reset-$i.json"
done
node practice-seas.cjs "$out"
```
