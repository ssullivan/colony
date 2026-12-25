# Out of Sight · v74

[Watch the first choice](https://ssullivan.github.io/colony/#out-of-sight). Both fish glimpse the same algae and make the same escape turn. The green swimmer keeps its own memory. The amber swimmer starts with the opposite side remembered. The dotted ring marks each fish's estimate. The arrow shows its turn command. Change the patch side, reverse the escape or remove the algae while the fish face away.

To see learned patience, choose **Reset patience**, enable removal, then select swimmer 2 and **Four patches vanished** under earlier encounters. The two copies will spend different amounts of time searching. To use the controller in a new five-basin sea, choose **Set up a memory reef** and review the restart settings. Existing seas keep their settings.

## What the fish can know

The grazer has room for one short-lived prediction. When it sees a patch it stores an offset in its own frame, from rounded range, bearing and vertical offset. After each stroke it rotates that offset by its sensed change of heading and subtracts its estimate of travel. Three filtered pressure channels and the body's pitch and roll supply that estimate. These inputs are quantized. The [memory module](reef-memory.js) receives no world coordinates, patch identifier, actual velocity, removal flag or current map.

A predator escape can interrupt attention. The position keeps updating during the escape. Once free to search, the fish turns toward its estimate and uses modest thrust. A remembered point cannot award food. Normal vision and the existing physical contact rules still apply. Competing food, routes and safety responses have priority. A closer meal that shortens the visual search cannot teach the fish that its previous patch disappeared.

The fish accepts a sighting within 7 units of its prediction plus 0.55 units for each elapsed stroke. A different patch can fool it. After three consecutive empty views well inside the forward field it drops the prediction. Occlusion can fool this test too. A collision, sleep, carrying, a basin crossing or a 40-stroke limit can also end the search.

The position update and orienting response are programmed. The fish learns how long to persist. Its confidence starts at 0.75. After a search, an apparent match moves confidence a quarter of the remaining distance toward one. Three empty views move it a quarter of the way toward zero. Confidence sets a search budget of 4 to 24 strokes. The budget is specific to that fish and resets at birth. Freezing learning preserves the confidence while the short-term position continues to change.

## One glimpse, two possible locations

Twelve new schools of eight bodies each faced two patch sides, two escape directions and three incident flows (−0.32, 0 and +0.32). The isolated lane uses the same terrain deflection, water physics, actuator limits and grazing contact as Colony. The test imposes a half-turn with actual motor commands. No hunter or full foraging network runs in the lane. The first glimpse cannot influence movement before release. Both possible positions lie behind the fish at release in every scored trial.

| Memory or comparison | Shorter turn requested | Saw algae again | Meals |
| --- | ---: | ---: | ---: |
| Updated position | 1,146 | 1,088 | 1,038 |
| Opposite side remembered | 18 | 1,044 | 310 |
| Reflex reversing the escape | 570 | 1,110 | 624 |
| Memory erased | 0 | 0 | 0 |
| Position frozen during escape | 60 | 0 | 0 |
| Rotation alone during escape | 1,146 | 1,088 | 1,044 |

Each row has 1,152 trials with a 100-stroke limit including the escape. A correct choice means the sign of the first turn request matches the shorter turn toward the patch. The erased copy continues straight, so it earns no correct choices. The active reflex turns against the escape direction for up to 20 strokes or until it sees the patch. It saw the algae again more often than the full controller but collected fewer meals. Approaching from the wrong side can leave a fish badly aligned with the surface. Crossing the patch's sightline is easier than making a good landing.

The full controller collected 35.94 percentage points more meals than the reflex (paired 95% interval 32.45 to 39.42). Tracking water motion reduced the mean three-dimensional position error at release from 7.15 to 3.58 units compared with rotation alone. It did **not** improve feeding over rotation alone (−0.52 points, −2.03 to +0.99). The half-turn tests a very particular geometry. A simpler directional memory is sufficient here.

When the patch was removed behind the fish, the first turn stayed identical in all 1,152 trials. The fish dropped the prediction after three empty looks in 1,020 trials. In the others, the search could expire or be interrupted before enough evidence arrived. No removed patch paid out.

## Does experience transfer?

Each of 96 new bodies had four encounters with patches that stayed or four with patches that disappeared. A third copy had no earlier encounters. Between encounters the lane reset posture, pain, physical state and the short-term position. All copies had the same prior swimming calibration. Only learned confidence carried over. Evaluation reversed the escape direction and used an opposing current. Learning was frozen during testing.

| History | Mean confidence | Meals with patch present, of 192 | Search strokes with patch absent | Confirmed empty views |
| --- | ---: | ---: | ---: | ---: |
| Four stayed | 0.909 | 154 | 2,026 | 160 |
| Four vanished | 0.361 | 154 | 1,851 | 71 |
| No history | 0.750 | 154 | 2,026 | 160 |

Earlier disappearances shortened searches by 0.91 strokes on average when the target was missing (0.70 to 1.12). The fish gave up earlier, which also meant fewer chances to confirm absence. Equal meal counts on this test do not establish equal performance in harder conditions.

## Open water

The experiment used the same 12 worlds as [v73](closing-seas.json), with 93 founding grazers and 15 hunters in each, at width 1440 for 600 ticks. Replaying the first v73 control reproduced the archived row. Each run checked the food ledger. Outcomes count all reef meals and scattered patches, plus survival of founding grazers.

| Outcome | Remember | v73 | Mean change per world, paired 95% interval |
| --- | ---: | ---: | ---: |
| Reef meals | 235 | 234 | +0.08 (−2.24 to +2.41) |
| Scattered patches | 44 | 49 | −0.42 (−1.45 to +0.61) |
| Founding grazers alive | 852 | 851 | +0.08 (−1.55 to +1.72) |

Only 69 of 1,116 founding grazers searched for a lost patch. They made 90 searches, saw 41 apparent matches and recorded seven empty locations. Confidence changed in 39 founders. Expiration counts include predictions abandoned before a search began. The comparison gives no clear feeding or survival advantage. The controller stays optional. All intervals in this report are exploratory paired t intervals with the seed as the unit and no adjustment for multiple comparisons.

## Reproduce

Run from the repository root. The browser test uses Playwright and Chromium. The [tensor check](python/README.md) compares both present and missing targets.

```sh
node recall-check.cjs
node recall-study.cjs
node recall-learning.cjs
node recall-seas.cjs
node recall-browser.cjs
python python/check_reef_memory.py
```

To regenerate the archives, use the following commands. The turn study stores release time, correct choice, time to reacquire, meal, scattered patch, time to reject, position error and whether the patch was behind the swimmer. Each group follows the script's policy order. Missing measurements are null.

```sh
set -e
node recall-study.cjs --run
node recall-learning.cjs --run
out=$(mktemp -d)
for i in $(seq 0 11)
do
  node recall-seas.cjs --one "$i" > "$out/$i.json"
done
node recall-seas.cjs "$out"
```
