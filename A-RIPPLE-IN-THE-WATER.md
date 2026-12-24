# A Ripple in the Water · v46

[Send a ripple](https://ssullivan.github.io/colony/#ripple) · [Previous recognition study](FAMILIAR-FACES.md)

The recognition experiment found just two occasions where weighting an observation by a neighbor’s reliability changed a later motor command. Most reactions predicted what the observer would feel. Would a grazer that startles at harmless disturbances be a less useful guide? And can that grazer learn when to stay calm?

## Try one grazer

1. Choose grazer 32 in the initial delta sea. Three copies share its inherited startle threshold of 0.560. One learns two separate responses, one uses a shared filter, and one keeps a fixed response.
2. Send three harmless snaps. Each has amplitude 0.8125. The signal through the separate filter falls from 0.813 to 0.539 to 0.382. Only the fixed copy flinches on the third snap.
3. Send an equally strong surge. The separate copy still flinches. The shared copy receives a signal of 0.293 and stays calm.
4. Choose **Snap + sting**. The ordinary pain withdrawal takes priority. The bars now predict what another harmless snap would do. The separate filter lets through 0.765 and the grazer startles again on the next snap. Reset and try three snaps followed by **Wait 400 ticks** to see recovery without pain.

The tank uses the real sensor, projections, reflex and filter updates in isolation. It places the compact and broad sources at different distances to match amplitude. Pulses arrive 12 ticks apart. The experiment resets discomfort between trials, keeps the fish still, and does not run the entire free-swimming brain. Its purpose is to isolate what changes in this particular pathway. The default grazer has a threshold near 0.56 unless another grazer is selected.

## In the Combined sea

Enable the ripple sense in the lab or under Restart. Existing saves and new seas leave it off by default. If you change the learning rule, the two filters clear. Any Combined sea has tail strokes. To try the conditions in the study, also choose **Recognize markings**, **Gardens** and **Seasonal**.

A sudden increase in swimming effort produces a short-range pulse. Width scales with body size. Closing colonies also produce pulses, regardless of whether they sting. Signal strength falls linearly with distance. Rock and ledge occlusion, horizontal wrapping and depth are included. The strongest pulse reaches the next stroke in the swimmer’s frame as rounded strength, direction and a coarse band derived from the ratio of force to source width. The bands distinguish compact snaps and broader surges in this world. No source ID, species, chemistry or danger flag enters the learner. Hunters produce wakes but only grazers learn this reflex. The expanding arcs are visual traces. This is a local approximation with one tick of delay, without a simulated fluid wavefront.

Each animal inherits three traits with small mutations. They set the startle threshold (0.32 to 0.86), learning rate (0.38 to 0.76), and recovery half-life (65 to 325 ticks). Offspring start with empty filters. On a pulse, a filter reduces the signal by up to 88%. The filtered vibration enters the deep controller via 24 inherited skin projections without adding a painful stimulus. It can also trigger a directional turn, dive or reversal with a ten-tick refractory period. Sleep, evasion, alarms, respiratory emergencies, nearby obstacles and pain withdrawal take precedence. A visible startle can be mistaken for a sting by a watching neighbor. No teacher was assigned a reliability score.

After the response, a rise above 0.15 in peak local skin discomfort reduces the matching inhibition to one tenth. Otherwise, inhibition moves toward one at the inherited rate times pulse amplitude. It decays toward zero with elapsed age. A grazer can associate a coincident collision with a harmless pulse. A prior injury can also mask new discomfort. The animal does not receive a label saying which event caused pain. This plasticity rule and the reflex are hand-written. The ability to differentiate the two bands is built in. The strength of the response is learned during life.

## Field comparison

The four conditions reuse the 16 brocade seeds from v45. Each starts 93 grazers and 15 hunters in three connected basins and runs for 900 ticks. Anemone gardens, seasonal changes and individual recognition are present in every condition. The off runs reproduce the previous survival counts and final founder reserves for every seed. The fixed condition includes the sensor, inherited differences and reflex, with no habituation. The shared and separate conditions use the same traits. Anemone energy is 10 times safe contacts minus 10 times stings. Final reserves count surviving founder energy with zero for losses. Neither includes offspring.

| Response | Startles | Stings | Anemone energy | Reserves | Alive | Misleading reactions |
|---|---:|---:|---:|---:|---:|---:|
| Off | 0 | 1.676 | 12.56 | 20.18 | 35.89% | 8.68% |
| Fixed | 2.071 | 1.622 | 11.42 | 22.55 | 37.97% | 45.39% |
| Shared | 0.907 | 1.640 | 11.98 | 21.09 | 36.76% | 23.33% |
| Separate | 1.075 | 1.669 | 11.66 | 20.72 | 36.63% | 28.69% |

**What improved?** Separate learning reduced startles by 0.995 per founder compared with a fixed reflex (95% interval 0.887 to 1.104 fewer). Misleading reactions fell by 16.70 percentage points (14.20 to 19.20 fewer). Survival differed by −1.34 points (−4.53 to +1.84). The additional ability to distinguish a novel pulse in the tank had a cost here. Separate learning produced 5.36 points more misleading reactions than shared learning (3.43 to 7.30 more).

**Should we turn it on by default?** The extra sense with separate learning cost 0.90 direct anemone energy per founder compared with leaving it off (0.01 to 1.79 less). The difference in survival was +0.74 percentage points (−2.00 to +3.48). The sensor and the reflex change together in that comparison. It cannot tell us whether the sensory inputs alone are useful. The new sense stays optional.

### Does it pay to remember who reacted?

An external recorder counts one event per demonstrator per stroke, across all grazers including offspring. The recorder pairs an anemone closure with the next visible posture, using the hidden chemistry **at closure** only for offline scoring. A false alarm is a recoil beside a safe color. A miss is failure to recoil beside a dangerous one. These are errors of a simple interpretation of body language. The grazer itself can have a good reason to recoil. False alarms rose from 133 in 2,937 witnessed events with the sense off to 1,103 in 2,657 events with a fixed reflex. Separate learning yielded 653 in 2,618, with 93 misses. The table averages the combined error fraction across seas.

We gave an external observer perfect identity and access to every past witnessed outcome in its sea. It estimated the chance of a sting separately after recoil and calm swimming, starting with one observation’s weight at 0.75 and 0.25 respectively. A second estimate combined each demonstrator’s own past outcomes for that same posture with four observations’ weight on the group prediction. We scored only repeated demonstrator and posture combinations, before learning the current result. Every sea receives equal weight. Neither prediction reaches a fish.

| Sense | Repeated events | Group squared error | Individual squared error | Individual minus group, 95% interval |
|---|---:|---:|---:|---:|
| Off | 1,182 | 0.10731 | 0.10678 | −0.00336 to +0.00230 |
| Fixed | 1,201 | 0.22096 | 0.22654 | −0.00016 to +0.01132 |
| Shared | 1,026 | 0.16858 | 0.17834 | +0.00517 to +0.01434 |
| Separate | 1,031 | 0.19355 | 0.20394 | +0.00499 to +0.01581 |

This individual predictor did worse with both learning rules. Its counts can go stale as a neighbor habituates. Many individual histories are short, and an observer also sees different mixtures of colors and dangers. These experiments do not rule out more informative individual differences or better estimators. A useful next test is whether a witness can separate a ripple it also felt from an apparent warning, using the coincidence of two senses.

All intervals use paired differences across the 16 seeds and a Student t multiplier of 2.131. They are exploratory, with many outcomes and no adjustment for multiple comparisons. There is no inference here about subjective experience.

## Reproduce

Run from the project root with a recent Node.js. The full study uses seven worker processes and takes several minutes. Playwright and Chromium are optional for the browser test.

```sh
node lateral.cjs
node temperament-study.cjs > temperament-results.json
node temperament-report.cjs
node lateral-browser.cjs
```

[Raw scores](temperament-results.json) · [Study](temperament-study.cjs) · [Pressure sense](lateral.js) · [Controlled test](lateral-trial.js)
