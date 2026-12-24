# The Feeling Body · v38

[Open a body map](https://ssullivan.github.io/colony/#body) · [Learning plan](LEARNING-LIFETIME-PLAN.md)

## Can a swimmer tell where it was hit?

Yes, in the sense that location changes its neural activity and movement. The simulation models nociception, a set of signals about potentially damaging events. A response cannot establish a subjective experience of pain.

Select a resident, then choose a body region and adjust the test pulse. The two projections show the same fish from above and from the side. The buttons report the real swimmer’s current signals. The colored spots include the pulse applied to a copy. Its next motor commands are compared with the same decision with all eight new signals muted. **Use live readings** sets the extra pulse to zero. The underlying breathing and digestive pathways remain available in both copies.

### What enters the brain

* The six outer regions are snout, tail, left and right flanks, back and belly. Contact with an arch, seabed or rock generates a pulse from the component of incoming motion into the surface. A brush at or below 0.35 units per tick produces none. Greater speeds increase stimulation up to saturation at 2.45. Orientation and pitch split a glancing impact across regions. A successful spine defense stimulates the prey at the attack direction and the hunter at the snout.
* The gill channel follows respiratory distress. The gut channel follows nausea after absorption starts. No dissolved oxygen reading, food value or source ID enters through these pathways.
* Pulse strength decays by 24% each tick. A slower component accumulates with squared intensity and fades faster during sleep. Signals are bounded and rounded to 32 steps per unit. Offspring inherit slightly mutated connection strengths. They start without their parent’s soreness.
* Each region affects three of the 24 sensory currents used by both the deep and temporal networks. Strong signals can interrupt sleep. Discomfort contributes to the existing movement reward. The original respiratory and digestive penalties still apply. The contact model uses a body radius and surface normals. It cannot locate individual fins or model tissue damage.

A separate withdrawal reflex can reverse from a snout impact, turn away from a flank, speed up after a tail strike or use vertical fins to move away from an overhead or underside contact. Gill distress encourages ascent and nausea reduces effective hunger when sampling food. Escape, alarm and surfacing commands take priority. The reflex is programmed. The training signal gives evolution and learning a chance to avoid future contact.

### Tests of location

An isolated 85% pulse on each flank changed the temporal state and produced opposite outward turns in all 92 eligible founding grazers of seed `delta`. One grazer was excluded by the safety checks. With pooled touch or muted inputs the same left and right probes never produced opposite turns. This is a wiring and reflex check. It does not measure learning.

[Six pilot seeds](pain-results.json) ran for 600 ticks under each condition. Each world started with the same 108 founders. All residents were simulated. The table follows founders, including hunters, with each sea weighted equally. Repeated impacts occur within eight ticks of the previous impact on the same swimmer. Contact counts include defended attacks. Rates use living founder ticks.

| New signals | Impacts per 1,000 ticks | Rapid repeats per 1,000 ticks | Alive |
|---|---:|---:|---:|
| Muted | 7.84 | 5.83 | 55.71% |
| Pooled touch | 8.54 | 6.54 | 57.72% |
| Local body map | 7.67 | 5.57 | 59.26% |

Pooling replaces the six skin readings by their root mean square and uses a generic braking reflex. Muting removes the new neural and reflex effects. All conditions record physical signals. These comparisons include the response policy as well as the input. The few seeds do not establish a survival advantage.

## Could the existing senses already support better steering?

The [food oracle](FOOD-ORACLE.md) found a large difference when a controller could use perfect information. Here the grazer only sees the existing shortlist of visible food. Bearing is rounded to 1/16 radian and distance and relative depth to four units. The selector values its own taste estimate against a rough cost for travel and turning. One contact guides the ordinary stroke. Respiratory and predator emergencies take priority. Arch guidance, the forecasted maneuver and physical motor limits still apply afterward. A displaced policy is never credited as having chosen the replacement stroke.

The scrambled control keeps the pursuit command’s thrust and independently flips turn and dive signs in deterministic eight-tick blocks. It uses the same eligibility conditions. Once trajectories diverge, neither the number of commands nor the energy spent needs to match.

[24 paired seeds](pursuit-results.json), 600 ticks each, 93 founding grazers per seed. All animals used the assigned steering policy from birth, with hunters retaining hunting behavior. These experiments used v37 physiology and standard populations. Each estimate averages the individual world means. Intervals below are paired percentile bootstrap intervals over seeds with 10,000 resamples.

| Steering | Ordinary contacts per founder | Harmful bites | Net energy | Distress | Alive | Two reuse visits |
|---|---:|---:|---:|---:|---:|---:|
| Combined | 5.41 | 1.19 | 7.29 | 1.77% | 55.47% | 2.20% |
| Visual pursuit | 6.33 | 1.39 | 13.96 | 2.06% | 53.58% | 3.63% |
| Scrambled | 4.01 | 0.90 | −13.74 | 2.00% | 49.37% | 2.15% |

Compared with combined steering, pursuit gained 6.68 energy per founder (95% interval 2.88 to 10.35) and 0.20 harmful bites (0.16 to 0.24). It added 0.29 percentage points of time in distress (0.08 to 0.50). Survival differed by −1.88 points (−3.85 to 0.18). Net energy adds back 55 units per conception. Retained energy includes undigested contents for survivors and counts no remaining body energy for deaths. Its advantage was 6.04 (1.83 to 10.14).

Better use of existing inputs and outputs increased contact rates. It did not solve the problem of avoiding bad food. The increase in founders with two reuse visits was 1.43 points (0.58 to 2.33), well below our proposed 10-point target. Visual pursuit stays optional. No arm added extra motor outputs, so the result cannot tell us what richer motors could achieve.

### What counted as a lesson?

We recorded the grazer’s estimate before tasting and its score after sampling on first contact with an ordinary particle. A repeated encounter with the same particle cannot count as another opportunity. A swallowed particle gets its first digestive response when absorption starts. An external observer links that event back to the bite. This link is never available to the animal.

A clean lesson has one arriving packet, a nonzero felt response and one eligible trace that receives credit for the correct bite. Mixed responses, silent responses, ambiguous memories, misses and unabsorbed meals are recorded separately. A choice among multiple eligible traces may still be correct. Under combined steering the observer verified the right assignment for 8,960 of 10,165 ordinary reactions. Only 2,979 qualified as clean.

A new visit starts after at least 40 ticks without ordinary contact. A reuse opportunity requires a different particle, the same flavor, a previous visit with a clean lesson already felt before this tick, a pressure difference at most 0.14 and differences at most 0.16 on every one of four scent receptors. At most one opportunity counts per visit. Rejection still counts as an opportunity. The match is a proxy for recognition. It cannot prove the brain used that memory. Deaths and animals with no matches remain in the denominator.

A separate [two-seed pilot through tick 3,000](pursuit-pilot.json) also compares v35, v36, v37 and visual pursuit. It has too few independent worlds for a population claim. Older versions used two basins with 94 founding grazers. Only trials within the same habitat can isolate steering.

## Smaller schools and longer childhoods

In a **new** Combined world, choose a childhood setting in the restart dialog. Existing populations are never thinned. The reduced school starts from the same generated world and keeps a deterministic sample of 18 grazers and three hunters per basin with predators enabled. Each basin still gets its original food supply, so density, competition and food per animal all change.

Longer protection raises the minimum age at capture from 35 to 100 ticks. The nursery lagoon still protects grazers to 180. Recovery delays first conception for grazers until 270 ticks of age, requires 145 units of energy instead of 118 and waits 240 ticks after delivery before another conception. The original gestation and energy transfer stay intact.

[Six paired pilot seeds](nursery-results.json) ran through tick 900 with standard steering and v37 physiology. The table follows founding grazers. The last column counts all hunters still present, including descendants.

| School | Founders | Alive at 900 | Mean ticks alive through 900 | Ordinary reactions | Two reuse visits | Hunters left |
|---|---:|---:|---:|---:|---:|---:|
| Original | 108 | 30.65% | 589 | 5.03 | 5.02% | 13.17 |
| Smaller | 63 | 41.36% | 642 | 5.92 | 6.17% | 6.67 |
| Longer protection | 108 | 37.28% | 616 | 5.28 | 5.73% | 13.17 |
| Recovery | 108 | 37.81% | 607 | 5.56 | 5.56% | 11.00 |
| Smaller + protection + recovery | 63 | 48.46% | 675 | 6.63 | 4.94% | 3.67 |

Young losses to predation fell from 8.06% to 4.66% with longer protection alone. The full combination leaves few predators, increases harmful bites and gives little evidence of more repeated lessons. The default remains 108 founders. These are restricted follow-up times and do not estimate total lifespan. Effects of combining these settings with the new body map need separate testing.

## Reproduction

The browser checks require Playwright and Chromium. The studies use local worker processes. Timing numbers depend on the host. The benchmark measures individual decisions on copied inputs, excluding rendering, water updates and learning.

```sh
node body-map.cjs
node body-bench.cjs
node body-browser.cjs
node pursuit-study.cjs > pursuit-results.json
node pursuit-study.cjs pilot > pursuit-pilot.json
node nursery-study.cjs > nursery-results.json
node pain-study.cjs > pain-results.json
node body-report.cjs
```
