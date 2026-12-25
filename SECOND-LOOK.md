# A Second Look · v77

[Run a crossing](https://ssullivan.github.io/colony/#look-around) · [Blocked trials](scout-study.json) · [Free swims](scout-seas.json) · [Earlier survey experiment](BLIND-FORK.md)

Can a fish learn when to spend time getting a better view? A remembered meal lies beyond two passages. One ends in rock. Both fish start at rest with empty surface maps. Try **Water → Stays cloudy** and **Twin → Always look** to see when patience costs time.

## What the animal knows

The route planner uses the v76 local map of first surface returns and a four-stroke motion forecast. It recomputes its path on each eligible stroke. In the three new modes, the sensation model has no vote between turns. It still handles bodily needs. The historical controls remain available for reproducing the earlier experiments.

* **Map while swimming** collects a view every fifth eligible stroke even without a meal route. It also looks on each route decision. It uses the same limited sight, heading, pressure and motion updates as the animal. Its map holds up to 48 points for at most 52 strokes.
* **Always look** starts an inspection on an uncertain approach. The proposed route must bend, the goal must be at least 64 units away, sight must be 48 or less, and there must be no distant rock already mapped in the corridor. The fish uses low thrust and sweeps its heading about 14° either side of the goal for up to 16 strokes. It keeps moving under normal physics. A mapped surface at least 52 units ahead and less than 48 units off the goal axis counts as a longer view. On that stroke the fish resumes steering along the updated route. A 52-stroke cooldown limits repeat inspections.
* **Learn when to look** adds a private estimate starting at 0.5. A completed inspection moves it halfway toward one for a longer view, zero otherwise. Below 0.25 it skips a look. After four skips it probes again. Interrupted attempts teach nothing. Freezing learning holds the estimate fixed. Danger, breathing, sleep and other higher priority behavior can interrupt the approach. A newborn or migrant starts fresh.

These thresholds and the sweep are programmed. The learned part is the expected chance of seeing distant rock during an inspection. This proxy can reward an irrelevant rock. The fish receives no passage label, visibility schedule, collision result or arrival score as a teacher.

## 384 blocked crossings per condition

Twelve seeds each supply eight bodies, two mirrored exits and two mirrored starting headings. Passage width, angle and clearing time vary by body. Each body practices its motion. The learner then gets three short approaches in one kind of water. Only its estimate, sample count and skip count carry over. Each held-out crossing starts with the same body and meal vector. All routes were blocked on the first stroke. The test harness supplies the meal memory and a sight limit. It never inserts a survey.

The fish start with 40 units of sight for four strokes, then 28. In intermittent water both twins get 80 units for two strokes starting between strokes 8 and 16, even if they swim on. In persistent murk that opening never comes. The opening is scripted in the lab. The free sea uses ordinary visibility. The first crossing of x = 301 scores the passage. Arrival requires coming within 18 units of the meal in 3D by stroke 115. Time includes failures at the cap. Clean arrivals have zero rock contact. Contact counts are strokes spent touching rock.

| Water | Practice or intervention | Open passage | Arrivals | Clean | Contact strokes | Mean strokes |
|---|---|---:|---:|---:|---:|---:|
| Brief clearing | Matched practice | 384 | 364 | 362 | 26 | 76.3 |
| | Opposite practice | 209 | 204 | 179 | 2,292 | 89.6 |
| | Swim on | 209 | 204 | 179 | 2,292 | 89.6 |
| | Always look | 384 | 364 | 362 | 26 | 76.3 |
| | Wait without turning | 384 | 366 | 358 | 100 | 76.8 |
| | Erase map after clearing | 321 | 289 | 239 | 1,045 | 82.7 |
| Lasting murk | Matched practice | 192 | 189 | 169 | 2,005 | 90.8 |
| | Opposite practice | 192 | 176 | 175 | 1,289 | 97.7 |
| | Swim on | 192 | 189 | 169 | 2,005 | 90.8 |
| | Always look | 192 | 176 | 175 | 1,289 | 97.7 |
| | Wait without turning | 192 | 178 | 166 | 1,673 | 98.0 |

In intermittent water, waiting increased correct entries by **45.6 percentage points** over swimming on (95% paired interval 42.1 to 49.0). Turning during the wait added no correct entries. Its clean arrival difference versus waiting without turning was +1.0 points (−1.4 to +3.5). Erasing the map after the two clear strokes leaves the body already turning and the meal memory intact. That partial intervention still reduced correct entries by 16.4 points (10.7 to 22.1).

Matching practice to the water reproduced the best fixed rule for first choice in each condition. In lasting murk every group was at chance. Skipping the wait saved **7.0 strokes** on average (6.4 to 7.6) but increased total contact strokes. The clean arrival difference versus always looking was uncertain at −1.6 points (−5.9 to +2.8). Intervals use 12 paired seed differences and a t multiplier of 2.201. The repeated crossings within a seed share bodies. This tests predictable visibility regimes, with no evidence yet for generalization to a new kind of obstacle.

## Free-swimming encounters

Twelve paired five-basin worlds ran for 600 ticks with split reefs. In this table a blocked decision is a stroke where the planned path bends. Several can belong to the same approach. A change means dropping old points would change the proposed steering command before inspection or subsequent reflexes.

| Count | Map while swimming | Learn when to look |
|---|---:|---:|
| Passing views | 99,252 | 99,258 |
| Meal route decisions | 4,392 | 4,371 |
| Blocked decisions | 222 | 224 |
| Blocked with older points | 155 | 160 |
| Blocked with changed proposal | 5 | 17 |
| Distinct fish with a blocked decision | 14 | 14 |
| Fish followed for 16 further strokes | 13 | 13 |
| At least one subsequent contact | 8 | 7 |

Only **nine** inspections started. Seven were interrupted and neither completed inspection found a longer view. The small number of independent encounters and different trajectories preclude a claim of benefit. The 16-stroke check starts after the first observed blocked decision per animal and omits incomplete follow-up. It counts any rock contact in that interval. Planning stays optional. A school test that closes a familiar route would supply many more matched decisions. Measure the first new passage choice, contacts, arrivals and elapsed strokes, with matched prior views for both brains.

## Reproduce

Run from the repository root. Without regeneration arguments the studies validate and summarize saved results.

```sh
node scout-check.cjs
node scout-study.cjs --run
dir=$(mktemp -d)
for i in $(seq 0 23); do node scout-seas.cjs --one "$i" > "$dir/$i.json" || exit 1; done
node scout-seas.cjs "$dir"
python python/check_scout.py
node scout-browser.cjs
```

The Python check needs PyTorch. The browser check uses Playwright with Chromium and accepts a URL as its first argument. V76 remains available at [The Blind Fork](https://ssullivan.github.io/colony/#blind-fork).
