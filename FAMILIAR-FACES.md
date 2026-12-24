# Familiar Faces · v45

[Meet the pair](https://ssullivan.github.io/colony/#faces) · [Reverse the reef](A-CHANGE-OF-TIDE.md) · [Read the transplant experiment](REEF-LEARNING.md)

A grazer sees a neighbor recoil as an anemone closes. A sting could explain the movement. So could a collision. Should the grazer give more weight to a neighbor whose reactions have predicted its own experience?

## Two identical warnings

The lab copies a living grazer, clears its anemone memories and stages a series of encounters. Each round, A recoils after a Rose sting. B recoils because we deliver a flank tap beside a safe Honey. After each sighting the pupil touches the same color. Both teachers then give the same warning beside an unfamiliar Ice colony, in separate copies of the same trained pupil.

For grazer 32 in the starting sea, two rounds gave the following predictions. Values are expected peak skin sensations. Above 0.18 the grazer vetoes a deliberate approach.

| Training and decision rule | A warns | B warns |
|---|---|---|
| Recognize markings | 0.685 · skip | 0.057 · visit |
| Exchange histories | 0.057 · visit | 0.685 · skip |
| Pool both neighbors | 0.264 · skip | 0.264 · skip |
| Give each warning ordinary strength | 0.490 · skip | 0.490 · skip |
| Miss both training reactions | 0.490 · skip | 0.490 · skip |

The lab uses the live touch, sight, withdrawal, learning and approach code. It forces the training contacts, resets posture and discomfort between presentations, and supplies a clear view for each final test. The default pupil has the highest inherited social attention in its basin unless you selected a grazer. Other pupils can make different choices. Ice actually stings here, so discounting B leads to a mistake. The experiment isolates the effect of the source on a decision. Its effect on fitness needs a different test.

## What a swimmer remembers

* A visible pattern consists of five colored spots. A deterministic texture generator maps swimmer IDs to 1,024 patterns, so two grazers can look alike. The observer sees the whole pattern whenever it sees the reaction. There is no separate acuity or viewing angle test for spots. Tracking uses IDs for one stroke. Only the pattern enters the trust record.
* The latest observed reaction for each pigment can get credit once, on the next unmasked personal contact with that color within 180 ticks. A later sighting replaces an earlier one of the same color. A rise above 0.15 in any of six skin channels counts as pain. The observer learns whether the withdrawal or absence of withdrawal matched its own sensation. A change in the reef can make an accurate observation go stale.
* Every grazer keeps its eight most recently checked patterns and an aggregate count. Trust starts at 0.75. With weight d equal to 2 raised to the negative elapsed age in inherited half-lives, the estimate is (0.75 + d × matches) / (1 + d × checks). Counts persist and regain full weight at each check. A new grazer starts blank.
* The hand-written gate squares the ratio of trust to 0.75, caps it at 1.4, then blends it with 1 using inherited attention. This scales only the fast update from seeing a reaction. The Combined controller still handles food, breathing, evasion, sleep, personal touch and the other sensory channels. Ratings are independent of the caller memory used by communication.

## How often is a familiar neighbor useful?

In an [eight-sea pilot](recognition-habitat.json) we counted all observers, including offspring. An external tracker used exact identities and unlimited slots. In scattered water, only 32 of 1,492 sightings came from a neighbor whose earlier reaction the observer had checked. Grouping the same colonies produced 101 of 1,953. The paired increase was 8.63 per sea (95% interval 1.94 to 15.31). This motivated a fresh test with the actual visual patterns.

Each garden is a soft branching structure with five colonies of each color. Twelve gardens replace 240 scattered colonies per basin. Stems are visual and passable. Colony spacing, contact radius, ±10 energy, 120-tick closure and color counts stay the same. The change moves food and risk together. The first hidden color exchange occurs at tick 451.

We ran four conditions for 900 ticks in each of 16 new seas, with 93 founding grazers per sea. Each condition records the same kinds of evidence. Scattered and Gardens give all observations ordinary strength. Pooled uses one reliability estimate in gardens. Faces uses a separate estimate per pattern there. Sightings and checks are totals across founding grazers. Outcomes are per founder, including those that died.

| Condition | Sightings | Familiar | Familiar then checked again | Stings | Anemone energy | Offspring | Alive |
|---|---:|---:|---:|---:|---:|---:|---:|
| Scattered | 2,220 | 56 | 5 | 1.561 | 10.40 | 0.796 | 37.16% |
| Gardens | 2,660 | 174 | 37 | 1.678 | 12.51 | 0.696 | 35.69% |
| Pooled | 2,640 | 171 | 37 | 1.674 | 12.59 | 0.695 | 35.75% |
| Faces | 2,672 | 176 | 39 | 1.676 | 12.56 | 0.697 | 35.89% |

Gardens increased sightings of familiar patterns in 13 of 16 seas. With ordinary warning strength, anemone energy rose by 2.12 per grazer (0.42 to 3.82), stings increased by 0.118 (0.011 to 0.224), and observed newborns per founder fell by 0.100 (0.046 to 0.153 fewer). The layout affects access to other resources as well. These comparisons cannot tell us why births fell.

**No clear advantage for recognition.** Faces minus Pooled gave −0.034 direct energy (−0.148 to +0.080), +0.002 stings (−0.004 to +0.008) and +0.13 percentage points survival (−0.15 to +0.42). Among 484 checks in Faces, 445 agreed with the reaction. Only 39 were checks of already familiar patterns. On those same 39 events, mean squared prediction error was 0.1497 for individual trust and 0.1505 for shared trust. These are selected encounters. The observer is less likely to touch a color it already avoids. The natural seas give no neighbor a scripted tendency to produce false alarms.

Intervals are approximate paired 95% Student t intervals over seeds, without adjustment for multiple comparisons. Many seed differences were zero. The raw energy field counts surviving founder reserves. Direct energy in the table counts 10 times visits minus 20 times stings. Neither measure includes energy held by offspring.

## Does a different weight change movement?

The founder study records a narrow diagnostic called `flips`. It compares the final sighting that tick against an ordinary update when that color already had a fast score. Two Faces scores crossed the approach threshold differently. Either change might be overwritten before a grazer can use it.

We therefore replayed all 16 Faces seas, including offspring. After a single unambiguous sighting with a changed weight, we recalculated the fast score with ordinary weight, preserving every earlier observation. For up to 120 ticks, until new evidence for that color or an ambiguous group of observations, we tried that score in a copy of the decision at each anemone opportunity. We restored the actual score before motion. We counted the first difference in both target color (including no target) and a motor command, with tolerance 0.000001. The replay verified final founder survival counts and total remaining energy against the original run in each sea.

Of 4,086 sightings, 34 were ambiguous. Recognition changed 216 of the remaining updates. Of these, 160 had a later opportunity to check the decision. Across 3,598 paired decision probes we found two observations that changed both target and movement.

* In brocade-0 at tick 515, #30 saw #194 recoil by safe Violet. The observer’s low trust reduced the new prediction from the ordinary 0.490 to 0.131. At tick 516 it approached Violet instead of passing up the anemones. Turn changed from −0.676 to +0.113.
* In brocade-2 at tick 161, #160 saw #170 swim calmly beside safe Ice. High trust reduced the prediction from 0.245 to 0.170. At tick 278 the grazer pursued Ice instead of Rose. Thrust fell from 0.288 to 0.120.

These are immediate decisions. We did not force either alternative path to continue. This test can miss combined effects of multiple lessons, later decisions and ambiguous sightings. The field result suggests testing whether particular neighbors are consistently misleading before adding more machinery to recognize them.

## Reproduce

Run from the repository root with a recent Node.js. The study scripts take several minutes and run multiple seas in parallel. The browser check uses Playwright with Chromium.

```sh
node markings.cjs
node recognition-study.cjs > recognition-habitat.json
node markings-study.cjs > markings-results.json
node markings-audit.cjs > markings-decisions.json
node markings-report.cjs
node markings-browser.cjs
```

[Founder outcomes](markings-results.json) · [Decision logs](markings-decisions.json) · [Recognition](markings.js) · [Garden layout](thickets.js) · [Paired comparisons](markings-report.cjs)
