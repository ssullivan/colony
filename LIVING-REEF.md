# The Living Reef · v35

[Swim the arches](https://ssullivan.github.io/colony/#arches) · [Test a taste in different water](https://ssullivan.github.io/colony/#sample)

The combined pond now has two new kinds of memories. Both belong to an individual and start empty at birth.

## What the fish can learn

**Where was the opening?** A rock wall carries either a jade or copper mineral band. Its opening is centered at 52 or 98 m, with the pairing determined by the basin seed. A swimmer approaching the wall can distinguish the band farther away than it can see the dark opening. Close up, it gets a vertical offset rounded to four units. While lined up with the opening it associates the band with its own delayed pressure sensation. The same band can cue a dive or ascent on a later approach, even when the opening is invisible. A collision while following a memory temporarily suppresses that association. The two memories can be wrong, especially after a migration.

**Does bitter mean dangerous here?** Three types of habitat contribute different amounts of a slow background compound. Their food coatings can develop under opposite chemical rules. Each sea uses one of six assignments and both basins share it. Only the environment uses this assignment. Currents mix the compound and the fourth scent receptor responds slowly. Moving food adjusts its coating over time. Neither the scent nor the taste identifies a safe meal.

At a sampled bite the grazer remembers bitterness and that receptor reading. When its gut responds, the usual delayed credit process assigns a share of the sensation to one or more bites. The swimmer keeps at most 16 such associations. Each contributes in proportion to credit, recency and similarity to the current water scent. A mild bite followed by nausea weakens a preference for mild food and can shift preference toward bitter food. A middle taste supplies no evidence for either direction. This deliberately tests a simple model with a single learned slope and a weak initial preference for mild food. It cannot represent a relationship where both extremes are bad.

Scent changes the contact decision and can influence later approaches through short flavor memory. The earlier sparse network still helps choose which food to approach. The new rule never receives the food's energy, bloom state, habitat index or future outcome. Spitting still gives no digestive lesson. In First taste, move the scent slider while keeping the original hunger, taste and approach forecast fixed. The slider changes only the new association in a copy.

## Moving through the reef

The existing turn command controls yaw with angular inertia. Two new inherited motor readouts use body and sensory cues plus activity from the deep and temporal networks. One controls pitch. The other can brake through zero into reverse, for example after contact with rock or when a nearby target is behind the fish. The reverse command is limited to 62% of forward thrust. Pitch approaches a target within ±0.78 radians. Axial thrust splits into horizontal and vertical components. Reversing changes the sign of both. The vertical fins also supply independent lift. Angle, yaw rate and reversal time are visible in Inspect. The gross locomotion and oxygen costs still depend on effort. Pitch and backing also cost energy.

The new arches are solid to swimmers and food. They interrupt sight of food, neighbors, predators, kelp and light signals. A contact removes motion into the wall and preserves sliding. The collision model uses rectangular rock volumes with a seven-unit clearance for swimmers and three for food. Surface texture and coral are visual. The current and chemical grids still flow through the coarse water cells. They do not solve fluid flow around the new surfaces. The model is an approximation of swimming, with no roll or separate fin hydrodynamics.

New combined ponds get both systems. Existing columns can opt in through **Reef arches → Add the living reef**. Installing the rocks moves overlapping objects to the nearest free surface. This selects full sparse learning, ordinary sampling and local scent memory. Older reservoirs of experience stay intact. New pressure and scent associations start empty. Experiment includes v34, a visibility-only arch controller and four open-water controls for the scent study.

## What the tests found

Intervals below are exploratory paired 95% Student t intervals with one difference per seed. The trials within one seed share a world. No multiple-comparison correction was applied.

### Course · 12 seeds

Six founding grazers per basin, two arches and four starting depths give 96 approaches per seed. Each fish has a practice approach starting four units below each opening. It acquires its pressure memory through the same observation and movement functions as a pond fish. Tests use fresh copies at 34, 65, 87 and 117 m with updates disabled. The three groups use the same body and start, with recall disabled, enabled or the two remembered pressures exchanged.

The test fixes yaw straight ahead, nominal thrust at 78% and sight range at 80. Sensing, fin corrections, pitch, braking, collisions and pressure use the live controller and physics. It isolates vertical control. Foraging, the deep and temporal motor contributions, predators and selection of an approach heading are absent. A miss, including going around or above the wall, costs the full 105 ticks in the score. The course measures route memory after guided practice. It does not measure how often a swimmer will discover a route.

| Controller | Passed out of 1,152 | Pass rate | Mean ticks | Contact ticks per attempt |
|---|---:|---:|---:|---:|
| Sight only | 803 | 69.7% | 74.1 | 22.3 |
| Recall | 1,150 | 99.8% | 52.6 | 0.14 |
| Swapped | 433 | 37.6% | 98.0 | 43.1 |

Recall improved success by 30.1 percentage points [27.7, 32.6] over sight alone. Swapping the memories made performance substantially worse. [Course results](ledge-results.json)

### Free swimmers · six seeds

Both treatments had the new body, rocks, scent memory, local opening reflex and predators. Only the use of remembered pressure for steering changed. Among 564 founding grazers followed for 600 ticks with recall enabled, 263 reversed at least once, 20 recorded an opening and six used recall. Survival was 51.06% with recall and 50.35% without, a difference of +0.71 percentage points [−1.70, +3.12]. The large course advantage did not establish a survival advantage. The next habitat test should put a repeating reward beyond an opening and count voluntary return trips. [Free-swimming results](reef-results.json)

### Water scent · eight seeds

We tested the contact policies in open water with v34 locomotion and the new variable coatings. Each policy followed 752 founding grazers across 600 ticks. Net energy is change in balance through death or the end of the run, plus 55 per conception. The data also account for stomach contents and deaths as in the [first taste experiment](FIRST-TASTE.md).

| Taste rule | Harmful bites per founder | Net energy | Survival |
|---|---:|---:|---:|
| Strong fixed aversion | 0.93 | −21.39 | 43.48% |
| Weak untrained preference | 1.22 | −10.52 | 48.67% |
| Learned across all water | 1.06 | −10.59 | 46.14% |
| Learned by scent | 1.07 | −10.75 | 47.07% |

Learning by scent improved net energy over strong fixed aversion by 10.64 [1.64, 19.63]. The weak untrained preference did similarly well. The direct comparison with pooled learning was −0.16 energy [−2.34, +2.02]. On the same 2,971 tested contacts of the scent learners, pooling those fish's own memories would have changed 66 choices. Local weighting corrected 41 and introduced 25 errors by the sign of the food's value. This comparison holds later encounters fixed. It gives no evidence of a reliable whole-life advantage from adding scent to the rule. [Water results](waters-results.json)

## Reproduce

Run from the Colony directory. The studies use Node.js and can take several minutes. Browser checks require Playwright and Chromium.

```sh
node reef.cjs
node ledge-study.cjs > ledge-results.json
node waters-study.cjs > waters-results.json
node reef-study.cjs > reef-results.json
node reef-report.cjs
node reef-browser.cjs
node tasting-browser.cjs
node aquarium.cjs
```
