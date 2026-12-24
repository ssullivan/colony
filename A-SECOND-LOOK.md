# A Second Look · v47

[Watch a reaction](https://ssullivan.github.io/colony/#look) · [The ripple experiment](A-RIPPLE-IN-THE-WATER.md)

A neighbor curls beside a closing anemone. Was it stung, or did the snap startle it? A grazer can now use its own history of movement and skin sensation to interpret another swimmer’s reaction.

## Is a shared ripple informative?

First we replayed the 16 brocade seas with v46’s separate ripple filters. The observer had to see the colony close, see a nearby fish, and see that fish again on the next stroke. For every such sighting we recorded the pressure pulse the observer felt on that stroke. The recorder kept the hidden chemistry at the time of closure outside the simulation. Final surviving founder counts and energy matched the earlier experiment.

| Snap at the viewer | Stinging when the neighbor curled | Stinging when calm |
|---|---:|---:|
| No fast pulse | 576 / 992 (58.1%) | 71 / 648 (11.0%) |
| Weak, below 0.375 | 317 / 554 (57.2%) | 47 / 378 (12.4%) |
| Stronger | 317 / 553 (57.3%) | 41 / 421 (9.7%) |

The snap offered little separation. Every colony snaps as it closes. The observer’s distance and other disturbances influence what reaches it. These are descriptive counts of sightings, including different views of one event. The previous study counted a demonstrator once per stroke. [Raw census](coincidence-results.json)

## Can experience change what a fish sees in a curl?

Try **Harmless snap** with two training pairs. A copy of the chosen grazer has experienced two harmless snaps and two snaps paired with brief skin pain. The former trigger a single startle. Pain prolongs the withdrawal. Training takes place without anemones, so there is no color memory to reuse.

The test places a stranger beside an unfamiliar Ice colony. The same local pressure impulse accompanies both types of closure. The stranger curls on the first stroke in both cases. On the next stroke it either begins to relax or remains fully curled. The tank runs contact physics, the pressure sense, the withdrawal reflex, line of sight, observation, the memory update and the ordinary approach test. It holds positions fixed, clears discomfort and resets the habituation filters between training examples. It isolates the pathway and does not run the full free-swimming controller. The images illustrate the two poses.

| Rule | Brief curl | Sustained curl |
|---|---:|---:|
| Wait only | 0.490 · skip | 0.490 · skip |
| Any curl | 0.343 · skip | 0.343 · skip |
| Ripple only | 0.343 · skip | 0.343 · skip |
| Second look | 0.163 · visit | 0.571 · skip |
| Both cues | 0.163 · visit | 0.571 · skip |

These are final predicted skin sensations for Ice. Above 0.18 the grazer skips a deliberate approach. **Swap memories** exchanges the grazer’s private records of sustained and brief curls. The last two decisions reverse. **Miss second look** preserves the warning in both scenes. **Mute snap** blocks only the observer’s test pulse and breaks the match for Both cues. The motion rule still works. Zero training pairs restores the ordinary warning.

## What reaches the learner?

* A new curl starts a private record of the animal’s own movement, whether it felt a fast pulse at the onset, and whether peak skin sensation exceeded 0.15. The next stroke completes one of four counters for brief or sustained curls, with or without a pulse. Offspring start blank. The swimmer never receives the reason for the discomfort.
* A visible neighbor’s first curl delays the warning update by one stroke. A second visible pose supplies the duration category. The pulse category comes from the **observer’s** own pressure sensor. The observer has no access to the other fish’s skin, motor command, reflex threshold or source of pain. Tracking uses an ID over the short observation window. The stored experience contains no individual ID.
* The prediction equals (0.8 + painful examples) / (1 + matching examples). An unseen second pose retains the original 0.8 warning. Any curl pools all examples. Ripple only matches pulse presence, Second look matches duration, and Both cues requires both. The fixed prior contributes one example. The v45 trust gate still adjusts the update strength from a neighbor’s markings. An intervening direct lesson on the same color takes priority.
* This is a hand-designed way to reuse learned associations. The control swaps show that the stored evidence affects a specific decision. They do not show that the fish understands another animal’s experience.

## Open water

We ran four copies of each of 16 new seas for 900 ticks with 93 founding grazers and 15 hunters, seasonal anemone gardens, individual recognition and adaptive ripple filters. **Instant** is the unmodified v46 policy. **Wait only** delays a recoil by one stroke with its original warning strength. **Second look** uses movement history. **Both cues** additionally requires a matching snap. Calm visits still update immediately in every condition.

### Same observations, different predictions

For the waiting control we scored every alternative on the same visible events. Of 2,374 delayed updates across all grazers including offspring, 67 lacked a second view. Among the remaining 2,307, stinging colonies accounted for **33 of 842 brief curls (3.9%)** and **1,349 of 1,465 sustained curls (92.1%)**. Only 1,241 sightings had at least one matching example of the observer’s own curl duration.

The recorder compares the warning strength before the trust gate with a binary target indicating whether the colony stung at the original closure. It keeps the hidden key outside the learner. A fish can be paired with the wrong colony by proximity. One demonstration can have several observers. Every sea receives equal weight.

| Rule | Mean squared error |
|---|---:|
| Wait only | 0.2790 |
| Any personal curl | 0.2929 |
| Ripple only | 0.2916 |
| Second look | 0.2085 |
| Both cues | 0.2339 |
| Hand-written duration shortcut, offline | 0.0791 |
| Duration frequencies from the other 15 seas, offline | 0.0607 |

The duration learner beat waiting by 0.0705 (95% interval 0.0568 to 0.0842), a 25.3% reduction. It also beat the combined rule by 0.0254 (0.0168 to 0.0340). Both comparisons favored duration in every sea. Requiring the pulse match as well can leave the grazer with fewer examples.

**A simple shortcut did much better.** After seeing the results we tested a rule assigning 0.8 to a sustained curl and 0.2 to a brief one. The last row assigns the observed fraction of stinging colonies for each pose in the other 15 seas. These two post hoc references use no personal history and never steer a fish. They show how much information about danger the simulated reflex already puts into the visible movement. They do not establish an advantage from learning over an appropriate instinct.

### What changed in the sea?

| Steering | Stings | Anemone energy | Final reserves | Offspring | Alive |
|---|---:|---:|---:|---:|---:|
| Instant | 1.644 | 11.43 | 20.89 | 0.708 | 36.63% |
| Wait only | 1.637 | 11.01 | 20.85 | 0.699 | 36.42% |
| Second look | 1.649 | 11.20 | 21.25 | 0.718 | 36.90% |
| Both cues | 1.660 | 10.88 | 20.88 | 0.716 | 36.83% |

Outcomes are per founding grazer. Anemone energy counts 10 times safe visits minus 10 times stings. Final reserves assign zero to founders that died. Offspring counts newborns observed at the end of a stroke. The motion rule changes the warning strength on 1,252 of 2,323 visible two-stroke observations in its own seas. A changed strength need not cross the approach threshold or change a motor command.

Compared with waiting alone, Second look gave +0.18 direct energy (−0.24 to +0.61), +0.47 percentage points survival (−1.91 to +2.86) and +0.019 offspring (−0.009 to +0.048). Against the instant control the energy difference was −0.24 (−1.09 to +0.62). The improvement in the warning score did not translate to a clear ecological benefit. All intervals are exploratory paired 95% Student t intervals across the 16 seeds without multiple-comparison correction.

### Try it in the live sea

In [the lab](https://ssullivan.github.io/colony/#look), choose **Second look** and **Apply to all basins**. This enables recognition, adds the ripple sense if absent, and preserves an existing reef. A new reef gets seasonal gardens. The inspector displays the selected grazer’s own examples and latest observation. In Restart the setting appears with **Recognize markings**, a ripple sense and a local body map. Existing seas remain unchanged until you opt in.

### Reproduce

Run in the repository root with a recent Node.js. The two studies use several worker processes. The browser script uses Playwright and Chromium.

```sh
node mirror.cjs
node coincidence-study.cjs > coincidence-results.json
node mirror-study.cjs > mirror-results.json
node mirror-report.cjs
node mirror-browser.cjs
```

[Field results](mirror-results.json) · [Study](mirror-study.cjs) · [Private memory](mirror.js) · [Staged test](mirror-trial.js)
