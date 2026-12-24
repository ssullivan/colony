# Body Language · v48

[Read the tails](https://ssullivan.github.io/colony/#tails) · [Previous experiment](A-SECOND-LOOK.md)

In v47 a sustained curl almost always accompanied a sting. A simple rule scored better than learning from experience. What happens when the same gesture has two meanings in the same water?

## Meet two populations

Each grazer has either a forked or a fan-shaped tail. One population holds the curl during a sustained withdrawal and relaxes quickly after a harmless startle. The second releases its tail after the first stroke of withdrawal but braces it for an extra stroke after a startle. These are two **designed** responses to the pain and pressure reflexes. Their link to tail shape is fixed within a sea and varies between seeds. A child inherits the tail and starts with no learned associations. A migrant carries its history between basins.

The difference changes the visible body pose and what others can learn from it. The underlying pain, oxygen needs, pressure receptors, propulsion and metabolic rules are the same. This is an experiment with social information. It does not model differences in fin hydrodynamics or show that the behaviors evolved spontaneously.

## What a stranger can teach

Choose **Learn by tail**. In the isolated test a pupil sees a forked teacher and a fan-tailed teacher each visit stinging Rose. After each demonstration the pupil makes a direct check. One gesture is brief and one is sustained.

Now two copies of that pupil meet new swimmers with different markings beside a new color, Ice. We set the test chemistry separately in the two copies so the same visible gesture occurs through each swimmer’s own reflex. In this setup only one of the two Ice colonies stings. **Reveal** shows the key to the viewer. The observer only sees the movement, tail and ordinary cues.

In the starting test both strangers hold the curl. The forked tail produces a warning strength of 0.823 and the fan tail 0.177. After the usual color update the predicted skin sensations are 0.504 and 0.108. The first exceeds the 0.18 approach cutoff. The second allows a visit.

* **Change sea** reverses the link between tail and reaction during training and testing. The decisions reverse.
* **Swap memories** exchanges the two private learned weights and counts. The strangers and the water stay fixed. The decisions reverse again, this time making both choices wrong.
* **Skip checks** removes the pupil’s direct training contacts. The observer starts at 0.5 for both tails, giving a predicted skin sensation of 0.306 and skipping both.
* **Pool both tails** keeps the same lessons but discards the visual distinction. Both strangers then elicit the same decision. The most recent check has more influence.

The test uses the live contact, pressure, pain, observation, recognition and approach code. Positions are held still. Discomfort and pressure filters reset between demonstrations. The pupil’s own checks are isolated touches without a subsequent demonstration of its own movement. This isolates transfer from one individual to another through a shared visual feature.

## How the learner works

1. A grazer already records whether it stayed curled on the next stroke and whether its own skin hurt at the onset. These examples now also train a weight for its own tail shape. We assume it can sense its own shape.
2. After seeing a neighbor curl, it needs a second visible pose to interpret duration. A missing second view retains the original 0.8 warning. A visible tail is treated as fully distinguishable whenever the tracking test succeeds. There is no separate resolution limit.
3. A clean personal touch of the same pigment within 150 ticks before or after the sighting can train the weight for the observed tail. The learner compares the peak rise across six local skin channels against 0.15. Each touch can pair with one sighting. The latest unmatched event of the same kind replaces an older one. A prior touch teaches only after the current forecast is recorded. A seasonal change can invalidate the lesson.
4. The weight starts at zero. A held curl with pain or a brief curl without pain adds one. The opposite pair subtracts one. Each update retains 75% of the old weight. The warning for a held curl is 0.5 + 0.37 × tanh(1.35 × weight). The warning for a brief curl is one minus that value. This complementary rule is a built-in assumption. The sign and strength come from experience. The existing personal trust gate still adjusts the color update.

The learner never sees the neighbor’s pain, the internal switch controlling its muscles or the colony’s chemistry. Color, visible morphology, duration and personal discomfort can all be imperfect evidence. The short tracking window uses an ID to follow a body across frames. A tail association stores no teacher IDs.

## Field comparison

We ran 16 new seeds with four rules for 900 ticks each. Each starts with 93 grazers and 15 hunters in three connected basins, with seasonal gardens, individual recognition, adaptive ripple filters and second looks. In eight seas the forked population releases early during pain. In eight the fan population does. All fish can record the same evidence. Only the rule used for steering differs.

* **Fixed** uses v47’s hand-written shortcut, 0.8 for a held curl and 0.2 for a brief one.
* **Neutral** assigns 0.5 to every curl with a visible second pose.
* **Pooled** learns one weight across both tails.
* **By tail** learns a separate weight for each population.

The neutral arm also scores all interpretations on exactly the same sightings. A recorder outside the learner uses the hidden chemistry at the time of closure. Swapped reads the other tail’s weight at the time of prediction. Own curls uses v47’s estimate from the observer’s body alone. Multiple fish can see the same act. Results average the within-sea scores, with equal weight per seed.

### Reading a stranger

| Warning rule | Same tail, 1,403 sightings | Different tail, 812 sightings |
|---|---:|---:|
| Fixed | 0.3713 | 0.3625 |
| Neutral | 0.2500 | 0.2500 |
| Pooled | 0.1263 | 0.5133 |
| By tail | 0.1188 | 0.2331 |
| Swapped, scoring only | 0.2723 | 0.5342 |
| Own curls, scoring only | 0.1878 | 0.3849 |

Entries are mean squared errors. Lower is better. Learning by tail beat pooling on different-tail sightings in all 16 seas by an average 0.2803 (95% interval 0.2561 to 0.3045). On same-tail sightings it beat pooling by 0.0075 (0.0042 to 0.0107).

**Most of the gain across populations came from staying uncertain.** Separating the weights stops a fish from applying a well-practiced response to strangers that behave differently. It predicts 0.5 for a tail with no experience. The advantage over always predicting 0.5 for the other population was just 0.0169 (0.0113 to 0.0226). Fifteen seas improved. One supplied no checked examples before a different-tail sighting.

A relevant weight had been updated before 1,029 of 1,403 same-tail sightings but only 83 of 812 different-tail sightings. On the 83 the mean squared error was 0.0890. That figure pools a selected subset of events. A school in which everyone has ample experience could behave differently. There is no way to learn the other population’s weight from a fish’s own curl alone. In the neutral seas, founding grazers recorded 6,112 self examples, 278 sightings checked against earlier personal touches and 96 checked against later ones.

### Steering in open water

| Rule | Stings | Anemone energy | Final reserves | Offspring | Alive |
|---|---:|---:|---:|---:|---:|
| Fixed | 1.795 | 13.19 | 20.69 | 0.745 | 35.82% |
| Neutral | 1.720 | 13.56 | 21.47 | 0.763 | 37.16% |
| Pooled | 1.777 | 13.34 | 21.53 | 0.767 | 36.90% |
| By tail | 1.746 | 13.94 | 20.68 | 0.743 | 36.90% |

Each entry is per founding grazer. Anemone energy counts 10 times safe visits minus 10 times stings. Final reserves count zero for losses. Offspring counts observed newborns of founders. By tail gained 0.75 anemone energy over Fixed (−0.41 to +1.91), with +1.08 percentage points survival (−1.70 to +3.85). Compared with pooling, the difference in survival was zero (−2.54 to +2.54). The prediction advantage did not establish a survival or reproductive advantage.

All intervals are paired 95% Student t intervals across 16 seeds, exploratory and without correction for multiple comparisons. The two opposite response types create a deliberate test for learning. These results do not establish that any two natural populations communicate this way.

## Try it in the living sea

In [Body Language](https://ssullivan.github.io/colony/#tails) choose **Learn by tail** and **Apply to all basins**. This enables the optional rule in the Combined brain, with recognition, second looks and the ripple sense. Existing reefs retain their layout and seasons. A newly installed reef gets seasonal anemone gardens. Restart also offers two tail types when the local body map, ripple sense, recognition and second look are active.

## Reproduce

Run in the repository root with a recent Node.js. The full study uses seven workers and takes several minutes. The browser test uses Playwright and Chromium.

```sh
node dialect.cjs
node dialect-study.cjs > dialect-results.json
node dialect-report.cjs
node dialect-browser.cjs
```

[Results](dialect-results.json) · [Study](dialect-study.cjs) · [Learner and display](dialect.js) · [Staged test](dialect-trial.js)
