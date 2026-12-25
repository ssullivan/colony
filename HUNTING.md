# The Learning Hunter · v90

[Train a copy of a hunter](https://ssullivan.github.io/colony/#hunters) and reverse the test crossing. Can the fish use a mistake on the right to improve a turn to the left?

**Three misses changed the next hunt.** On a controlled crossing course the trained copies made 448 contacts in 2,160 tests, up from 392 with learning frozen. Both aim and tactic weights carried part of the effect. Six misses gave a smaller gain. In freely swimming schools the survival result remains open.

## What a failed attempt teaches

The Combined sea keeps the inherited pursuer, ambusher and angler bodies. Each hunter starts with zeroes in three 16-input tactic readouts and two 5-input aim readouts. Learning changes these 58 weights privately during life. The 2,048-cell grazer circuit stays as it was. Offspring start with empty hunting weights. Saves and migration preserve what the parent has learned.

The hunter sees rounded forward, lateral and depth offsets. It estimates motion between sightings using its own turn and, when available, its optical estimate of travel. A second plausible match or a jump over 11 units breaks the track. Similar prey can still fool the tracker. The learner has no prey ID, true prey velocity or access to future positions.

Within 42 units the hunter can wait, pursue or aim three strokes ahead if it has a track. An initial bias favors direct pursuit. Seeded exploration occasionally tries a burst. A burst commits for up to four strokes, then uses one more look to score it. Prey within 16 units before movement still trigger the ordinary contact rules. Breathing, sleep, digestion and collision responses keep their existing roles.

| Observation | Tactic feedback before costs | Aim feedback |
| --- | ---: | --- |
| Swallowed a tracked target | +1.00 | None |
| Defense stopped a tracked bite | −0.35 plus a head pain cost | None |
| Still tracking at the deadline, outside contact | −0.22 | Lateral and vertical error |
| Lost sight without another visible target | −0.12 | None |
| Held back for a stroke with prey visible | −0.08 | None |
| Prey appeared while waiting in cover | +0.55 | None |
| Twelve strokes of empty cover | −0.30 | None |

The tactic estimate uses cover, prey geometry and speed, hunger, respiratory load, pressure, light, scent and two hidden activations. The chosen row moves toward the bounded payoff after average effort, breath and pain costs. A poor waiting estimate can prompt an ambusher to leave cover. The two motor rows learn bounded adjustments from apparent motion and observed miss direction. Their directional inputs allow a correction to reverse on a mirrored crossing. Losing a prey behind cover gives no imaginary coordinates.

One short trace holds the active attempt and one sighting supports tracking. A switched target, rival taking the contacted prey first, death, travel or an interruption cancels the burst without training. Incidental contact still feeds the hunter. Only confirmed outcomes train after the pond resolves the attack queue. Inspection cannot train a fish. The last 48 events per basin are for the observer only and clear on reload. Freezing from the panel preserves learned weights and cancels active attempts in all basins. Disabling memory clears the hunting weights on the next active hunter step.

See the [research proposal](PREDATOR-LEARNING.md), [learner](hunter-learning.js), [motor blend](arms.js) and [pond contact rules](pond.js).

## Controlled crossings

The [range](hunting-range.js) uses 15 founder bodies from the five basins of seed `delta`. Each body practises separately in both directions. In the three-pass condition all 90 practice attempts missed. Practice starts 39 units away with prey receding at 1 and crossing at 3 units per stroke. Each probe starts from rest with one earlier sighting. Probes cross at 1, 2 or 4 in either direction, at six initial distances from 26 to 41 in steps of 3, in currents of ±0.4. A probe never trains the next probe.

| Weights on the same 2,160 crossings | Contacts | Opposite to practice out of 1,080 |
| --- | ---: | ---: |
| Frozen or successes only | 392 | 196 |
| Fixed lead without aim correction | 420 | 210 |
| Misassigned feedback | 412 | 206 |
| Aim only after three misses | 416 | 208 |
| Tactics only after three misses | 420 | 210 |
| Both after one miss | 436 | 218 |
| Both after three misses | **448** | **224** |
| Both after six misses | 412 | 206 |

The three-miss copies chose lead on every probe. A fixed lead matches the tactics-only result. The aim correction adds 28 contacts beyond that. After six misses the copies chose lead only 144 times. Repeated failure can depress both tactic estimates and make the fish switch back. The fixed-lead and practice-length checks were added after inspecting the first results.

These are repeated probes of the same bodies. We used this course during development. The range uses the real tactic selector, steering blend, yaw lag and drag integrator with fixed cruise commands, breath and pitch, rounded motion cues, a scripted target and no defenses. The interactive panel uses a closer approaching target at distance 31 in a 0.35 current. Its gap is the smallest sampled distance. A contact here tests interception only.

## Eight paired living reefs

We ran the same eight starting Sunlit Reefs for 900 ticks under five conditions, with migration closed. Each started with 3 hunters and 19 grazers. The starting state fingerprints match across conditions. These are exploratory development seeds, independent of the school and its sealed exams.

| Policy | Bursts | Tracked captures | All captures | Living founder hunters / 24 | Living founder grazers / 152 | Founder offspring reaching 180 ticks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Learn from failures and successes | 108 | 12 | 17 | 7 | 84 | 2 |
| Frozen hunting weights | 102 | 9 | 11 | 7 | 86 | 1 |
| Successes only | 102 | 9 | 11 | 7 | 86 | 1 |
| Misassigned feedback | 86 | 11 | 14 | 8 | 86 | 1 |
| Previous steering | — | — | 14 | 7 | 85 | 1 |

The 108 learned bursts ended in 79 visible misses, 11 lost tracks, 3 switches, 3 defended contacts and 12 captures. Five more captures were incidental. Empty waits fell from 274 to 75, but no waiting hunter in the learning group saw prey arrive during a completed wait. This sample gives little evidence about productive ambush sites.

The mean difference against frozen hunting weights was **+0.75 captures per sea** with a paired 95% t interval of **−0.41 to +1.91**. The difference in surviving founder hunters was **0.00** with an interval of **−0.45 to +0.45**. Against previous steering the difference was +0.375 captures per sea. Eight seas give limited precision. A better crossing score has yet to establish a survival or reproductive advantage.

Frozen copies keep the new steering policy. The successes-only arm learns from captures and finding prey while waiting. Misassigned feedback credits a different tactic and independently flips motor error signs with a seeded coin. Previous steering bypasses the new policy. Other learning stays enabled. The JSON includes energy per hunter tick, measured as changes in body reserves with 63 added back at conception. Pending meals remain uncredited until absorbed. Paired comparisons weight each sea equally.

## Reproduce

With Node installed, run these commands in the repository. The report checks the [saved rows](hunter-learning-results.json), recomputes the contrasts and repeats the crossing course. The browser check also needs Playwright and Chromium.

```sh
node hunter-learning-check.cjs
node hunter-learning-report.cjs
node hunter-learning-browser.cjs
```

To simulate all 40 rows again, run the following in Bash. The last command regenerates the JSON.

```bash
set -e
out=$(mktemp -d)
for i in {0..7}; do
  for arm in learn fixed success shuffled off; do
    node hunter-learning-study.cjs "$i" "$arm" > "$out/$i-$arm.json"
  done
done
node hunter-learning-report.cjs "$out"
```
