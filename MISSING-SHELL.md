# The Missing Shell · v57

[Change a nest](https://ssullivan.github.io/colony/#missing) while the builder is holding a second shell. Choose **See first return** to inspect the picture just before the next placement. Try **Move one**, four shells, fast swimming and Heading 5. The new location is visible while the old one is hidden. A builder that remembers the old location can count the same piece twice.

Each grazer can store a nine by nine picture of the rim it is building. On each delivery it checks the patches within close sight and keeps its previous belief about hidden patches. An empty visible patch erases an old shell mark. The contact from its own new placement adds a pulse. The fish estimates readiness from these marks and the [learned threshold](NESTS.md). It gets neither the physical shell total nor the required number. The grid, its alignment to a known rim and the rule for updating the picture are built in. The fish learns when to brace. It can learn that the rim changed without knowing why.

An optional surge removes one piece from an unbraced rim every 180 ticks, staggered across sites. The object rolls outward over 24 ticks. Fish receive no special notice. In the two visual modes or with surges enabled, a collapsed nest can leave a stale memory until the fish revisits or switches sites. Legacy still-water delivery worlds keep the v56 reset rule.

## One change at a time

All policies start each case with the same threshold from one undisturbed practice bout. The examiner moves an existing shell during the second pickup. **Deliveries** tracks successful personal placements. **Look once** starts every look with a blank picture. **Remember rim** updates the existing picture. Each sees the same material up to the intervention. The score counts first attempts made at exactly the physical minimum.

| Change | Deliveries | Look once | Remember rim |
| --- | ---: | ---: | ---: |
| Nothing | 192 | 116 | 192 |
| Remove one | 0 | 77 | 170 |
| Add one | 0 | 75 | 178 |
| Move one | 192 | 55 | 151 |

Each row tests 32 headings, three test speeds and rims that require three or four shells. Every case eventually finished. These are deterministic controls. The picture can alias overlapping shells or retain a missing shell beyond sight. Moving a piece without changing the quantity produced 28 early and 13 late attempts under memory. The case for memory depends on what can change in the world.

## In open water

Twelve new paired seas ran for 900 ticks per policy with surges, local pain, Long lives and the prey-only web. Other grazers could contribute. Each basin checked ownership and energy on every tick. Maximum absolute basin discrepancy was below 0.000000025.

| Totals | Deliveries | Look once | Remember rim |
| --- | ---: | ---: | ---: |
| Swept pieces | 247 | 262 | 237 |
| Brace attempts | 1,378 | 1,111 | 1,256 |
| Shelters built | 467 | 444 | 482 |
| Founding grazers alive | 646 | 643 | 636 |
| Young grazers reaching 180 ticks | 219 | 224 | 216 |

Remembering the rim yielded 3.17 more shelters per sea than using the current view alone (paired 95% t interval 1.11 to 5.23). Compared with tracking deliveries alone the difference was 1.25 (−1.36 to 3.86). Survival and offspring counts showed no clear advantage. The picture drew on a hidden patch during 444 of 1,706 placements. The change from the personal delivery rule would have flipped 193 immediate decisions on the same observations.

Run `node rim-check.cjs`, `node rim-report.cjs` and, with Playwright and Chromium, `node rim-browser.cjs`. Regenerate the [records](rim-results.json) with `node rim-study.cjs /tmp/rim-seas 4` in a fresh directory followed by `node rim-report.cjs /tmp/rim-seas`.
